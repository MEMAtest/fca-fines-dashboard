/**
 * Re-check every stored SEC amount against the FULL release text (civil money penalties only).
 *
 * Many early SEC rows stored the sum of everything in the release: disgorgement, prejudgment interest,
 * investor judgments, restitution. The site's definition of a fine is an imposed civil money penalty
 * only, so a stored amount that is not supported by a civil penalty in the release is corrected through
 * regulatory_amount_overrides (the same mechanism as the Telegram 2020-146 correction, which the
 * canonical view already honours): the override carries the penalty only, or NULL when the release
 * states no separable penalty.
 *
 *   npx tsx scripts/corrections/reviewSecStoredAmounts.ts --out=review.csv [--cache-dir=...]   # dry run
 *   npx tsx scripts/corrections/reviewSecStoredAmounts.ts --decisions=d.json --out=plan.csv         # dry run of the overrides
 *   npx tsx scripts/corrections/reviewSecStoredAmounts.ts --decisions=d.json --apply                # write overrides
 *
 * Dry run lists every release whose stored amount differs from its parsed penalty. --apply only writes the
 * decisions file (reviewed by a person: url, penalty USD or null, reason); it is idempotent (upsert by URL).
 */
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getSqlClient } from '../../server/db.js';
import { requireExpectedDbTarget } from '../lib/dbTarget.js';
import { convertToEur, convertToGbp } from '../scraper/lib/euFineHelpers.js';
import { parseSecCivilPenalties } from '../scraper/lib/secPenalty.js';
import { parseSecDetail } from '../scraper/scrapeSec.js';
import { secReleaseKey } from '../scraper/lib/secReleaseKey.js';
import { refreshViewsStandalone } from '../scraper/lib/refreshViews.js';

const args = process.argv.slice(2);
const apply = args.includes('--apply');
const flag = (name: string) => args.find((a) => a.startsWith(`--${name}=`))?.split('=').slice(1).join('=');
const cacheDir = flag('cache-dir') ?? '.sec-cache';
const outPath = flag('out') ?? 'sec-stored-amount-review.csv';
const decisionsPath = flag('decisions');

export interface AmountDecision {
  /** Release URL as stored in eu_fines.source_url (normalised by the database). */
  url: string;
  /** Civil penalty in USD, or null when the release states no separable penalty. */
  penaltyUsd: number | null;
  reason: string;
}

const csv = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""').replace(/\s+/g, ' ')}"`;
const cachePath = (url: string) => path.join(cacheDir, `${crypto.createHash('sha1').update(url).digest('hex')}.html`);

export type StoredAmountVerdict = 'supported' | 'differs' | 'no-penalty-text' | 'unparsed-penalty-text';

export function judgeStoredAmount(stored: number, bodyText: string): { verdict: StoredAmountVerdict; penalty: number | null; sentences: string } {
  const result = parseSecCivilPenalties(bodyText);
  const sentences = result.mentions.map((m) => `[${m.amount}${m.total ? 'T' : ''}] ${m.sentence}`).join(' || ');
  if (result.amount !== null) {
    return { verdict: Math.abs(result.amount - stored) < 1 ? 'supported' : 'differs', penalty: result.amount, sentences };
  }
  const mentionsPenaltyFigure = bodyText.replace(/\s+/g, ' ').split(/(?<=[.?!])\s+/).some((s) => /penalt/i.test(s) && /\$\d/.test(s));
  return { verdict: mentionsPenaltyFigure ? 'unparsed-penalty-text' : 'no-penalty-text', penalty: null, sentences: result.rejected.join(' || ') };
}

async function main() {
  requireExpectedDbTarget('reviewSecStoredAmounts');
  const sql = getSqlClient();
  try {
    if (decisionsPath) {
      const decisions = JSON.parse(fs.readFileSync(decisionsPath, 'utf8')) as AmountDecision[];
      // The canonical view joins an override on the row's notice URL (final_notice_url), falling back to source_url, and
      // one release can be stored under several URL forms, so every evidence URL of the release gets the override.
      const stored = (await sql(
        `SELECT source_url, COALESCE(NULLIF(final_notice_url, ''), source_url) AS evidence_url, amount::float8 AS amount
           FROM eu_fines WHERE regulator = 'SEC'`,
        [],
      )) as unknown as Array<{ source_url: string; evidence_url: string; amount: number | null }>;
      const plan = decisions.flatMap((d) => {
        const key = secReleaseKey(d.url);
        const evidence = [...new Set(stored.filter((r) => (key ? secReleaseKey(r.source_url) === key : r.source_url === d.url)).map((r) => r.evidence_url))];
        return evidence.map((evidenceUrl) => ({ ...d, evidenceUrl }));
      });
      const lines = ['evidence_url,release,decision_usd,reason'];
      for (const p of plan) lines.push([p.evidenceUrl, p.url, p.penaltyUsd ?? 'NULL', p.reason].map(csv).join(','));
      fs.writeFileSync(outPath, `${lines.join('\n')}\n`);
      console.log(JSON.stringify({ decisions: decisions.length, overridesToWrite: plan.length, csv: outPath, mode: apply ? 'apply' : 'dry-run' }));
      if (!apply) return;
      let written = 0;
      for (const d of plan) {
        const usd = d.penaltyUsd;
        await sql(
          `INSERT INTO public.regulatory_amount_overrides
             (regulator, evidence_url, amount_original, currency, amount_gbp, amount_eur, verification_url, reason, quality_status, verified_at)
           VALUES ('SEC', public.normalise_regulatory_evidence_url($1), $2, 'USD', $3, $4, $5, $6, 'verified_override', now())
           ON CONFLICT (regulator, evidence_url) DO UPDATE SET
             amount_original = EXCLUDED.amount_original, currency = EXCLUDED.currency, amount_gbp = EXCLUDED.amount_gbp,
             amount_eur = EXCLUDED.amount_eur, verification_url = EXCLUDED.verification_url, reason = EXCLUDED.reason,
             quality_status = EXCLUDED.quality_status, verified_at = EXCLUDED.verified_at, updated_at = now()`,
          [d.evidenceUrl, usd, usd === null ? null : convertToGbp(usd, 'USD'), usd === null ? null : convertToEur(usd, 'USD'), d.url, d.reason],
        );
        written += 1;
        console.log(JSON.stringify({ applied: 'override', evidence: d.evidenceUrl, usd }));
      }
      await refreshViewsStandalone(['public.all_regulatory_fines', 'public.all_regulatory_fines_canonical']);
      console.log(JSON.stringify({ written, refreshed: true }));
      return;
    }
    const rows = (await sql(
      `SELECT source_url, max(amount)::float8 AS amount, max(firm_individual) AS firm, max(breach_type) AS title, count(*)::int AS rows
         FROM eu_fines WHERE regulator = 'SEC' AND amount IS NOT NULL AND source_url LIKE 'https://www.sec.gov/%'
        GROUP BY source_url ORDER BY max(amount) DESC`,
    )) as unknown as Array<{ source_url: string; amount: number; firm: string; title: string; rows: number }>;
    const lines = ['url,firm,stored_usd,verdict,parsed_penalty_usd,title,evidence'];
    const tally: Record<string, number> = {};
    for (const r of rows) {
      const file = cachePath(r.source_url);
      if (!fs.existsSync(file)) { tally.uncached = (tally.uncached ?? 0) + 1; lines.push([r.source_url, r.firm, r.amount, 'uncached', '', r.title, ''].map(csv).join(',')); continue; }
      const detail = parseSecDetail(fs.readFileSync(file, 'utf8'));
      const j = judgeStoredAmount(r.amount, detail.bodyText);
      tally[j.verdict] = (tally[j.verdict] ?? 0) + 1;
      if (j.verdict === 'supported') continue;
      lines.push([r.source_url, r.firm, r.amount, j.verdict, j.penalty ?? '', r.title, j.sentences.slice(0, 900)].map(csv).join(','));
    }
    fs.writeFileSync(outPath, `${lines.join('\n')}\n`);
    console.log(JSON.stringify({ releases: rows.length, ...tally, csv: outPath }));
  } finally {
    await sql.end();
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().then(() => process.exit(0)).catch((e) => { console.error('reviewSecStoredAmounts failed:', e); process.exit(1); });
}

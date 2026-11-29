/**
 * Re-read the FULL SEC press-release page for stored SEC rows that have no amount and/or no name.
 *
 * The stored summary is cut at 500 characters, so civil penalties and respondent names that appear
 * later in the release were lost. This job fetches each release (politely, cached on disk), then:
 *   - amount: only an imposed civil money penalty (parseSecCivilPenalties). Disgorgement, interest,
 *     Fair Fund / investor returns, "seeks" and statutory maxima are never recorded.
 *   - name: the same conservative extractors the scraper uses (headline, then respondent position
 *     of the release text), only for rows still marked "Unnamed party".
 *
 *   npx tsx scripts/corrections/repairSecFullBody.ts --out=sec.csv              # dry run (default)
 *   npx tsx scripts/corrections/repairSecFullBody.ts --out=sec.csv --apply      # write + refresh views
 *
 * Idempotent: updates are compare-and-set (amount IS NULL, firm_individual unchanged), so a rerun
 * writes nothing new. content_hash is never touched. Every applied change is logged as JSON lines.
 * Fetching follows the SEC fair-access rules: a descriptive User-Agent without contact details, at
 * most ~2 requests per second, pages cached under --cache-dir so reruns do not refetch.
 */
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getSqlClient } from '../../server/db.js';
import { requireExpectedDbTarget } from '../lib/dbTarget.js';
import { convertToEur, convertToGbp } from '../scraper/lib/euFineHelpers.js';
import { parseSecCivilPenalties } from '../scraper/lib/secPenalty.js';
import { isCleanRespondentName, secLedeParty } from '../scraper/lib/secLedeNames.js';
import { extractSecNamedParty, parseSecDetail, parseSecMonetaryRelief } from '../scraper/scrapeSec.js';
import { UNNAMED_PARTY_CATEGORY, isUnnamedPartyName } from '../scraper/lib/entityName.js';
import { refreshViewsStandalone } from '../scraper/lib/refreshViews.js';

const args = process.argv.slice(2);
const apply = args.includes('--apply');
const flag = (name: string) => args.find((a) => a.startsWith(`--${name}=`))?.split('=').slice(1).join('=');
const outPath = flag('out') ?? 'sec-full-body.csv';
const cacheDir = flag('cache-dir') ?? '.sec-cache';
const limit = Number.parseInt(flag('limit') ?? '0', 10);
const SEC_FETCH_USER_AGENT = 'MEMA-Regulatory-Scraper (regactions.com)';
const FETCH_GAP_MS = 550;

interface Row {
  id: string; content_hash: string; source_url: string; breach_type: string | null; firm_individual: string;
  firm_category: string | null; amount: string | null; summary: string | null; d: string;
}

const csv = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""').replace(/\s+/g, ' ')}"`;
const cachePath = (url: string) => path.join(cacheDir, `${crypto.createHash('sha1').update(url).digest('hex')}.html`);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function loadPage(url: string): Promise<string | null> {
  const file = cachePath(url);
  if (fs.existsSync(file)) return fs.readFileSync(file, 'utf8');
  if (fs.existsSync(`${file}.err`)) return null;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': SEC_FETCH_USER_AGENT, Accept: 'text/html' }, signal: AbortSignal.timeout(60_000) });
      if (res.status === 200) { const html = await res.text(); fs.writeFileSync(file, html); await sleep(FETCH_GAP_MS); return html; }
      if (res.status === 404 || res.status === 410) { fs.writeFileSync(`${file}.err`, String(res.status)); await sleep(FETCH_GAP_MS); return null; }
    } catch { /* retry */ }
    await sleep(5000 * (attempt + 1));
  }
  return null;
}

export interface SecFullBodyProposal {
  amount: number | null;
  amountSentence: string | null;
  name: string | null;
  nameVia: string | null;
  nameSentence: string | null;
}

/** Pure decision for one stored row given its release page. */
export function proposeFromRelease(row: Pick<Row, 'breach_type' | 'firm_category' | 'amount'>, html: string): SecFullBodyProposal {
  const detail = parseSecDetail(html);
  const full = detail.subtitle ? `${detail.subtitle}. ${detail.bodyText}` : detail.bodyText;
  const out: SecFullBodyProposal = { amount: null, amountSentence: null, name: null, nameVia: null, nameSentence: null };
  if (row.amount === null) {
    const pen = parseSecCivilPenalties(detail.bodyText);
    out.amount = pen.amount;
    out.amountSentence = pen.mentions.map((m) => `[${m.amount}] ${m.sentence}`).join(' || ') || null;
  }
  if (row.firm_category === UNNAMED_PARTY_CATEGORY) {
    const head = extractSecNamedParty(row.breach_type ?? '', detail.bodyText);
    if (head && isCleanRespondentName(head)) { out.name = head; out.nameVia = 'headline'; out.nameSentence = row.breach_type; }
    else {
      const found = secLedeParty(row.breach_type, full);
      if (found) { out.name = found.name; out.nameVia = 'body'; out.nameSentence = found.sentence; }
    }
  }
  return out;
}

async function main() {
  requireExpectedDbTarget('repairSecFullBody');
  fs.mkdirSync(cacheDir, { recursive: true });
  const sql = getSqlClient();
  try {
    const rows = (await sql(
      `SELECT id::text AS id, content_hash, source_url, breach_type, firm_individual, firm_category, amount::text AS amount, summary,
              to_char(date_issued,'YYYY-MM-DD') AS d
         FROM eu_fines
        WHERE regulator = 'SEC' AND source_url LIKE 'https://www.sec.gov/%' AND (amount IS NULL OR firm_category = $1)
        ORDER BY date_issued DESC`,
      [UNNAMED_PARTY_CATEGORY],
    )) as unknown as Row[];
    const work = limit > 0 ? rows.slice(0, limit) : rows;
    const lines = ['id,url,old_amount,new_amount,old_name,new_name,name_via,legacy_parser_would_say,amount_source_sentence,name_source_sentence'];
    let amountFilled = 0, namesAdded = 0, totalUsd = 0, missingPage = 0;
    const changes: Array<{ row: Row; p: SecFullBodyProposal }> = [];
    for (const row of work) {
      const html = await loadPage(row.source_url);
      if (!html) { missingPage += 1; continue; }
      const p = proposeFromRelease(row, html);
      if (p.amount === null && !p.name) continue;
      const legacy = row.amount === null ? parseSecMonetaryRelief(parseSecDetail(html).bodyText) : '';
      lines.push([row.id, row.source_url, row.amount ?? '', p.amount ?? '', row.firm_individual, p.name ?? '', p.nameVia ?? '', legacy ?? '', p.amountSentence ?? '', p.nameSentence ?? ''].map(csv).join(','));
      if (p.amount !== null) { amountFilled += 1; totalUsd += p.amount; }
      if (p.name) namesAdded += 1;
      changes.push({ row, p });
    }
    fs.writeFileSync(outPath, `${lines.join('\n')}\n`);
    console.log(JSON.stringify({ candidates: rows.length, processed: work.length, missingPage, amountFilled, totalUsd, namesAdded, csv: outPath, mode: apply ? 'apply' : 'dry-run' }));
    if (!apply) return;

    let amountsWritten = 0, namesWritten = 0;
    for (const { row, p } of changes) {
      if (p.amount !== null) {
        const res = await sql(
          `UPDATE eu_fines SET amount = $2, currency = 'USD', amount_eur = $3, amount_gbp = $4, updated_at = NOW()
            WHERE id::text = $1 AND content_hash = $5 AND amount IS NULL RETURNING id`,
          [row.id, p.amount, convertToEur(p.amount, 'USD'), convertToGbp(p.amount, 'USD'), row.content_hash],
        );
        if (res.length) { amountsWritten += 1; console.log(JSON.stringify({ applied: 'amount', id: row.id, url: row.source_url, usd: p.amount })); }
      }
      if (p.name && isUnnamedPartyName(row.firm_individual)) {
        const res = await sql(
          `UPDATE eu_fines SET firm_individual = $2, firm_category = 'Firm or Individual', updated_at = NOW()
            WHERE id::text = $1 AND content_hash = $4 AND firm_individual = $3 AND firm_category = $5 RETURNING id`,
          [row.id, p.name, row.firm_individual, row.content_hash, UNNAMED_PARTY_CATEGORY],
        );
        if (res.length) { namesWritten += 1; console.log(JSON.stringify({ applied: 'name', id: row.id, url: row.source_url, from: row.firm_individual, to: p.name })); }
      }
    }
    await refreshViewsStandalone(['public.all_regulatory_fines', 'public.all_regulatory_fines_canonical']);
    console.log(JSON.stringify({ amountsWritten, namesWritten, refreshed: true }));
  } finally {
    await sql.end();
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().then(() => process.exit(0)).catch((e) => { console.error('repairSecFullBody failed:', e); process.exit(1); });
}

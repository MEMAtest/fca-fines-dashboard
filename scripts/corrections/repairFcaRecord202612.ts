/**
 * Repairs found in the 25 December 2026 rehearsal. Safe to run twice; dry run unless --apply.
 *
 *  1. `fca_fines.breach_categories` was saved as text holding a list, so theme filters skipped FCA cases.
 *     Rows are turned back into real lists and given today's tags.
 *  2. Fines counted twice are suppressed: matching pairs automatically, and four that only a person can
 *     match (a group press release, a shortened name, an anonymous warning notice).
 *
 *  3. Web pages marked "content changed" are cleared. The checker compared raw page code, which changes on
 *     every load, so the mark meant nothing and kept sound cases out of search. PDF marks are left alone.
 *
 *   npx tsx scripts/corrections/repairFcaRecord202612.ts [--apply]
 */
import postgres from 'postgres';
import { fileURLToPath } from 'node:url';
import { requireExpectedDbTarget, resolveConnectionString } from '../lib/dbTarget.js';
import { refreshAllFinesSerialised } from '../scraper/lib/refreshViews.js';
import { suppressFcaDuplicateNotices } from '../scraper/lib/fcaDuplicateNotices.js';
import { breachCategoriesFor } from '../scraper/lib/fcaBreachKeywords.js';

/** Checked by hand against the FCA notices; `keep` is the exact firm name in `fca_fines`. */
export const REVIEWED_DUPLICATES = [
  { id: 'FCA-2024-10-21-volkswagen-finance-c5c57fc7', keep: 'Volkswagen Financial Services (UK) Limited', year: 2024, reason: 'Press release for the Volkswagen Financial Services fine (£5,397,600), rounded to £5.4m.' },
  { id: 'FCA-2022-12-08-three-broker-firms-cdb21086', keep: 'BGC Brokers LP, GFI Securities Limited and GFI Brokers Limited', year: 2022, reason: 'Press release for the joint BGC and GFI fine, titled "three broker firms".' },
  { id: 'FCA-2022-05-09-five-individuals-96736f96', keep: null, year: 2022, reason: 'Press release totalling five separate fines that are each held on their own row.' },
  { id: 'FCA-2021-12-16-warning-notice-statement-21-5-ad26f975', keep: 'GAM International', year: 2022, reason: 'Anonymous warning notice for the case later decided as GAM International Management Limited (£9,103,523).' },
];

async function main() {
  const apply = process.argv.includes('--apply');
  requireExpectedDbTarget('repairFcaRecord202612');
  const url = resolveConnectionString();
  if (!url) throw new Error('DATABASE_URL is required');
  const sql = postgres(url, { max: 1, ssl: url.includes('sslmode=') ? { rejectUnauthorized: false } : undefined });
  try {
    const rows = await sql`
      SELECT id::text AS id, firm_individual AS firm, summary, final_notice_url AS url, breach_categories AS categories,
             jsonb_typeof(breach_categories) AS kind FROM fca_fines`;
    let relisted = 0;
    const retagged: string[] = [];
    for (const row of rows) {
      const stored: string[] = row.kind === 'string' ? JSON.parse(row.categories) : row.categories ?? [];
      // Keep every stored tag; only add the ones the current rules find.
      const added = breachCategoriesFor(row.summary ?? '', row.url).filter((tag) => tag === 'AML' && !stored.includes(tag));
      if (row.kind !== 'string' && added.length === 0) continue;
      if (row.kind === 'string') relisted += 1;
      if (added.length > 0) retagged.push(row.firm);
      if (apply) await sql`UPDATE fca_fines SET breach_categories = ${sql.json([...added, ...stored])} WHERE id::text = ${row.id}`;
    }

    const automatic = await suppressFcaDuplicateNotices(sql, apply);
    const reviewed: string[] = [];
    for (const item of REVIEWED_DUPLICATES) {
      const [present] = await sql`SELECT 1 FROM uk_enforcement_actions WHERE id::text = ${item.id}`;
      const [keeper] = item.keep
        ? await sql`SELECT id::text AS id FROM fca_fines WHERE firm_individual = ${item.keep} AND EXTRACT(YEAR FROM date_issued) = ${item.year}`
        : [{ id: null }];
      if (!present || !keeper) throw new Error(`Expected both rows for ${item.id}; found notice=${Boolean(present)} fine=${Boolean(keeper)}`);
      reviewed.push(item.id);
      if (apply) {
        await sql`
          INSERT INTO regulatory_case_suppressions (source_row_id, regulator, reason, replacement_source_row_id)
          VALUES (${item.id}, 'FCA', ${item.reason}, ${keeper.id}) ON CONFLICT (source_row_id) DO NOTHING`;
      }
    }
    const falseChanges = await sql`
      SELECT regulator, count(*)::int AS pages FROM regulatory_source_assessments
      WHERE review_status = 'needs_review' AND source_status = 'verified_detail'
        AND review_reason = 'Official source content changed since the last successful verification'
      GROUP BY regulator ORDER BY pages DESC`;
    if (apply) {
      await sql`
        UPDATE regulatory_source_assessments SET review_status = 'clear', review_reason = NULL, updated_at = now()
        WHERE review_status = 'needs_review' AND source_status = 'verified_detail'
          AND review_reason = 'Official source content changed since the last successful verification'`;
    }
    if (apply) {
      await refreshAllFinesSerialised(sql);
      await sql`SELECT refresh_fca_fine_trends()`;
    }
    console.log(JSON.stringify({ mode: apply ? 'apply' : 'dry-run', rows: rows.length, relisted, retagged, automatic, reviewed, falseChanges }, null, 1));
  } finally {
    await sql.end();
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((error) => { console.error('repairFcaRecord202612 failed:', error); process.exit(1); });
}

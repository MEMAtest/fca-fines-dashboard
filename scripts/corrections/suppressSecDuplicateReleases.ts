/**
 * Make the canonical view show each SEC press release once.
 *
 * The same release is stored under several URL forms and hashes (see lib/secReleaseKey.ts). The canonical view
 * already merges rows with the same URL, firm, date and amount, but a title-slug URL or a differently named copy
 * slips through (BP was listed twice in the top penalties). This job keeps the best row per release (named, with
 * an amount, verified override, newest) and suppresses the rest through regulatory_case_suppressions, which the
 * view honours for every regulator. Nothing is deleted; a suppression can be removed to restore a row.
 *
 *   npx tsx scripts/corrections/suppressSecDuplicateReleases.ts            # dry run
 *   npx tsx scripts/corrections/suppressSecDuplicateReleases.ts --apply
 */
import { getSqlClient } from '../../server/db.js';
import { requireExpectedDbTarget } from '../lib/dbTarget.js';
import { refreshViewsStandalone } from '../scraper/lib/refreshViews.js';
import { secReleaseKey } from '../scraper/lib/secReleaseKey.js';

const apply = process.argv.includes('--apply');

export interface CanonicalSecRow {
  id: string; source_url: string; firm_individual: string; firm_category: string | null;
  amount_original: string | null; has_verified_amount_override: boolean; date_issued: string; created_at: string;
}

const score = (r: CanonicalSecRow) =>
  (r.has_verified_amount_override ? 16 : 0) + (r.firm_category !== 'Unnamed party' ? 8 : 0) + (r.amount_original !== null ? 4 : 0);

/** Pure: which canonical rows are extra copies of a release another row already represents. */
export function planSecDuplicateSuppressions(rows: CanonicalSecRow[]): Array<{ id: string; keep: string; key: string }> {
  const groups = new Map<string, CanonicalSecRow[]>();
  for (const row of rows) {
    const key = secReleaseKey(row.source_url);
    if (!key) continue;
    groups.set(`${key}|${row.date_issued}`, [...(groups.get(`${key}|${row.date_issued}`) ?? []), row]);
  }
  const plan: Array<{ id: string; keep: string; key: string }> = [];
  for (const [key, group] of groups) {
    if (group.length < 2) continue;
    const [keeper, ...extras] = [...group].sort((a, b) => score(b) - score(a) || +new Date(a.created_at) - +new Date(b.created_at) || a.id.localeCompare(b.id));
    for (const extra of extras) plan.push({ id: extra.id, keep: keeper.id, key });
  }
  return plan;
}

async function main() {
  requireExpectedDbTarget('suppressSecDuplicateReleases');
  const sql = getSqlClient();
  try {
    const rows = (await sql(
      `SELECT id, source_url, firm_individual, firm_category, amount_original::text AS amount_original, (amount_verification_url IS NOT NULL) AS has_verified_amount_override,
              to_char(date_issued,'YYYY-MM-DD') AS date_issued, created_at::text AS created_at
         FROM public.all_regulatory_fines_canonical WHERE upper(regulator) = 'SEC'`,
      [],
    )) as unknown as CanonicalSecRow[];
    const plan = planSecDuplicateSuppressions(rows);
    for (const p of plan) console.log(JSON.stringify({ suppress: p.id, keep: p.keep, release: p.key }));
    console.log(JSON.stringify({ canonicalSecRows: rows.length, duplicates: plan.length, mode: apply ? 'apply' : 'dry-run' }));
    if (!apply || plan.length === 0) return;
    for (const p of plan) {
      await sql(
        `INSERT INTO public.regulatory_case_suppressions (source_row_id, regulator, reason, replacement_source_row_id)
         VALUES ($1, 'SEC', $2, $3) ON CONFLICT (source_row_id) DO NOTHING`,
        [p.id, `Duplicate of SEC press release ${p.key} already shown by another row (same release stored under another URL form or name).`, p.keep],
      );
    }
    await refreshViewsStandalone(['public.all_regulatory_fines', 'public.all_regulatory_fines_canonical']);
    console.log(JSON.stringify({ suppressed: plan.length, refreshed: true }));
  } finally {
    await sql.end();
  }
}

import { fileURLToPath } from 'node:url';
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().then(() => process.exit(0)).catch((e) => { console.error('suppressSecDuplicateReleases failed:', e); process.exit(1); });
}

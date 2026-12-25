/**
 * Count each FCA fine once.
 *
 * The FCA publishes a fine in two places we read: its yearly fines table (`fca_fines`) and its press
 * releases and notices (`uk_enforcement_actions`). The loader already drops a notice whose URL is in the
 * table, but a press release and a final notice have different URLs, so both copies were counted
 * ("Starling Bank" £29,000,000 and "Starling Bank Limited" £28,959,426).
 *
 * The table row is kept because it carries the exact amount. The other copy goes into
 * `regulatory_case_suppressions`, which the canonical view honours. Nothing is deleted.
 */
import type { Sql } from 'postgres';

export interface FcaFineRow { id: string; firm: string; amount: number; date: string; url?: string | null }

const MAX_DAYS_APART = 45;
// Press releases round: Metro Bank's £16,675,200 was announced as £16m.
const MAX_AMOUNT_DIFFERENCE = 0.05;
const LEGAL_WORDS = new Set(['the', 'and', 'of', 'uk', 'plc', 'ltd', 'limited', 'llp', 'lp', 'ag', 'sa', 'nv', 'na', 'inc', 'company', 'co']);

const nameWords = (name: string) => [...new Set(
  name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, ' ').trim().split(' ')
    .filter((word) => word && !LEGAL_WORDS.has(word)),
)];

/**
 * True when both names start with the same word and one holds every meaningful word of the other
 * ("TSB" / "TSB Bank plc"). The first word keeps "Bank of Scotland" apart from "The Royal Bank of Scotland".
 */
export function sameParty(left: string, right: string) {
  const a = nameWords(left);
  const b = nameWords(right);
  if (a.length === 0 || b.length === 0 || a[0] !== b[0]) return false;
  const [small, large] = a.length <= b.length ? [a, b] : [b, a];
  return small.every((word) => large.includes(word));
}

const pageKey = (url?: string | null) => (url ?? '').trim().toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/[?#].*$/, '').replace(/\/+$/, '');

/** The canonical view already merges copies with the same name, date, amount and page into one case. */
const alreadyMerged = (a: FcaFineRow, b: FcaFineRow) =>
  a.firm.trim().toLowerCase() === b.firm.trim().toLowerCase() && a.date === b.date && a.amount === b.amount
  && pageKey(a.url) !== '' && pageKey(a.url) === pageKey(b.url);

/** Pure: which notice rows repeat a fine the FCA table already holds. Skips any with two possible matches. */
export function planFcaDuplicateNotices(notices: FcaFineRow[], tableRows: FcaFineRow[]) {
  return notices.flatMap((notice) => {
    if (!(notice.amount > 0)) return [];
    const matches = tableRows.filter((row) =>
      row.amount > 0
      && Math.abs(row.amount - notice.amount) / row.amount <= MAX_AMOUNT_DIFFERENCE
      && Math.abs(Date.parse(row.date) - Date.parse(notice.date)) <= MAX_DAYS_APART * 86_400_000
      && sameParty(row.firm, notice.firm));
    return matches.length === 1 && !alreadyMerged(matches[0], notice) ? [{ id: notice.id, keep: matches[0].id, firm: notice.firm }] : [];
  });
}

export async function suppressFcaDuplicateNotices(sql: Sql, apply = true) {
  const notices = await sql<FcaFineRow[]>`
    SELECT id::text AS id, firm_individual AS firm, amount_gbp::float8 AS amount, to_char(date_issued, 'YYYY-MM-DD') AS date,
      COALESCE(NULLIF(notice_url, ''), source_url) AS url
    FROM uk_enforcement_actions u
    WHERE regulator = 'FCA' AND amount_gbp > 0
      AND NOT EXISTS (SELECT 1 FROM regulatory_case_suppressions s WHERE s.source_row_id = u.id::text)`;
  const tableRows = await sql<FcaFineRow[]>`
    SELECT id::text AS id, firm_individual AS firm, amount::float8 AS amount, to_char(date_issued, 'YYYY-MM-DD') AS date,
      final_notice_url AS url
    FROM fca_fines WHERE amount > 0`;
  const plan = planFcaDuplicateNotices([...notices], [...tableRows]);
  if (apply) {
    for (const item of plan) {
      await sql`
        INSERT INTO regulatory_case_suppressions (source_row_id, regulator, reason, replacement_source_row_id)
        VALUES (${item.id}, 'FCA', ${'Second copy of a fine already held from the FCA fines table (press release or notice published under another URL).'}, ${item.keep})
        ON CONFLICT (source_row_id) DO NOTHING`;
    }
  }
  return plan;
}

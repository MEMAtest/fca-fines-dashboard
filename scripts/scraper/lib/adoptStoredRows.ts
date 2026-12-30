import type postgres from "postgres";
import { loadVerifiedCorrectionIds } from "./protectVerifiedAmounts.js";
import type { DbReadyRecord } from "./euFineHelpers.js";

export interface StoredRowKey { contentHash: string; firmIndividual: string; dateIssued: string; noticeUrl: string; sourceUrl?: string; updatedAt: string; /** The address is the notice's own, not the list it came from. */ hasNotice?: boolean; hidden?: boolean }

/** Finanstilsynet renamed this section in December 2026; the old addresses redirect. */
const RENAMED: Array<[RegExp, string]> = [[/\/tilsyn\/inspektionsredegoerelser-og-afgoerelser\//, "/tilsyn/inspektion-og-afgoerelser/"]];

export function noticeKey(url: string | null | undefined): string {
  const plain = RENAMED.reduce((value, [from, to]) => value.replace(from, to), (url ?? "").trim().toLowerCase());
  // Punctuation in an address changes when a site is moved ("bank-a/s-for" becomes "bank-as-for").
  return plain.replace(/[^\p{L}\p{N}]+/gu, "");
}

/**
 * These regulators give one line per notice, whoever it names. Belgium also takes names off
 * old notices ("Mr Smith" becomes "A"), and the copy that still has the name must follow.
 */
const ONE_LINE_PER_NOTICE = new Set(["FSMA"]);

const nameKey = (name: string) => name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

/**
 * A row is found again by a hash of its name, amount, date and address. When a scraper
 * learns to read a name or amount better, or the regulator moves the page, that hash
 * changes and the same decision would be stored twice. So a record whose hash is not
 * stored takes the hash of the row already held for the same notice and date.
 * Notices that several incoming records share are left alone: they name several parties.
 */
export function adoptStoredRows(records: DbReadyRecord[], stored: StoredRowKey[]): number {
  const held = new Set(stored.map((row) => row.contentHash));
  const taken = new Set(records.map((record) => record.contentHash));
  const keyOf = (record: DbReadyRecord) => noticeKey(record.finalNoticeUrl || record.sourceUrl);
  const uses = new Map<string, number>();
  for (const record of records) uses.set(keyOf(record), (uses.get(keyOf(record)) ?? 0) + 1);
  const newestFirst = [...stored].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  let adopted = 0;
  for (const record of records) {
    const key = keyOf(record);
    if (held.has(record.contentHash) || !key || uses.get(key) !== 1) continue;
    const rows = newestFirst.filter((item) => noticeKey(item.noticeUrl) === key && item.dateIssued === record.dateIssued && !taken.has(item.contentHash));
    // Copies of one party are fine. Several parties on the notice: only the one this record names.
    const several = !ONE_LINE_PER_NOTICE.has(record.regulator) && new Set(rows.map((item) => nameKey(item.firmIndividual))).size > 1;
    const row = several ? rows.find((item) => nameKey(item.firmIndividual) === nameKey(record.firmIndividual)) : rows[0];
    if (!row) continue;
    record.contentHash = row.contentHash;
    taken.add(row.contentHash);
    adopted += 1;
  }
  return adopted;
}

/**
 * The check every other collection gets. A record whose hash is new, although the same party, date and notice are
 * already stored, is that same case read differently, never a second one. Addresses that hold several cases are
 * left alone: a list page, or a notice that several incoming records share.
 */
export function adoptSameCases(records: DbReadyRecord[], stored: StoredRowKey[]): number {
  const held = new Set(stored.map((row) => row.contentHash));
  const taken = new Set(records.map((record) => record.contentHash));
  const uses = new Map<string, number>();
  const dates = new Map<string, Set<string>>();
  const count = (key: string, date: string) => dates.set(key, (dates.get(key) ?? new Set()).add(date));
  for (const row of stored) if (row.hasNotice) count(noticeKey(row.noticeUrl), row.dateIssued);
  for (const record of records) {
    const key = noticeKey(record.finalNoticeUrl);
    uses.set(key, (uses.get(key) ?? 0) + 1);
    count(key, record.dateIssued);
  }
  const visibleFirst = [...stored].sort((a, b) => Number(a.hidden ?? false) - Number(b.hidden ?? false) || b.updatedAt.localeCompare(a.updatedAt));

  let adopted = 0;
  for (const record of records) {
    const key = noticeKey(record.finalNoticeUrl);
    if (held.has(record.contentHash) || !key || uses.get(key) !== 1 || dates.get(key)!.size !== 1) continue;
    const rows = visibleFirst.filter((item) => item.hasNotice && noticeKey(item.noticeUrl) === key && !taken.has(item.contentHash));
    const shown = new Set(rows.filter((item) => !item.hidden).map((item) => nameKey(item.firmIndividual)));
    // One party shown for the notice: its name was corrected here, or is read differently now.
    const row = rows.find((item) => nameKey(item.firmIndividual) === nameKey(record.firmIndividual)) ?? (shown.size === 1 ? rows[0] : undefined);
    if (!row) continue;
    record.contentHash = row.contentHash;
    taken.add(row.contentHash);
    adopted += 1;
  }
  return adopted;
}

const withoutQuery = (url: string | null | undefined) => noticeKey((url ?? "").split("?")[0]);
/** "the investment fund manager " before a capitalised name. "of" and the like would make it a person at the firm. */
const CLASS_PREFIX = /^(?:the|an?)\s+(?:(?!(?:of|at|for|by|to|with)\b)(?:[a-zà-ÿ][a-zà-ÿ’'-]*|PFS|\([^)]*\)),?\s+)+(?=[^a-zà-ÿ(\s])/;

/** The party without class wording, register history or company form, so two spellings of one party are equal. */
function plainName(name: string) {
  return nameKey(name
    .replace(/\s*\((?:formerly|deleted|two|three|four|five)\b.*$/i, "")
    .replace(/\(?[“"(]*approved statutory auditor[”")]*\)?/i, "")
    .replace(/^Unnamed\s+/, "a ").replace(CLASS_PREFIX, "")
    .replace(/^(?:an?|the)\s+/i, "").replace(/^(?:two|three|four|five)\s+(?=[a-zà-ÿ])/i, "")
    .replace(/\s+(?:AB|A\/S|Ltd|plc)\.?$/i, ""));
}

export interface StoredCopy { kept: string; copy: string }

/**
 * Earlier imports left several copies of some decisions. The site hides copies only while
 * they are identical, so a correction to one would bring the others back into view. This
 * finds the copies of each incoming record: same notice, same date, and the name the stored
 * row had until now or a form of the new one. Another party on the notice is not a copy.
 */
export function findStoredCopies(records: DbReadyRecord[], stored: StoredRowKey[]): StoredCopy[] {
  const incoming = new Set(records.map((record) => record.contentHash));
  const byHash = new Map(stored.map((row) => [row.contentHash, row]));
  const count = (keys: string[]) => keys.reduce((map, key) => map.set(key, (map.get(key) ?? 0) + 1), new Map<string, number>());
  const notices = count(records.map((record) => noticeKey(record.finalNoticeUrl)));
  const sources = count(records.map((record) => withoutQuery(record.sourceUrl)));

  return records.flatMap((record) => {
    const notice = noticeKey(record.finalNoticeUrl);
    const source = withoutQuery(record.sourceUrl);
    const previous = byHash.get(record.contentHash)?.firmIndividual;
    const name = plainName(record.firmIndividual);
    return stored.filter((row) => {
      if (incoming.has(row.contentHash) || row.dateIssued !== record.dateIssued) return false;
      const sameNotice = notice !== "" && notices.get(notice) === 1 && noticeKey(row.noticeUrl) === notice;
      const sameSource = source !== "" && sources.get(source) === 1 && withoutQuery(row.sourceUrl) === source;
      if (!sameNotice && !sameSource) return false;
      if (sameNotice && ONE_LINE_PER_NOTICE.has(record.regulator)) return true;
      if (previous !== undefined && nameKey(previous) === nameKey(row.firmIndividual)) return true;
      // An old reading error gave the regulator itself as the party.
      if (record.regulatorFullName && nameKey(row.firmIndividual) === nameKey(record.regulatorFullName)) return true;
      return name !== "" && plainName(row.firmIndividual) === name;
    }).map((row) => ({ kept: record.contentHash, copy: row.contentHash }));
  });
}

async function readStored(sql: postgres.Sql, regulator: string): Promise<StoredRowKey[]> {
  const rows = await sql`
    SELECT content_hash, firm_individual, date_issued::text AS date_issued, source_url,
           COALESCE(NULLIF(final_notice_url, ''), source_url) AS url, COALESCE(updated_at, created_at)::text AS updated_at,
           COALESCE(final_notice_url, '') <> '' AS has_notice,
           EXISTS (SELECT 1 FROM regulatory_case_suppressions s WHERE s.source_row_id = eu_fines.id::text) AS hidden
    FROM eu_fines WHERE regulator = ${regulator}`;
  return rows.map((row) => ({
    contentHash: String(row.content_hash), firmIndividual: String(row.firm_individual), dateIssued: String(row.date_issued),
    noticeUrl: String(row.url ?? ""), sourceUrl: String(row.source_url ?? ""), updatedAt: String(row.updated_at ?? ""),
    hasNotice: row.has_notice === true, hidden: row.hidden === true,
  }));
}

/** Matches records to stored rows, and lists the copies to bring into line once they are written. */
export async function adoptStoredEuFineRows(sql: postgres.Sql, regulator: string, records: DbReadyRecord[]) {
  const stored = await readStored(sql, regulator);
  return { adopted: adoptStoredRows(records, stored), copies: findStoredCopies(records, stored) };
}

export async function adoptSameEuFineCases(sql: postgres.Sql, regulator: string, records: DbReadyRecord[]) {
  return adoptSameCases(records, await readStored(sql, regulator));
}

/** Gives each copy the values of the row just written. Reviewed, corrected and suppressed rows are left as they are, and their values are not passed on. */
export async function alignStoredCopies(sql: postgres.Sql, copies: StoredCopy[], keepAmountWhenNull: boolean): Promise<number> {
  if (copies.length === 0) return 0;
  const corrected = [...loadVerifiedCorrectionIds("eu_fines")];
  const result = await sql`
    UPDATE eu_fines c SET
      firm_individual = k.firm_individual, firm_category = k.firm_category,
      amount = CASE WHEN ${keepAmountWhenNull} AND k.amount IS NULL THEN c.amount ELSE k.amount END,
      amount_eur = CASE WHEN ${keepAmountWhenNull} AND k.amount IS NULL THEN c.amount_eur ELSE k.amount_eur END,
      amount_gbp = CASE WHEN ${keepAmountWhenNull} AND k.amount IS NULL THEN c.amount_gbp ELSE k.amount_gbp END,
      currency = k.currency, breach_type = k.breach_type, breach_categories = k.breach_categories, summary = k.summary,
      final_notice_url = k.final_notice_url, source_url = k.source_url, updated_at = NOW()
    FROM unnest(${copies.map((item) => item.kept)}::text[], ${copies.map((item) => item.copy)}::text[]) AS pair(kept, copy)
    JOIN eu_fines k ON k.content_hash = pair.kept
    WHERE c.content_hash = pair.copy
      AND NOT (c.id::text = ANY(${corrected}))
      AND NOT EXISTS (SELECT 1 FROM regulatory_case_amount_reviews r WHERE r.source_row_id IN (c.id::text, k.id::text))
      AND NOT EXISTS (SELECT 1 FROM regulatory_case_suppressions s WHERE s.source_row_id IN (c.id::text, k.id::text))
      AND (c.firm_individual, c.amount, c.final_notice_url, c.source_url, c.summary, c.breach_categories::text)
          IS DISTINCT FROM (k.firm_individual, k.amount, k.final_notice_url, k.source_url, k.summary, k.breach_categories::text)`;
  return result.count;
}

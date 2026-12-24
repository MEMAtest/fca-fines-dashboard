import type postgres from "postgres";
import type { UKEnforcementSeedRecord } from "../data/ukEnforcementSeed.js";
import { buildEnforcementSourceIdentityKey } from "./ukEnforcementIdentity.js";

export interface StoredNotice { noticeUrl: string; firmIndividual: string; sourceIdentityKey: string }

const isFinalNotice = (record: UKEnforcementSeedRecord) =>
  record.regulator === "FCA" && record.noticeUrl.includes("/publication/final-notices/");
const urlKey = (url: string) => url.trim().toLowerCase().replace(/\/+$/, "");

const partyWords = (name: string) => name.replace(/\s+(?:t\/a|trading as)\b.*$/i, "").replace(/^(?:Mr|Mrs|Ms|Miss|Dr|Mx)\.?\s+/i, "")
  .toLowerCase().split(/\s+/).map((word) => word.replace(/[^a-z0-9]/g, "")).filter((word) => word && !/^(?:ltd|limited|plc|llp)$/.test(word));

/** One party written two ways: the same words, a longer form of the same name, or the same first and last name. */
export function sameFcaParty(a: string, b: string): boolean {
  const [short, long] = [partyWords(a), partyWords(b)].sort((x, y) => x.length - y.length);
  if (short.length === 0) return false;
  if (short.join("") === long.join("") || short.every((word, index) => word === long[index])) return true;
  return short.length > 1 && short[0] === long[0] && short[short.length - 1] === long[long.length - 1];
}

/**
 * A final notice can already be stored, sometimes with the party written another way
 * ("John Burford" on the old listing, "John Charles Burford" on the notice).
 *   - A record read only from the notice adds nothing to a stored row and has no
 *     amount, so it is left out: it must never replace what a press release gave us.
 *   - A record from a press release takes the stored name and identity, so the row
 *     updates in place and is not stored twice.
 */
export function adoptStoredIdentities(records: UKEnforcementSeedRecord[], stored: StoredNotice[]): UKEnforcementSeedRecord[] {
  return records.flatMap((record) => {
    if (!isFinalNotice(record)) return [record];
    const row = stored.find((item) => urlKey(item.noticeUrl) === urlKey(record.noticeUrl) && sameFcaParty(item.firmIndividual, record.firmIndividual));
    if (!row) return [record];
    if (urlKey(record.sourceUrl) === urlKey(record.noticeUrl)) return [];
    if (row.sourceIdentityKey === buildEnforcementSourceIdentityKey(record)) return [record];
    const subject = row.sourceIdentityKey.split("::")[1];
    return [subject ? { ...record, firmIndividual: row.firmIndividual, identityFirm: subject } : record];
  });
}

export async function adoptStoredFcaIdentities(sql: postgres.Sql, records: UKEnforcementSeedRecord[]) {
  const urls = records.filter(isFinalNotice).map((record) => urlKey(record.noticeUrl));
  if (urls.length === 0) return records;
  const rows = await sql`
    SELECT notice_url, firm_individual, source_identity_key
    FROM uk_enforcement_actions
    WHERE regulator = 'FCA' AND lower(rtrim(notice_url, '/')) = ANY(${urls})
  `;
  return adoptStoredIdentities(records, rows.map((row) => ({
    noticeUrl: String(row.notice_url), firmIndividual: String(row.firm_individual), sourceIdentityKey: String(row.source_identity_key),
  })));
}

import type postgres from "postgres";
import type { UKEnforcementSeedRecord } from "../data/ukEnforcementSeed.js";
import { buildEnforcementSourceIdentityKey } from "./ukEnforcementIdentity.js";

export interface StoredNotice { noticeUrl: string; firmIndividual: string; sourceIdentityKey: string }

const isFinalNotice = (record: UKEnforcementSeedRecord) =>
  record.regulator === "FCA" && record.noticeUrl.includes("/publication/final-notices/");
const urlKey = (url: string) => url.trim().toLowerCase().replace(/\/+$/, "");

/**
 * A final notice is addressed to one party. The same party can be written two ways
 * ("John Burford" on the old listing, "John Charles Burford" on the notice), which
 * would store it twice. When exactly one stored row and one incoming record share a
 * notice, the record takes the stored name and identity, so the row updates in place.
 */
export function adoptStoredIdentities(records: UKEnforcementSeedRecord[], stored: StoredNotice[]): UKEnforcementSeedRecord[] {
  const group = <T>(items: T[], key: (item: T) => string) => items.reduce((map, item) =>
    map.set(key(item), [...(map.get(key(item)) ?? []), item]), new Map<string, T[]>());
  const storedByUrl = group(stored, (row) => urlKey(row.noticeUrl));
  const incomingByUrl = group(records.filter(isFinalNotice), (record) => urlKey(record.noticeUrl));

  return records.map((record) => {
    if (!isFinalNotice(record)) return record;
    const rows = storedByUrl.get(urlKey(record.noticeUrl)) ?? [];
    if (rows.length !== 1 || incomingByUrl.get(urlKey(record.noticeUrl))?.length !== 1) return record;
    if (rows[0].sourceIdentityKey === buildEnforcementSourceIdentityKey(record)) return record;
    const subject = rows[0].sourceIdentityKey.split("::")[1];
    return subject ? { ...record, firmIndividual: rows[0].firmIndividual, identityFirm: subject } : record;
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

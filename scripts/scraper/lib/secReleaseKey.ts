/**
 * One SEC press release, whatever URL form it was stored under.
 *
 * The same release has appeared as ".../press-releases/2012-2012-231htm", ".../2024-46" and, since SEC added
 * title slugs to its listing, ".../2025-141-sec-charges-canadian-citizen-...". Content-hash identity includes the
 * URL, so each form (and each full re-ingest) created another row for the same release.
 */
export function secReleaseKey(url: string | null | undefined): string | null {
  const match = (url ?? '').match(/\/press-releases\/((?:\d{4}-)?\d{4}-\d+(?:htm)?)(?:-|\/|$|\?|#)/i);
  return match ? match[1].toLowerCase() : null;
}

export interface StoredSecIdentity {
  content_hash: string;
  source_url: string;
  final_notice_url: string | null;
  firm_category: string | null;
  amount: string | number | null;
  created_at: string | Date;
}

const rank = (row: StoredSecIdentity) =>
  (row.firm_category !== 'Unnamed party' ? 8 : 0) + (row.amount !== null ? 4 : 0);

/** The stored row an incoming record for the same release must update: named, then with an amount, then newest. */
export function pickStoredSecRow(rows: StoredSecIdentity[]): StoredSecIdentity | null {
  return [...rows].sort((a, b) => rank(b) - rank(a) || +new Date(b.created_at) - +new Date(a.created_at))[0] ?? null;
}

/**
 * Re-points incoming records at the row already stored for the same release, so the upsert updates it instead of
 * inserting a second copy under a new URL form or hash. Records for releases not stored yet are untouched.
 */
export function alignSecRecordsToStored<T extends { contentHash: string; sourceUrl: string; finalNoticeUrl: string | null }>(
  records: T[],
  stored: StoredSecIdentity[],
): T[] {
  const byKey = new Map<string, StoredSecIdentity[]>();
  const hashes = new Set<string>();
  for (const row of stored) {
    hashes.add(row.content_hash);
    const key = secReleaseKey(row.source_url);
    if (key) byKey.set(key, [...(byKey.get(key) ?? []), row]);
  }
  return records.map((record) => {
    if (hashes.has(record.contentHash)) return record;
    const key = secReleaseKey(record.sourceUrl);
    const target = key ? pickStoredSecRow(byKey.get(key) ?? []) : null;
    return target
      ? { ...record, contentHash: target.content_hash, sourceUrl: target.source_url, finalNoticeUrl: target.final_notice_url }
      : record;
  });
}

import type { VercelRequest, VercelResponse } from "@vercel/node";
import { getSqlClient } from "../../../server/db.js";
import { allowWebsiteDataRequest, authoriseDeveloperApiRequest, setDeveloperApiCache } from "../../../server/services/developerApiAccess.js";
import { NAME_LIST_IDS, type NameCounts, type NameList, type NameListId } from "../../../src/data/sanctionedNames.js";

/** The last good count from each sanctions list. A list we have never read is left out, never shown as zero. */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });
  allowWebsiteDataRequest(req);
  const access = await authoriseDeveloperApiRequest(req, res, "/api/site/country-risk/sanctioned-names");
  if (!access) return;
  try {
    const rows = await getSqlClient()(
      `SELECT DISTINCT ON (source_id) source_id, effective_at, retrieved_at, record_count, metadata->'countries' AS countries
       FROM country_risk_source_runs
       WHERE source_id = ANY($1) AND status = 'succeeded'
       ORDER BY source_id, retrieved_at DESC, id DESC`,
      [NAME_LIST_IDS.map((id) => `names-${id}`)],
    ) as unknown as Array<{ source_id: string; effective_at: string; retrieved_at: string | Date; record_count: number; countries: Record<string, NameCounts> }>;
    const lists = NAME_LIST_IDS.flatMap((id): NameList[] => {
      const row = rows.find((item) => item.source_id === `names-${id}`);
      return row ? [{ id: id as NameListId, publishedAt: row.effective_at, readAt: new Date(row.retrieved_at).toISOString().slice(0, 10), records: Number(row.record_count), countries: row.countries }] : [];
    });
    setDeveloperApiCache(res, access);
    return res.status(200).json({ lists });
  } catch (error) {
    console.error("Sanctioned names could not be read", error);
    return res.status(503).json({ error: "The counts are not available right now" });
  }
}

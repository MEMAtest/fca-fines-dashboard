import type { VercelRequest, VercelResponse } from "@vercel/node";
import { getSqlClient } from "../../server/db.js";
import { deleteOldMisses, queueWeeklyReport } from "../../server/services/askMisses.js";
import { clearOldVisitDetails } from "../../server/services/visitOrigins.js";
import { cadenceIsDue } from "../../server/services/emailDigest.js";

/** Every morning: delete Ask questions past 90 days, and clear visitor codes and towns past 13 months. On Mondays: queue the week's totals for the 07:00 email. */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Cache-Control", "no-store");
  const expected = process.env.CRON_SECRET?.trim();
  if (!expected || req.headers.authorization !== `Bearer ${expected}`) return res.status(401).json({ error: "Unauthorised" });
  try {
    const sql = getSqlClient();
    const deleted = await deleteOldMisses(sql);
    const recipient = (process.env.INTERNAL_DIGEST_EMAIL || process.env.OPS_ALERT_EMAIL || "").split(",")[0].trim();
    const queued = cadenceIsDue("weekly") && recipient ? await queueWeeklyReport(sql, recipient) : false;
    // Last, and on its own, so a fault here cannot hold up the week's email.
    const visitsCleared = await clearOldVisitDetails(sql).then(() => true, (error) => {
      console.error("Visit details clean-up failed", error instanceof Error ? error.message : error);
      return false;
    });
    return res.status(200).json({ deleted, queued, visitsCleared });
  } catch (error) {
    console.error("Ask questions clean-up failed", error instanceof Error ? error.message : error);
    return res.status(503).json({ error: "Ask questions clean-up failed" });
  }
}

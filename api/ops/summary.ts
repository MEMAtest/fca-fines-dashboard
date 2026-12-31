import type { VercelRequest, VercelResponse } from "@vercel/node";
import { isOpsRequestAuthorised } from "../../server/services/opsAuth.js";
import { getSqlClient } from "../../server/db.js";
import { loadAskReport } from "../../server/services/askMisses.js";
import { isOwnAutomation } from "../../server/services/ownAutomation.js";
import { recordPageview } from "../../server/services/analytics.js";
import { describePageVisit } from "../../server/services/visitDetails.js";
import { loadVisitorReport } from "../../server/services/visitorSplit.js";
import { loadExportSignups, loadOpsSummary } from "../../server/services/opsSummary.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });
  if (!isOpsRequestAuthorised(req)) return res.status(401).json({ error: "Unauthorised" });
  try {
    const sql = getSqlClient();
    // Whoever is signed in here is one of us, so this browser's visits today are not counted as a visitor's.
    const browser = req.headers["user-agent"] ?? "";
    if (browser.startsWith("Mozilla/") && !isOwnAutomation(req.headers)) await recordPageview("/ops", browser, { ...describePageVisit(req.headers), team: true }).catch(() => undefined);
    const [summary, signups, ask, visitors] = await Promise.all([
      loadOpsSummary(),
      loadExportSignups(),
      loadAskReport(sql, 30).catch(() => null),
      loadVisitorReport(sql, 30).catch((error) => {
        console.error("Visitor split failed", error instanceof Error ? error.message : error);
        return null;
      }),
    ]);
    return res.status(200).json({ ...summary, signups, ask, visitors });
  } catch (error) {
    console.error("Operations summary failed", error instanceof Error ? error.message : error);
    return res.status(503).json({ error: "Operations summary is unavailable" });
  }
}

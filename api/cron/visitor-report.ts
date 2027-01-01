import type { VercelRequest, VercelResponse } from "@vercel/node";
import { getSqlClient } from "../../server/db.js";
import { saveVisitorSnapshot } from "../../server/services/visitorSnapshot.js";

/** Every 15 minutes: save the visitor report that RUNway shows. */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Cache-Control", "no-store");
  const expected = process.env.CRON_SECRET?.trim();
  if (!expected || req.headers.authorization !== `Bearer ${expected}`) return res.status(401).json({ error: "Unauthorised" });
  try {
    return res.status(200).json(await saveVisitorSnapshot(getSqlClient()));
  } catch (error) {
    console.error("Visitor report failed", error instanceof Error ? error.message : error);
    return res.status(503).json({ error: "Visitor report failed" });
  }
}

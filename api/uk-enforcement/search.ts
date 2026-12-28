import type { VercelRequest, VercelResponse } from "@vercel/node";
import { authoriseDeveloperApiRequest, setDeveloperApiCache } from "../../server/services/developerApiAccess.js";
import { listUKEnforcementActions } from "../../server/services/ukEnforcement.js";

export const config = {
  maxDuration: 30,
};

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }
  const access = await authoriseDeveloperApiRequest(req, res, "/api/uk-enforcement/search");
  if (!access) return;
  setDeveloperApiCache(res, access);

  try {
    const result = await listUKEnforcementActions(
      req.query as Record<string, string>,
    );
    return res.status(200).json(result);
  } catch (error) {
    console.error("UK enforcement search error:", error);
    return res.status(500).json({
      success: false,
      error: "UK enforcement search failed",
    });
  }
}

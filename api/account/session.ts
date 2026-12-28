import type { VercelRequest, VercelResponse } from "@vercel/node";
import { getSqlClient } from "../../server/db.js";
import { allowMethod, readSession, unavailable } from "../../server/services/exportAccount.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!allowMethod(req, res, "GET")) return;
  const memberId = readSession(req);
  if (memberId === null) return res.status(200).json({ signedIn: false });
  try {
    const [member] = await getSqlClient()("SELECT email FROM export_members WHERE id = $1", [memberId]);
    return res.status(200).json(member ? { signedIn: true, email: String(member.email) } : { signedIn: false });
  } catch (error) {
    return unavailable(res, "Export session check failed", error);
  }
}

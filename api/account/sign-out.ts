import type { VercelRequest, VercelResponse } from "@vercel/node";
import { allowMethod, clearedSessionCookie } from "../../server/services/exportAccount.js";

export default function handler(req: VercelRequest, res: VercelResponse) {
  if (!allowMethod(req, res, "POST")) return;
  res.setHeader("Set-Cookie", clearedSessionCookie());
  return res.status(200).json({ ok: true });
}

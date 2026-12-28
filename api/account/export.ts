import type { VercelRequest, VercelResponse } from "@vercel/node";
import { z } from "zod";
import { getSqlClient } from "../../server/db.js";
import { allowMethod, readSession, unavailable } from "../../server/services/exportAccount.js";

const schema = z.object({
  what: z.string().trim().min(1).max(60),
  format: z.string().trim().min(1).max(10),
  rows: z.number().int().min(0).max(10_000_000),
  path: z.string().startsWith("/").max(300),
});

const signedOut = (res: VercelResponse) => res.status(401).json({ error: "sign_up_required" });

/** Called just before the browser makes a file. A 200 means "signed in, and recorded". */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!allowMethod(req, res, "POST")) return;
  const memberId = readSession(req);
  if (memberId === null) return signedOut(res);
  const parsed = schema.safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: "invalid_export" });
  const { what, format, rows, path } = parsed.data;
  try {
    const sql = getSqlClient();
    const [member] = await sql("UPDATE export_members SET last_export_at = NOW() WHERE id = $1 RETURNING email", [memberId]);
    if (!member) return signedOut(res);
    await sql(
      "INSERT INTO export_log (member_id, what, format, row_count, page_path) VALUES ($1, $2, $3, $4, $5)",
      // Query text can hold a search someone typed: only the page is kept.
      [memberId, what, format, rows, path.split(/[?#]/)[0]],
    );
    return res.status(200).json({ ok: true, email: String(member.email) });
  } catch (error) {
    return unavailable(res, "Export could not be recorded", error);
  }
}

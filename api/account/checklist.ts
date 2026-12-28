/** A signed-in reader's saved checklist for one country: GET ?country=IR, or POST to keep a new copy. */
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { z } from "zod";
import { getSqlClient } from "../../server/db.js";
import { allowMethod, readSession, unavailable } from "../../server/services/exportAccount.js";

const country = z.string().regex(/^[A-Z]{2}$/);
const key = z.string().min(1).max(200);
const activity = z.object({
  answers: z.record(z.string().max(40), z.string().max(60)),
  done: z.array(key).max(60),
  points: z.record(key, z.array(z.number().int().min(0).max(40)).max(40)),
  notes: z.record(key, z.string().max(500)),
}).strict();
const work = z.partialRecord(z.enum(["onboarding", "payments", "trade", "corporate", "monitoring"]), activity);
export const checklistSchema = z.object({ country, work }).strict();
const MAX_BYTES = 60_000;

const signedOut = (res: VercelResponse) => res.status(401).json({ error: "sign_in_required", message: "Sign in to keep this on every device." });

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const saving = req.method === "POST";
  if (!allowMethod(req, res, saving ? "POST" : "GET")) return;
  const memberId = readSession(req);
  if (memberId === null) return signedOut(res);
  const sql = getSqlClient();

  try {
    if (!saving) {
      const wanted = country.safeParse(req.query?.country);
      if (!wanted.success) return res.status(400).json({ error: "bad_country", message: "Choose a country." });
      const [row] = await sql("SELECT work, saved_at FROM member_checklists WHERE member_id = $1 AND country = $2", [memberId, wanted.data]);
      return res.status(200).json({ saved: row ? { work: row.work, savedAt: new Date(String(row.saved_at)).toISOString() } : null });
    }
    const parsed = checklistSchema.safeParse(req.body ?? {});
    if (!parsed.success || JSON.stringify(parsed.data.work).length > MAX_BYTES) {
      return res.status(400).json({ error: "bad_checklist", message: "We could not save this checklist." });
    }
    const [member] = await sql("SELECT email FROM export_members WHERE id = $1", [memberId]);
    if (!member) return signedOut(res);
    // Nothing left in it: the reader has cleared it, so nothing is kept.
    if (!Object.keys(parsed.data.work).length) {
      await sql("DELETE FROM member_checklists WHERE member_id = $1 AND country = $2", [memberId, parsed.data.country]);
      return res.status(200).json({ ok: true, savedAt: null });
    }
    const [row] = await sql(
      `INSERT INTO member_checklists (member_id, country, work, saved_at)
       VALUES ($1, $2, $3::text::jsonb, NOW())
       ON CONFLICT (member_id, country) DO UPDATE SET work = EXCLUDED.work, saved_at = NOW()
       RETURNING saved_at`,
      [memberId, parsed.data.country, JSON.stringify(parsed.data.work)],
    );
    return res.status(200).json({ ok: true, savedAt: new Date(String(row.saved_at)).toISOString() });
  } catch (error) {
    return unavailable(res, "Checklist save failed", error);
  }
}

/** A signed-in reader's own country ratings: GET every decision, or POST one more. Nothing is ever changed or removed here. */
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { z } from "zod";
import { getSqlClient } from "../../server/db.js";
import { allowMethod, readSession, unavailable } from "../../server/services/exportAccount.js";
import { getCountryByIso2 } from "../../src/data/countries.js";
import { reviewDateProblem, OWN_LEVELS, REASON_MAX, REASON_MIN, type OwnDecision } from "../../src/data/ownRatings.js";
import { seenToday } from "../../src/data/seenToday.js";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().startsWith(value));
export const decisionSchema = z.object({
  country: z.string().regex(/^[A-Z]{2}$/).refine((code) => Boolean(getCountryByIso2(code))),
  level: z.enum(OWN_LEVELS).nullable(),
  reason: z.string().trim().min(REASON_MIN).max(REASON_MAX),
  reviewOn: day.nullish(),
  /** Who the page thinks is signed in. Another tab may have changed that. */
  account: z.string().max(254),
}).strict();
/** Far more than 214 countries reviewed every year for a decade would need. */
const MOST = 5_000;

const signedOut = (res: VercelResponse) => res.status(401).json({ error: "sign_in_required", message: "Sign in to keep your own ratings." });
const COLUMNS = "id, country, level, reason, to_char(review_on, 'YYYY-MM-DD') AS review_on, seen, created_at";
const shown = (row: Record<string, unknown>): OwnDecision => ({
  id: Number(row.id), country: String(row.country), level: row.level as OwnDecision["level"], reason: String(row.reason),
  reviewOn: row.review_on ? String(row.review_on) : null, seen: row.seen as OwnDecision["seen"], at: new Date(row.created_at as string).toISOString(),
});

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const saving = req.method === "POST";
  if (!allowMethod(req, res, saving ? "POST" : "GET")) return;
  const memberId = readSession(req);
  if (memberId === null) return signedOut(res);
  try {
    const sql = getSqlClient();
    const [member] = await sql("SELECT email FROM export_members WHERE id = $1", [memberId]);
    if (!member) return signedOut(res);
    if (!saving) {
      const rows = await sql(`SELECT ${COLUMNS} FROM member_country_ratings WHERE member_id = $1 ORDER BY id DESC LIMIT ${MOST}`, [memberId]);
      return res.status(200).json({ email: String(member.email), decisions: rows.map(shown) });
    }
    const parsed = decisionSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ error: "bad_rating", message: `Choose a rating and give a reason of ${REASON_MIN} to ${REASON_MAX} characters.` });
    }
    const { country, level, reason, reviewOn, account } = parsed.data;
    if (account.toLowerCase() !== String(member.email).toLowerCase()) return res.status(409).json({ error: "other_account", message: "Not saved. You are signed in with a different account now." });
    // A day of leeway, because it can already be tomorrow or still be yesterday where the reader is.
    const problem = reviewOn && reviewDateProblem(reviewOn, new Date(Date.now() - 86_400_000).toISOString().slice(0, 10));
    if (problem) return res.status(400).json({ error: "bad_date", message: problem });
    const [row] = await sql(
      `INSERT INTO member_country_ratings (member_id, country, level, reason, review_on, seen)
       SELECT $1, $2, $3, $4, $5::date, $6::text::jsonb
       WHERE (SELECT COUNT(*) FROM member_country_ratings WHERE member_id = $1) < ${MOST}
       RETURNING ${COLUMNS}`,
      [memberId, country, level, reason, reviewOn ?? null, JSON.stringify(seenToday(country))],
    );
    if (!row) return res.status(409).json({ error: "full", message: "Your account holds as many decisions as we can keep. Email us and we will help." });
    return res.status(200).json({ ok: true, decision: shown(row) });
  } catch (error) {
    return unavailable(res, "Own country rating failed", error);
  }
}

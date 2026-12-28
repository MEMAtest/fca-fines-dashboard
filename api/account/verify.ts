import type { VercelRequest, VercelResponse } from "@vercel/node";
import { z } from "zod";
import { getSqlClient, type SqlClient } from "../../server/db.js";
import {
  CODE_MAX_TRIES, accountConfigured, allowMethod, hashCode, issueSession, sameHash, sessionCookie, unavailable,
} from "../../server/services/exportAccount.js";

const schema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  code: z.string().regex(/^\d{6}$/),
  name: z.string().trim().max(120).optional(),
  organisation: z.string().trim().max(200).optional(),
});

const expired = (res: VercelResponse) =>
  res.status(400).json({ error: "code_expired", message: "That code has expired or been used. Ask for a new one." });

async function joinWeeklyDigest(sql: SqlClient, email: string) {
  try {
    // They have just proved the address, so no second confirmation email. An active subscription is left as it is.
    await sql(
      `INSERT INTO digest_subscriptions (email, frequency, status, email_verified)
       VALUES ($1, 'weekly', 'active', TRUE)
       ON CONFLICT (email) DO UPDATE SET frequency = 'weekly', status = 'active', email_verified = TRUE,
         verification_token = NULL, verification_expires_at = NULL
       WHERE digest_subscriptions.status <> 'active'`,
      [email],
    );
  } catch (error) {
    console.error("Weekly digest sign-up failed", error instanceof Error ? error.message : error);
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!allowMethod(req, res, "POST")) return;
  const parsed = schema.safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: "wrong_code", message: "Enter the 6-digit code from the email." });
  const { email, code } = parsed.data;
  if (!accountConfigured()) return unavailable(res, "Export sign-up is not configured");

  try {
    const sql = getSqlClient();
    // The try is counted before the comparison, so parallel guesses cannot get more than the limit.
    const [pending] = await sql(
      `UPDATE export_sign_in_codes SET attempts = attempts + 1
        WHERE id = (SELECT id FROM export_sign_in_codes WHERE email = $1 AND consumed_at IS NULL ORDER BY id DESC LIMIT 1)
          AND consumed_at IS NULL AND expires_at > NOW() AND attempts < $2
       RETURNING id, code_hash, name, organisation, weekly_digest, attempts`,
      [email, CODE_MAX_TRIES],
    );
    if (!pending) return expired(res);
    if (!sameHash(String(pending.code_hash), hashCode(email, code)!)) {
      return Number(pending.attempts) >= CODE_MAX_TRIES
        ? res.status(400).json({ error: "too_many_tries", message: "Too many wrong tries. Ask for a new code." })
        : res.status(400).json({ error: "wrong_code", message: "That code is not right. Check the email and try again." });
    }

    const [member] = await sql("SELECT name, organisation FROM export_members WHERE email = $1", [email]);
    const name = member?.name || parsed.data.name || pending.name;
    const organisation = member?.organisation || parsed.data.organisation || pending.organisation;
    if (!name || !organisation) {
      // Right code, details still needed: it stays usable and the try is not counted.
      await sql("UPDATE export_sign_in_codes SET attempts = attempts - 1 WHERE id = $1", [pending.id]);
      return res.status(200).json({ ok: true, needsDetails: true });
    }

    const used = await sql(
      "UPDATE export_sign_in_codes SET consumed_at = NOW() WHERE id = $1 AND consumed_at IS NULL RETURNING id",
      [pending.id],
    );
    if (!used.length) return expired(res);
    const [saved] = await sql(
      `INSERT INTO export_members (email, name, organisation, weekly_digest, verified_at)
       VALUES ($1, $2, $3, $4, NOW())
       ON CONFLICT (email) DO UPDATE SET verified_at = NOW(),
         weekly_digest = export_members.weekly_digest OR EXCLUDED.weekly_digest
       RETURNING id`,
      [email, name, organisation, Boolean(pending.weekly_digest)],
    );
    const token = issueSession(Number(saved?.id));
    if (!token) return unavailable(res, "Export session could not be signed");
    if (pending.weekly_digest) await joinWeeklyDigest(sql, email);
    res.setHeader("Set-Cookie", sessionCookie(token));
    return res.status(200).json({ ok: true, signedIn: true, email });
  } catch (error) {
    return unavailable(res, "Export code check failed", error);
  }
}

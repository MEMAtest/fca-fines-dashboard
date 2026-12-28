import type { VercelRequest, VercelResponse } from "@vercel/node";
import { z } from "zod";
import { getSqlClient } from "../../server/db.js";
import {
  CODE_TTL_MINUTES, accountConfigured, allowMethod, countCode, hashCode, limiterKey, networkAddress,
  newCode, purgeExportData, sendCodeEmail, unavailable,
} from "../../server/services/exportAccount.js";

const schema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  name: z.string().trim().max(120).optional(),
  organisation: z.string().trim().max(200).optional(),
  weeklyDigest: z.boolean().optional(),
  website: z.string().max(500).optional(),
});

/**
 * Emails a sign-in code. The answer is the same whether or not the address has
 * signed up before: nothing here reads the member table.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!allowMethod(req, res, "POST")) return;
  const parsed = schema.safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: "invalid_email", message: "Enter a valid email address." });
  const { email, name, organisation, weeklyDigest, website } = parsed.data;
  if (website) return res.status(200).json({ ok: true });
  if (!accountConfigured()) return unavailable(res, "Export sign-up is not configured");

  const now = new Date();
  const code = newCode();
  try {
    const sql = getSqlClient();
    const network = limiterKey("network", networkAddress(req))!;
    const address = limiterKey("email", email)!;
    if (!(await countCode(sql, network, now)) || !(await countCode(sql, address, now))) {
      res.setHeader("Retry-After", "3600");
      return res.status(429).json({ error: "too_many_codes", message: "Too many codes have been requested. Please try again in an hour." });
    }
    // Only the newest code for an address works.
    await sql("UPDATE export_sign_in_codes SET consumed_at = NOW() WHERE email = $1 AND consumed_at IS NULL", [email]);
    await sql(
      `INSERT INTO export_sign_in_codes (email, code_hash, name, organisation, weekly_digest, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [email, hashCode(email, code), name || null, organisation || null, Boolean(weeklyDigest),
        new Date(now.getTime() + CODE_TTL_MINUTES * 60_000).toISOString()],
    );
    try {
      await purgeExportData(sql);
    } catch (error) {
      console.warn("Export sign-up purge skipped", error instanceof Error ? error.message : error);
    }
  } catch (error) {
    return unavailable(res, "Export sign-up could not be saved", error);
  }

  try {
    await sendCodeEmail(email, code);
  } catch (error) {
    console.error("Export code email failed", error instanceof Error ? error.message : error);
    return res.status(502).json({ error: "email_failed", message: "We could not send the email. Please try again." });
  }
  return res.status(200).json({ ok: true });
}

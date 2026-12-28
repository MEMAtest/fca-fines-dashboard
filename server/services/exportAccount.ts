/**
 * The free sign-up that sits in front of every data export: an emailed 6-digit
 * code, then a signed cookie. Keys are derived with HKDF from the same
 * server-only secret as siteToken.ts, so no new secret is needed. Everything
 * here fails closed when that secret is missing.
 */
import { createHmac, hkdfSync, randomInt, timingSafeEqual } from "node:crypto";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { SendEmailCommand, SESClient } from "@aws-sdk/client-ses";
import type { SqlClient } from "../db.js";
import { exportCodeEmail } from "./emailTemplates/account.js";

export const ACCOUNT_COOKIE = "ra_account";
export const SESSION_TTL_SECONDS = 180 * 24 * 60 * 60;
export const CODE_TTL_MINUTES = 15;
export const CODE_MAX_TRIES = 5;
export const CODES_PER_HOUR = 5;
const SESSION_CONTEXT = "regactions-export-session-v1";
const CODE_CONTEXT = "regactions-export-code-v1";

function deriveKey(context: string, env: NodeJS.ProcessEnv): Buffer | null {
  const secret = env.CRON_SECRET?.trim();
  if (!secret) return null;
  return Buffer.from(hkdfSync("sha256", secret, "", context, 32));
}

function keyed(context: string, value: string, env: NodeJS.ProcessEnv): string | null {
  const key = deriveKey(context, env);
  return key ? createHmac("sha256", key).update(value).digest("hex") : null;
}

export const accountConfigured = (env: NodeJS.ProcessEnv = process.env) => Boolean(env.CRON_SECRET?.trim());

export function newCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

export function hashCode(email: string, code: string, env: NodeJS.ProcessEnv = process.env): string | null {
  return keyed(CODE_CONTEXT, `code:${email}:${code}`, env);
}

export function sameHash(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Keyed, so the address itself is never stored. */
export function limiterKey(kind: "email" | "network", value: string, env: NodeJS.ProcessEnv = process.env): string | null {
  const hash = keyed(CODE_CONTEXT, `${kind}:${value}`, env);
  return hash ? `${kind}:${hash}` : null;
}

export function networkAddress(req: VercelRequest): string {
  const forwarded = req.headers?.["x-forwarded-for"];
  const first = (Array.isArray(forwarded) ? forwarded[0] : forwarded ?? "").split(",")[0]?.trim();
  return first || req.socket?.remoteAddress || "unknown";
}

/** Counts one code against an hourly bucket. Throws when the count cannot be read. */
export async function countCode(sql: SqlClient, key: string, now: Date): Promise<boolean> {
  const rows = await sql(
    `INSERT INTO export_code_rate (bucket, window_start, sent)
     VALUES ($1, date_trunc('hour', $2::timestamptz), 1)
     ON CONFLICT (bucket, window_start) DO UPDATE SET sent = export_code_rate.sent + 1
     RETURNING sent`,
    [key, now.toISOString()],
  );
  const sent = Number(rows[0]?.sent);
  if (!Number.isFinite(sent) || sent < 1) throw new Error("Code limiter returned nothing");
  return sent <= CODES_PER_HOUR;
}

/** Old codes, counters and long-unused accounts. The periods match the privacy notice. */
export async function purgeExportData(sql: SqlClient): Promise<void> {
  await sql("DELETE FROM export_sign_in_codes WHERE created_at < NOW() - INTERVAL '1 day'");
  await sql("DELETE FROM export_code_rate WHERE window_start < NOW() - INTERVAL '1 day'");
  await sql("DELETE FROM export_log WHERE created_at < NOW() - INTERVAL '24 months'");
  await sql("DELETE FROM export_members WHERE COALESCE(last_export_at, verified_at) < NOW() - INTERVAL '24 months'");
}

export async function sendCodeEmail(email: string, code: string): Promise<void> {
  const accessKeyId = process.env.AWS_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY?.trim();
  if (!accessKeyId || !secretAccessKey) throw new Error("Email is not configured");
  const ses = new SESClient({
    region: process.env.AWS_SES_REGION?.trim() || "eu-west-2",
    credentials: { accessKeyId, secretAccessKey },
  });
  const built = exportCodeEmail({ code, minutes: CODE_TTL_MINUTES, recipient: email });
  await ses.send(new SendEmailCommand({
    Source: process.env.SES_FROM_EMAIL?.trim() || "alerts@memaconsultants.com",
    Destination: { ToAddresses: [email] },
    Message: {
      Subject: { Data: built.subject, Charset: "UTF-8" },
      Body: { Html: { Data: built.html, Charset: "UTF-8" }, Text: { Data: built.text, Charset: "UTF-8" } },
    },
  }));
}

export function issueSession(memberId: number, now: Date = new Date(), env: NodeJS.ProcessEnv = process.env): string | null {
  const expires = Math.floor(now.getTime() / 1000) + SESSION_TTL_SECONDS;
  const payload = `v1.${memberId}.${expires}`;
  const signature = keyed(SESSION_CONTEXT, payload, env);
  return signature ? `${payload}.${signature}` : null;
}

/** The member id in a valid, unexpired session cookie, else null. */
export function readSession(req: VercelRequest, now: Date = new Date(), env: NodeJS.ProcessEnv = process.env): number | null {
  const raw = req.headers?.cookie;
  const header = Array.isArray(raw) ? raw.join(";") : raw ?? "";
  const token = header.split(";").map((part) => part.trim())
    .find((part) => part.startsWith(`${ACCOUNT_COOKIE}=`))?.slice(ACCOUNT_COOKIE.length + 1);
  const parts = token?.split(".");
  if (!parts || parts.length !== 4 || parts[0] !== "v1") return null;
  const memberId = Number(parts[1]);
  const expires = Number(parts[2]);
  if (!Number.isSafeInteger(memberId) || !Number.isInteger(expires) || expires * 1000 <= now.getTime()) return null;
  const expected = keyed(SESSION_CONTEXT, `${parts[0]}.${parts[1]}.${parts[2]}`, env);
  return expected && sameHash(expected, parts[3]) ? memberId : null;
}

const cookie = (value: string, maxAge: number) =>
  `${ACCOUNT_COOKIE}=${value}; Path=/api/account; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;

export const sessionCookie = (token: string) => cookie(token, SESSION_TTL_SECONDS);
export const clearedSessionCookie = () => cookie("", 0);

/** Shared preamble: never cached, one method only. */
export function allowMethod(req: VercelRequest, res: VercelResponse, method: "GET" | "POST"): boolean {
  res.setHeader("Cache-Control", "no-store");
  if (req.method === method) return true;
  res.setHeader("Allow", method);
  res.status(405).json({ error: "method_not_allowed" });
  return false;
}

export function unavailable(res: VercelResponse, what: string, error?: unknown) {
  if (error) console.error(what, error instanceof Error ? error.message : error);
  return res.status(503).json({ error: "unavailable", message: "This is not working just now. Please try again in a minute." });
}

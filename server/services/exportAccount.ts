/**
 * The free sign-up that sits in front of every data export: an emailed 6-digit
 * code, then a signed cookie. Keys are derived with HKDF from the same
 * server-only secret as siteToken.ts, so no new secret is needed. Everything
 * here fails closed when that secret is missing.
 */
import { emailSender } from "./emailSender.js";
import { createHmac, hkdfSync, randomInt, timingSafeEqual } from "node:crypto";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { SendEmailCommand, SESClient } from "@aws-sdk/client-ses";
import type { SqlClient } from "../db.js";
import { exportCodeEmail } from "./emailTemplates/account.js";

export const ACCOUNT_COOKIE = "ra_account";
export const SESSION_TTL_SECONDS = 180 * 24 * 60 * 60;
export const CODE_TTL_MINUTES = 15;
/**
 * Hourly caps, counted in fixed clock hours. The tight ones are per address and
 * network together, so colleagues behind one office address do not use up each
 * other's, and one outsider cannot use up anyone's. The per-address ceilings are
 * what bounds an attacker who has many networks.
 */
export const CODE_LIMITS = { pair: 5, address: 15, network: 40 };
export const TRY_LIMITS = { pair: 5, address: 50, network: 30 };
/** A code stays usable until it expires, so both sides of an hour boundary can be live at once. */
export const MAX_LIVE_CODES = 2 * CODE_LIMITS.address;
/**
 * Worst case for guessing one address in one clock hour, from any number of
 * networks with the most codes live: TRY_LIMITS.address x MAX_LIVE_CODES in a
 * million = 50 x 30 / 1,000,000 = 0.15%. From a single network it is
 * 5 x 30 / 1,000,000 = 0.015%.
 */
export const WORST_GUESS_ODDS_PER_HOUR = (TRY_LIMITS.address * MAX_LIVE_CODES) / 1_000_000;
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
export function limiterKey(kind: string, value: string, env: NodeJS.ProcessEnv = process.env): string | null {
  const hash = keyed(CODE_CONTEXT, `${kind}:${value}`, env);
  return hash ? `${kind}:${hash}` : null;
}

export function networkAddress(req: VercelRequest): string {
  const forwarded = req.headers?.["x-forwarded-for"];
  const first = (Array.isArray(forwarded) ? forwarded[0] : forwarded ?? "").split(",")[0]?.trim();
  return first || req.socket?.remoteAddress || "unknown";
}

export interface Limit { bucket: string; max: number }

/** The three buckets one request counts against: who from where, the address, the network. */
export function limitsFor(action: "code" | "try", email: string, req: VercelRequest): Limit[] {
  const caps = action === "code" ? CODE_LIMITS : TRY_LIMITS;
  const network = networkAddress(req);
  return [
    { bucket: limiterKey(`${action}-pair`, `${email}|${network}`)!, max: caps.pair },
    { bucket: limiterKey(`${action}-address`, email)!, max: caps.address },
    { bucket: limiterKey(`${action}-network`, network)!, max: caps.network },
  ];
}

/** Gives back what was counted: a send that failed, a right code, or a request that was refused. */
export async function giveBack(sql: SqlClient, limits: Limit[], now: Date): Promise<void> {
  for (const { bucket } of limits) {
    await sql(
      "UPDATE export_code_rate SET used = used - 1 WHERE bucket = $1 AND window_start = date_trunc('hour', $2::timestamptz) AND used > 0",
      [bucket, now.toISOString()],
    );
  }
}

/**
 * Counts one request against every limit, before anything is done with it.
 * A refused request is not counted, so being over one cap cannot fill another.
 * Returns how many are left on the first limit, or null when refused. Throws
 * when the count cannot be read.
 */
export async function take(sql: SqlClient, limits: Limit[], now: Date): Promise<number | null> {
  let left = 0;
  for (const [index, { bucket, max }] of limits.entries()) {
    const rows = await sql(
      `INSERT INTO export_code_rate (bucket, window_start, used)
       VALUES ($1, date_trunc('hour', $2::timestamptz), 1)
       ON CONFLICT (bucket, window_start) DO UPDATE SET used = export_code_rate.used + 1
       RETURNING used`,
      [bucket, now.toISOString()],
    );
    const used = Number(rows[0]?.used);
    if (!Number.isFinite(used) || used < 1) throw new Error("Code limiter returned nothing");
    if (used > max) {
      await giveBack(sql, limits.slice(0, index + 1), now);
      return null;
    }
    if (index === 0) left = max - used;
  }
  return left;
}

/** Old codes, counters and long-unused accounts. The periods match the privacy notice. */
export async function purgeExportData(sql: SqlClient): Promise<void> {
  await sql("DELETE FROM export_sign_in_codes WHERE created_at < NOW() - INTERVAL '1 day'");
  await sql("DELETE FROM export_code_rate WHERE window_start < NOW() - INTERVAL '1 day'");
  await sql("DELETE FROM export_log WHERE created_at < NOW() - INTERVAL '24 months'");
  // A saved checklist or an own rating counts as use, so a member who only keeps those is not dropped.
  await sql(`DELETE FROM export_members AS member
    WHERE COALESCE(member.last_export_at, member.verified_at) < NOW() - INTERVAL '24 months'
      AND NOT EXISTS (SELECT 1 FROM member_checklists AS list WHERE list.member_id = member.id AND list.saved_at >= NOW() - INTERVAL '24 months')
      AND NOT EXISTS (SELECT 1 FROM member_country_ratings AS own WHERE own.member_id = member.id AND own.created_at >= NOW() - INTERVAL '24 months')`);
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
    Source: emailSender(),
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

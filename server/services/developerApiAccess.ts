import { createHash, createHmac } from "node:crypto";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { getSqlClient, type SqlClient } from "../db.js";
import { COMMERCIAL_LICENCE_URL } from "../../src/data/termsOfUse.js";
import { readSiteTokenCookie, verifySiteToken } from "./siteToken.js";
import { siteRateAllowed } from "./siteRateLimit.js";
import { developerOperatorEmail } from "./emailTemplates/internal.js";
import {
  notifyDeveloperApiOperator,
  utcDayKey,
  utcHourKey,
  type DeveloperApiNotification,
} from "./developerApiNotifications.js";

/** ra_live_ + 32 random bytes as base64url (43 chars). */
export const API_KEY_FORMAT = /^ra_live_[A-Za-z0-9_-]{43}$/;

export const DEFAULT_API_MINUTE_LIMIT = 60;
export const DEFAULT_API_DAILY_LIMIT = 10_000;

/**
 * Public website calls and the registered integration API intentionally use
 * different route families. Only thin handlers under /api/site may opt into
 * the database-free website lane. The documented integration routes never
 * trust request headers as authentication: every external request needs a key.
 */
export interface DeveloperApiAccess {
  mode: "public-site" | "registered";
  apiKeyId?: number;
  clientId?: number;
  minuteRemaining?: number;
  dailyRemaining?: number;
}

interface AccessOptions {
  sql?: SqlClient;
  now?: Date;
}

async function alertOperator(sql: SqlClient, notification: DeveloperApiNotification) {
  try {
    await notifyDeveloperApiOperator(sql, notification);
  } catch (error) {
    console.warn("Developer API alert could not be recorded", notification.kind, error instanceof Error ? error.message : error);
  }
}

function operatorMessage(title: string, lines: string[]) {
  const built = developerOperatorEmail({ subject: title, title, lines });
  return { text: built.text, html: built.html };
}

const WEBSITE_ROUTE = Symbol.for("regactions.developer-api.website-route");
type WebsiteRequest = VercelRequest & { [WEBSITE_ROUTE]?: true };

/** Mark a request inside a dedicated /api/site wrapper before delegating. */
export function allowWebsiteDataRequest(req: VercelRequest): void {
  (req as WebsiteRequest)[WEBSITE_ROUTE] = true;
}

function isWebsiteDataRequest(req: VercelRequest): boolean {
  return (req as WebsiteRequest)[WEBSITE_ROUTE] === true;
}

function firstHeader(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

export function hashDeveloperApiKey(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function readDeveloperApiKey(req: VercelRequest): string | null {
  const headers = req.headers ?? {};
  const preferred = firstHeader(headers["x-regactions-key"]).trim();
  if (preferred) return preferred;
  const direct = firstHeader(headers["x-api-key"]).trim();
  if (direct) return direct;
  const authorization = firstHeader(headers.authorization).trim();
  const bearer = authorization.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
  return bearer || null;
}

export function developerApiNetworkFingerprint(req: VercelRequest): string | null {
  const forwarded = firstHeader((req.headers ?? {})["x-forwarded-for"]).split(",")[0]?.trim();
  const address = forwarded || req.socket?.remoteAddress || "";
  const salt = process.env.API_USAGE_HASH_SALT?.trim();
  return address && salt ? createHmac("sha256", salt).update(address).digest("hex") : null;
}

async function logUsage(
  sql: SqlClient,
  req: VercelRequest,
  route: string,
  outcome: "allowed" | "rate_limited" | "invalid_key" | "expired_key" | "suspended_client",
  identifiers: { apiKeyId?: number; clientId?: number; keyPrefix?: string } = {},
) {
  await sql(
    `INSERT INTO developer_api_usage_events
      (api_key_id, client_id, key_prefix, request_path, request_method, outcome, network_fingerprint, user_agent)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      identifiers.apiKeyId ?? null,
      identifiers.clientId ?? null,
      identifiers.keyPrefix ?? null,
      route,
      req.method ?? "GET",
      outcome,
      developerApiNetworkFingerprint(req),
      firstHeader((req.headers ?? {})["user-agent"]).slice(0, 500) || null,
    ],
  );
}

function registrationRequired(res: VercelResponse, code: string, message: string, status = 401) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("WWW-Authenticate", 'ApiKey realm="RegActions Developer API"');
  return res.status(status).json({
    error: code,
    message,
    registrationUrl: "https://regactions.com/developers#access",
  });
}

export async function authoriseDeveloperApiRequest(
  req: VercelRequest,
  res: VercelResponse,
  route: string,
  options: AccessOptions = {},
): Promise<DeveloperApiAccess | null> {
  const now = options.now ?? new Date();
  // Resolved only once a database is actually needed: neither an unregistered
  // request nor a website request opens a connection.
  const resolveSql = () => options.sql ?? getSqlClient();
  const apiKey = readDeveloperApiKey(req);
  if (!apiKey && isWebsiteDataRequest(req)) {
    // Website lane: a short-lived signed token (set by GET /api/site/token),
    // never a header the caller can forge. Fails closed without the server secret.
    if (!verifySiteToken(readSiteTokenCookie(req), now)) {
      res.setHeader("Cache-Control", "no-store");
      res.status(401).json({ error: "site_token_required", message: "Load this data from a RegActions page, or register for API access." });
      return null;
    }
    if (!(await siteRateAllowed(req, res, now, options.sql))) return null;
    return { mode: "public-site" };
  }
  if (!apiKey) {
    registrationRequired(res, "registration_required", "A registered RegActions API key is required.");
    return null;
  }
  // Reject anything that is not the exact shape we issue before any hashing,
  // lookup, counting or logging: no fragments of other services' tokens are stored.
  if (!API_KEY_FORMAT.test(apiKey)) {
    registrationRequired(res, "invalid_api_key", "The supplied RegActions API key is not valid.");
    return null;
  }

  const sql = resolveSql();
  const keyHash = hashDeveloperApiKey(apiKey);
  const keyPrefix = apiKey.slice(0, 16);
  const rows = await sql(
    `SELECT k.id AS api_key_id, k.client_id, k.status AS key_status,
            k.minute_limit, k.daily_limit, k.expires_at, k.last_used_at, k.label, k.licence_type,
            c.status AS client_status, c.organisation_name
       FROM developer_api_keys k
       JOIN developer_api_clients c ON c.id = k.client_id
      WHERE k.key_hash = $1
      LIMIT 1`,
    [keyHash],
  );
  const row = rows[0];
  if (!row) {
    await logUsage(sql, req, route, "invalid_key", { keyPrefix });
    const fingerprint = developerApiNetworkFingerprint(req);
    if (fingerprint) {
      const attempts = await sql(
        `SELECT COUNT(*)::int AS count FROM developer_api_usage_events
         WHERE outcome = 'invalid_key' AND network_fingerprint = $1
           AND occurred_at >= $2::timestamptz - INTERVAL '15 minutes'`,
        [fingerprint, now.toISOString()],
      );
      const attemptCount = Number(attempts[0]?.count ?? 0);
      if (attemptCount >= 10) {
        const message = operatorMessage("RegActions API: invalid-key spike", [
          `${attemptCount} invalid-key attempts were recorded from one network during the last 15 minutes.`,
          `Latest route: ${route}`,
          `Observed: ${now.toISOString()}`,
          "No raw API key or network address has been retained.",
        ]);
        await alertOperator(sql, {
          kind: "invalid_key_spike", dedupeKey: `${fingerprint}:${utcHourKey(now)}`,
          subject: "RegActions API: invalid-key spike", ...message,
          detail: { attemptCount, route, observedAt: now.toISOString() },
        });
      }
    }
    registrationRequired(res, "invalid_api_key", "The supplied RegActions API key is not valid.");
    return null;
  }

  const apiKeyId = Number(row.api_key_id);
  const clientId = Number(row.client_id);
  const identifiers = { apiKeyId, clientId, keyPrefix };
  if (row.client_status !== "active") {
    await logUsage(sql, req, route, "suspended_client", identifiers);
    const message = operatorMessage("RegActions API: suspended client attempted access", [
      `Organisation: ${String(row.organisation_name)}`,
      `Key: ${String(row.label)} (${keyPrefix})`,
      `Route: ${route}`,
      `Observed: ${now.toISOString()}`,
    ]);
    await alertOperator(sql, {
      kind: "suspended_client", dedupeKey: `${apiKeyId}:${utcDayKey(now)}`,
      subject: "RegActions API: suspended client attempted access", ...message,
      apiKeyId, clientId, detail: { route, observedAt: now.toISOString() },
    });
    registrationRequired(res, "client_suspended", "This RegActions API registration is not active.", 403);
    return null;
  }
  const expiresAt = row.expires_at ? new Date(String(row.expires_at)) : null;
  if (row.key_status !== "active" || (expiresAt && expiresAt <= now)) {
    await logUsage(sql, req, route, "expired_key", identifiers);
    const message = operatorMessage("RegActions API: inactive key attempted access", [
      `Organisation: ${String(row.organisation_name)}`,
      `Key: ${String(row.label)} (${keyPrefix})`,
      `Key status: ${String(row.key_status)}`,
      `Route: ${route}`,
      `Observed: ${now.toISOString()}`,
    ]);
    await alertOperator(sql, {
      kind: "expired_key", dedupeKey: `${apiKeyId}:${utcDayKey(now)}`,
      subject: "RegActions API: inactive key attempted access", ...message,
      apiKeyId, clientId, detail: { route, keyStatus: row.key_status, observedAt: now.toISOString() },
    });
    registrationRequired(res, "api_key_expired", "This RegActions API key has expired or been revoked.", 403);
    return null;
  }

  const minuteLimit = Number(row.minute_limit) || DEFAULT_API_MINUTE_LIMIT;
  const dailyLimit = Number(row.daily_limit) || DEFAULT_API_DAILY_LIMIT;
  const bucketRows = await sql(
    `WITH increments AS (
       INSERT INTO developer_api_rate_buckets (api_key_id, window_kind, window_start, request_count)
       VALUES
         ($1, 'minute', date_trunc('minute', $2::timestamptz), 1),
         ($1, 'day', date_trunc('day', $2::timestamptz), 1)
       ON CONFLICT (api_key_id, window_kind, window_start)
       DO UPDATE SET request_count = developer_api_rate_buckets.request_count + 1
       RETURNING window_kind, request_count
     )
     SELECT
       MAX(CASE WHEN window_kind = 'minute' THEN request_count END) AS minute_count,
       MAX(CASE WHEN window_kind = 'day' THEN request_count END) AS day_count
     FROM increments`,
    [apiKeyId, now.toISOString()],
  );
  const minuteCount = Number(bucketRows[0]?.minute_count ?? 1);
  const dayCount = Number(bucketRows[0]?.day_count ?? 1);
  const minuteRemaining = Math.max(0, minuteLimit - minuteCount);
  const dailyRemaining = Math.max(0, dailyLimit - dayCount);
  const resetSeconds = Math.max(1, 60 - now.getUTCSeconds());
  res.setHeader("RateLimit-Limit", String(minuteLimit));
  res.setHeader("RateLimit-Remaining", String(minuteRemaining));
  res.setHeader("RateLimit-Reset", String(resetSeconds));
  res.setHeader("X-RateLimit-Daily-Limit", String(dailyLimit));
  res.setHeader("X-RateLimit-Daily-Remaining", String(dailyRemaining));

  if (minuteCount > minuteLimit || dayCount > dailyLimit) {
    await logUsage(sql, req, route, "rate_limited", identifiers);
    const message = operatorMessage("RegActions API: rate limit reached", [
      `Organisation: ${String(row.organisation_name)}`,
      `Key: ${String(row.label)} (${keyPrefix})`,
      `Minute usage: ${minuteCount}/${minuteLimit}`,
      `Daily usage: ${dayCount}/${dailyLimit}`,
      `Route: ${route}`,
      `Observed: ${now.toISOString()}`,
    ]);
    await alertOperator(sql, {
      kind: "rate_limited", dedupeKey: `${apiKeyId}:${utcHourKey(now)}`,
      subject: "RegActions API: rate limit reached", ...message,
      apiKeyId, clientId, detail: { route, minuteCount, minuteLimit, dayCount, dailyLimit, observedAt: now.toISOString() },
    });
    res.setHeader("Retry-After", String(retryAfterSeconds(now, minuteCount > minuteLimit, dayCount > dailyLimit)));
    res.setHeader("Cache-Control", "no-store");
    res.status(429).json({
      error: "rate_limit_exceeded",
      message: "The registered API key has exceeded its current request allowance.",
    });
    return null;
  }

  await sql("UPDATE developer_api_keys SET last_used_at = $2 WHERE id = $1", [apiKeyId, now.toISOString()]);
  await logUsage(sql, req, route, "allowed", identifiers);
  if (!row.last_used_at) {
    const message = operatorMessage("RegActions API: key used for the first time", [
      `Organisation: ${String(row.organisation_name)}`,
      `Key: ${String(row.label)} (${keyPrefix})`,
      `First route: ${route}`,
      `First use: ${now.toISOString()}`,
    ]);
    await alertOperator(sql, {
      kind: "first_use", dedupeKey: String(apiKeyId),
      subject: "RegActions API: key used for the first time", ...message,
      apiKeyId, clientId, detail: { route, firstUsedAt: now.toISOString() },
    });
  }
  applyDeveloperApiProvenance(res, route, now, row.licence_type === "commercial" ? "commercial" : "non_commercial");
  return { mode: "registered", apiKeyId, clientId, minuteRemaining, dailyRemaining };
}

export const DEVELOPER_API_ATTRIBUTION = "Data: RegActions - regactions.com";
export type DeveloperApiLicence = "non_commercial" | "commercial";
export const DEVELOPER_API_LICENCES: Record<DeveloperApiLicence, { name: string; url: string }> = {
  non_commercial: { name: "CC BY-NC 4.0", url: "https://creativecommons.org/licenses/by-nc/4.0/" },
  commercial: { name: "Commercial licence", url: COMMERCIAL_LICENCE_URL },
};

/**
 * Every authenticated response carries source provenance and attribution:
 * headers for any body type, and an `attribution` block merged into JSON
 * object bodies (without overwriting a field the handler already set).
 */
export function applyDeveloperApiProvenance(res: VercelResponse, route: string, now: Date = new Date(), licenceType: DeveloperApiLicence = "non_commercial") {
  const licence = DEVELOPER_API_LICENCES[licenceType];
  res.setHeader("X-RegActions-Attribution", DEVELOPER_API_ATTRIBUTION);
  res.setHeader("Link", `<${licence.url}>; rel="license"`);
  const original = res.json.bind(res);
  res.json = ((body: unknown) => {
    if (body && typeof body === "object" && !Array.isArray(body) && !("attribution" in (body as object))) {
      return original({
        ...(body as Record<string, unknown>),
        attribution: {
          text: DEVELOPER_API_ATTRIBUTION,
          url: "https://regactions.com",
          licence: licence.name,
          licenceUrl: licence.url,
          route,
          generatedAt: now.toISOString(),
          provenance: "Records and scores cite their official sources in-line (sources[], source_url, evidence). Retain them with any assessment.",
        },
      });
    }
    return original(body);
  }) as typeof res.json;
}

/** Seconds to wait: minute window end, next UTC midnight for the daily limit, the larger if both. */
export function retryAfterSeconds(now: Date, minuteExceeded: boolean, dayExceeded: boolean): number {
  const waits: number[] = [];
  if (minuteExceeded) waits.push(Math.max(1, 60 - now.getUTCSeconds()));
  if (dayExceeded) {
    const midnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
    waits.push(Math.max(1, Math.ceil((midnight - now.getTime()) / 1000)));
  }
  return waits.length ? Math.max(...waits) : 60;
}

export function setDeveloperApiCache(res: VercelResponse, _access: DeveloperApiAccess) {
  // Never place a first-party response in a shared cache: a cached website
  // response must not become an unauthenticated external API response.
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Vary", "X-API-Key, Authorization, Sec-Fetch-Site");
}

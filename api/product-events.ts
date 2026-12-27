import { createHmac } from "node:crypto";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { parseProductFunnelEvent } from "../src/utils/productAnalyticsContract.js";
import { isOwnAutomation } from "../server/services/ownAutomation.js";
import { recordProductFunnelEvent } from "../server/services/productFunnel.js";

export function isTrustedProductEventRequest(headers: VercelRequest["headers"]) {
  if (headers["sec-fetch-site"] === "cross-site") return false;
  const origin = typeof headers.origin === "string" ? headers.origin : "";
  if (!origin) return true;
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL?.trim() || "https://regactions.com";
  try {
    return new URL(origin).origin === new URL(baseUrl).origin;
  } catch {
    return false;
  }
}

const header = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value)?.trim() ?? "";

/** Search crawlers and scripted browsers are not visitors. */
export function isRobot(headers: VercelRequest["headers"]) {
  return /bot\b|crawl|spider|headless|lighthouse/i.test(header(headers["user-agent"]));
}

/**
 * Country, and a code that lets us count a person once a day. The code changes
 * every day, is not stored on their device and cannot be turned back into an address.
 */
export function describeVisit(headers: VercelRequest["headers"], now = new Date()) {
  const country = header(headers["x-vercel-ip-country"]).toUpperCase();
  const address = header(headers["x-forwarded-for"]).split(",")[0].trim();
  const salt = process.env.API_USAGE_HASH_SALT?.trim();
  return {
    country: /^[A-Z]{2}$/.test(country) ? country : null,
    visitorDay: address && salt
      ? createHmac("sha256", salt).update(`${now.toISOString().slice(0, 10)}|${address}|${header(headers["user-agent"])}`).digest("hex").slice(0, 16)
      : null,
  };
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  if (!isTrustedProductEventRequest(req.headers)) return res.status(403).json({ error: "Cross-site events are not accepted" });
  const contentLength = Number(req.headers["content-length"] || 0);
  if (contentLength > 4_096) return res.status(413).json({ error: "Event payload is too large" });
  const event = parseProductFunnelEvent(req.body);
  if (!event) return res.status(400).json({ error: "Invalid product event" });
  if (isOwnAutomation(req.headers) || isRobot(req.headers)) return res.status(200).json({ recorded: false });
  try {
    const result = await recordProductFunnelEvent(event, undefined, describeVisit(req.headers));
    return res.status(result.recorded ? 201 : 200).json(result);
  } catch (error) {
    console.error("Product event recording failed", error instanceof Error ? error.message : error);
    return res.status(503).json({ error: "Product event recording is unavailable" });
  }
}

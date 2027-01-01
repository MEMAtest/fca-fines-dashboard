import { createHmac } from "node:crypto";
import type { NetworkOwner } from "./networkKinds.js";

/** What we keep about a visit. Never the network address, and nothing is put on the visitor's device. */
type Headers = Record<string, string | string[] | undefined>;
const header = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value)?.trim() ?? "";

/** The visitor's browser asks sites not to follow them, so we count the page and nothing about the visit. */
export const asksNotToBeFollowed = (headers: Headers = {}) => header(headers["sec-gpc"]) === "1" || header(headers.dnt) === "1";

/**
 * Country, and a code that lets us count a person once a day. The code changes
 * every day, is not stored on their device and cannot be turned back into an address.
 */
export function describeVisit(headers: Headers = {}, now = new Date()): { country: string | null; visitorDay: string | null } {
  if (asksNotToBeFollowed(headers)) return { country: null, visitorDay: null };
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

export type Device = "computer" | "phone" | "tablet";
export interface PageVisit {
  country: string | null; visitorDay: string | null; city: string | null;
  source: string | null; campaign: string | null; device: Device | null; team?: boolean;
  /** Whose network it was, when that is a firm or a data centre. See visitNetwork.ts. */
  network?: NetworkOwner | null;
}

function cityOf(value: string): string | null {
  try {
    const city = decodeURIComponent(value).trim();
    return /^[\p{L}\p{M}][\p{L}\p{M}' .()-]{0,59}$/u.test(city) ? city : null;
  } catch {
    return null;
  }
}

function deviceOf(browser: string): Device | null {
  if (!browser) return null;
  if (/ipad|tablet|kindle|silk/i.test(browser) || (/android/i.test(browser) && !/mobile/i.test(browser))) return "tablet";
  return /mobi|iphone|android/i.test(browser) ? "phone" : "computer";
}

/** Only the name of the site that linked here, never the page. Our own pages and bare network addresses are left out. */
function sourceOf(value: unknown): string | null {
  const host = typeof value === "string" ? value.trim().toLowerCase().replace(/^www\./, "") : "";
  if (host.length > 100 || !/^[a-z0-9_-]+(\.[a-z0-9_-]+)*\.[a-z][a-z0-9_-]+$/.test(host)) return null;
  return host === "regactions.com" || host.endsWith(".regactions.com") ? null : host;
}

const campaignOf = (value: unknown) => {
  const name = typeof value === "string" ? value.trim().toLowerCase() : "";
  // Our links carry short words. Anything mostly digits could be somebody's number.
  return /^[a-z0-9_.-]{1,40}$/.test(name) && !/\d{5}/.test(name) ? name : null;
};

/** Everything kept with a page view. `from` and `campaign` are sent only with the first page of a visit. */
export function describePageVisit(headers: Headers = {}, query: { from?: unknown; campaign?: unknown } = {}, now = new Date()): PageVisit {
  const visit = describeVisit(headers, now);
  if (asksNotToBeFollowed(headers)) return { ...visit, city: null, source: null, campaign: null, device: null };
  return {
    ...visit,
    city: cityOf(header(headers["x-vercel-ip-city"])),
    source: sourceOf(query.from),
    campaign: campaignOf(query.campaign),
    device: deviceOf(header(headers["user-agent"])),
  };
}

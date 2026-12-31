const BOARD_PACK_SHARE_PATH = /^\/board-pack\/shared\/[^/]+\/?$/i;

export const REDACTED_BOARD_PACK_SHARE_PATH = "/board-pack/shared/:token";

export function isSensitiveAnalyticsPath(path: string): boolean {
  return BOARD_PACK_SHARE_PATH.test(path.split("?")[0]?.split("#")[0] ?? path);
}

export function canonicalizeAnalyticsPath(path: string): string {
  const pathname = path.split("?")[0]?.split("#")[0] ?? "/";
  return isSensitiveAnalyticsPath(pathname)
    ? REDACTED_BOARD_PACK_SHARE_PATH
    : pathname || "/";
}

/** The address given to visitor statistics: the page and where the visit came from, never what was typed or listed. */
export function analyticsUrl(address: string): string {
  const url = new URL(address);
  for (const key of [...url.searchParams.keys()]) if (!key.startsWith("utm_")) url.searchParams.delete(key);
  url.hash = "";
  return url.toString();
}

/** The visitor has asked not to be followed, with "Do Not Track" or "Global Privacy Control". */
export const asksNotToBeFollowed = (browser: { doNotTrack?: string | null; globalPrivacyControl?: boolean }) =>
  browser.doNotTrack === "1" || browser.globalPrivacyControl === true;

/** How a visit arrived: the name of the site that linked here, never its page, and the label on a link of ours. */
export function arrivalQuery(referrer: string, here: { hostname: string; search: string }): string {
  const parts = new URLSearchParams();
  try {
    const host = new URL(referrer).hostname;
    if (host && host !== here.hostname) parts.set("from", host.slice(0, 100));
  } catch {
    // No referrer: typed in, bookmarked, or the other site keeps it private.
  }
  const campaign = new URLSearchParams(here.search).get("utm_source");
  if (campaign) parts.set("campaign", campaign.slice(0, 40));
  const query = parts.toString();
  return query ? `&${query}` : "";
}

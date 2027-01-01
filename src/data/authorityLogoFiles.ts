/**
 * Verified official logos for national financial authorities that are shown on
 * country profiles (`Evidence -> Regulators`) even when RegActions does not yet
 * track a live enforcement feed for them.
 *
 * Keyed by exact canonical hostname (lowercased, leading "www." stripped) so
 * one authority's emblem can never attach to a different body with a similar
 * name. Every file here has been visually inspected before inclusion.
 */
export interface OfficialAuthorityLogo {
  assetPath: string;
  sourceUrl: string;
  sourceType: "official-site" | "community-mirror";
  backgroundMode: "transparent" | "light-box-required";
  lastReviewedAt: string;
}

export const AUTHORITY_LOGO_FILES: Record<string, OfficialAuthorityLogo> = {
  "cbs.sc": {
    assetPath: "/authority-logos/cbs-sc-mark.png",
    sourceUrl: "https://en.wikipedia.org/wiki/Special:FilePath/Central_Bank_of_Seychelles_logo.png",
    sourceType: "community-mirror",
    backgroundMode: "light-box-required",
    lastReviewedAt: "2027-01-01",
  },
  "fsaseychelles.sc": {
    assetPath: "/authority-logos/fsa-sc-mark.png",
    sourceUrl: "https://fsaseychelles.sc/images/favicon_fsanewlogo1.png",
    sourceType: "official-site",
    backgroundMode: "light-box-required",
    lastReviewedAt: "2027-01-01",
  },
  "seychellesfiu.sc": {
    assetPath: "/authority-logos/fiu-sc-mark.png",
    sourceUrl: "https://seychellesfiu.sc/wp-content/uploads/2024/09/Full-Color-e1726809879860-300x97.png",
    sourceType: "official-site",
    backgroundMode: "light-box-required",
    lastReviewedAt: "2027-01-01",
  },
};

export function normalizeAuthorityHost(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return null;
  }
}

export function getOfficialAuthorityLogo(website: string | null | undefined): OfficialAuthorityLogo | null {
  const host = normalizeAuthorityHost(website);
  if (!host) return null;
  return AUTHORITY_LOGO_FILES[host] ?? null;
}

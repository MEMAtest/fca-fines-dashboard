/**
 * France's own list of places that do not cooperate on tax (article 238-0 A of
 * the tax code). Shown to readers, never scored.
 *
 * Read from article 1 of the order of 12 February 2010 in the official LEGI open
 * data (LEGIARTI000053964780, in force since 27 April 2026).
 * `scripts/country-risk/check-official-lists.ts` looks for a newer amending order every week.
 */
export const FRENCH_TAX_LIST = {
  sourceUrl: "https://www.legifrance.gouv.fr/loda/id/JORFTEXT000021838443",
  publishedAt: "2026-04-26",
  /** The order that last changed the list, as the French tax authority cites it. */
  lastAmendedBy: "2026-04-15",
  checkedAt: "2026-12-28",
  listed: ["AG", "AI", "TC", "VU", "GU", "VI", "PW", "PA", "RU", "AS", "VN"] as readonly string[],
  /** Listed only because the EU lists them for its fair tax or anti-avoidance tests, so fewer of the French measures apply. */
  fewerMeasures: ["GU", "VI", "PW", "PA", "RU", "AS", "VN"] as readonly string[],
} as const;

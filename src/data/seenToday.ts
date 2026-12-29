import { buildCountryIndex } from "./countryView.js";
import { officialListNames } from "./officialLists.js";
import type { Seen } from "./ownRatings.js";

/** What RegActions says about a country now, in the form kept beside a firm's own decision. */
export function seenToday(iso2: string): Seen {
  const entry = buildCountryIndex().find((item) => item.country.iso2 === iso2);
  return { score: entry?.score ?? null, level: entry?.band ?? null, lists: officialListNames(iso2) };
}

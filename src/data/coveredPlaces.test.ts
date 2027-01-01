import { describe, expect, it } from "vitest";
import { COUNTRIES, countrySlug, getCountryByIso2 } from "./countries.js";
import { iso2ForAtlasName } from "./atlasResolve.js";
import { COVERED_PLACES, coveredLabel, coveredPageCopy, coveredPages, findCoveredPlace, getCoveredPage, matchCoveredPlaces } from "./coveredPlaces.js";

/** Every officially assigned ISO 3166-1 alpha-2 code: 249. */
const ISO_3166 = (
  "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ " +
  "CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR " +
  "GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP " +
  "KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ " +
  "NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW " +
  "SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ " +
  "UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW"
).split(" ");

/** Rated from method 4.3.0. Delete once the four are in countries.ts. */
const COMING_IN_4_3 = ["FM", "KI", "TV", "PR"];

describe("places covered under another rating", () => {
  it("collides with no rated jurisdiction, by slug or code, and with itself", () => {
    const slugs = new Set(COUNTRIES.map(countrySlug));
    const codes = new Set(COUNTRIES.map((country) => country.iso2));
    for (const place of COVERED_PLACES) {
      expect(slugs.has(place.slug), place.slug).toBe(false);
      if (place.iso2) expect(codes.has(place.iso2), place.iso2).toBe(false);
    }
    expect(new Set(COVERED_PLACES.map((place) => place.slug)).size).toBe(COVERED_PLACES.length);
    const own = COVERED_PLACES.flatMap((place) => place.iso2 ?? []);
    expect(new Set(own).size).toBe(own.length);
  });

  it("covers under, and relates to, rated jurisdictions only", () => {
    for (const place of COVERED_PLACES) {
      if (place.kind === "no-population") expect(place.related).toBeNull();
      else expect(getCountryByIso2(place.related!), place.slug).toBeDefined();
    }
  });

  it("answers for every ISO 3166-1 code", () => {
    expect(ISO_3166).toHaveLength(249);
    expect(new Set(ISO_3166).size).toBe(249);
    const here = new Set(COVERED_PLACES.map((place) => place.iso2));
    const missing = ISO_3166.filter((code) => !getCountryByIso2(code) && !here.has(code) && !COMING_IN_4_3.includes(code));
    expect(missing).toEqual([]);
  });

  it("draws the map's unrated shapes", () => {
    for (const place of COVERED_PLACES) if (place.mapName) expect(getCountryByIso2(iso2ForAtlasName(place.mapName) ?? "")).toBeUndefined();
  });

  it("finds places by their other names", () => {
    expect(findCoveredPlace("Malvinas")?.slug).toBe("falkland-islands");
    expect(findCoveredPlace("reunion")?.slug).toBe("reunion");
    expect(findCoveredPlace("TRNC")?.slug).toBe("northern-cyprus");
    expect(findCoveredPlace("Donbas")?.slug).toBe("crimea");
    expect(matchCoveredPlaces("green")[0].place.slug).toBe("greenland");
    expect(coveredLabel(findCoveredPlace("Greenland")!)).toBe("Covered under Denmark");
    expect(coveredLabel(findCoveredPlace("Falklands")!)).toBe("Covered under the United Kingdom");
    expect(coveredLabel(findCoveredPlace("Crimea")!)).toBe("Not rated");
  });

  it("gives no page where nobody lives", () => {
    expect(getCoveredPage("antarctica")).toBeUndefined();
    expect(coveredPages()).toHaveLength(31);
  });

  it("writes plain, true page copy", () => {
    const greenland = coveredPageCopy(getCoveredPage("greenland")!);
    expect(greenland.title).toBe("Greenland: covered under Denmark's rating | RegActions");
    expect(greenland.paragraphs[0]).toContain("It is a self-governing territory in the Kingdom of Denmark, and it has no anti-money-laundering assessment of its own.");
    expect(coveredPageCopy(getCoveredPage("faroe-islands")!).paragraphs[0]).toContain("We do not rate the Faroe Islands separately. They are");
    const crimea = coveredPageCopy(getCoveredPage("crimea")!);
    expect(crimea.paragraphs[1]).toContain("Ukraine's rating does not describe them.");
    for (const place of coveredPages()) expect(JSON.stringify(coveredPageCopy(place)), place.slug).not.toMatch(/[—–]|undefined/);
  });
});

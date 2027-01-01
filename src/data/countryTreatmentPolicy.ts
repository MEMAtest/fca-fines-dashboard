import type { RiskBand } from "./countryRiskScore.js";

/** Version the control decision independently of the scoring formula. */
export const COUNTRY_TREATMENT_POLICY_VERSION = "1.1.0" as const;

/**
 * Minimum for checks only, never an input to the rating, rankings or history.
 * V4.1.0, published run 59, 30 Dec 2026. Frozen from the "Current band" in
 * V42-REVIEW/JAN01/FINAL65/Decisions-214.csv (SHA-256
 * 424d53f17b33db996d7cb037a56b887a66afedbe0e29d197fc21cb26556c02a3).
 * Keep the actual decisions (including provisional AS and GU), not today's
 * interpretation of old scores. Do not roll this forward with each snapshot:
 * review the country's evidence, both scopes, checklist and customer-review
 * impact before relaxing a minimum. Record any change under a new policy
 * version. A method change, a new score or an instrument date alone cannot
 * remove a check.
 */
const minima = {
  low: "BM ES FR GB JE LU LV NL SG",
  moderate: "FM KI PR TV AD AE AG AI AL AM AS AT AU AW BE BH BN BR BS BZ CA CH CK CL CR CY CZ DE DK DM DO EE EG FI GG GR GT GU GY HK HN HR HU ID IE IL IN IS IT JP KR KY KZ LI LT MD ME MH MK MO MT MU MY NO NR NZ OM PA PE PL PT PY QA RO RS SA SE SI SK SM TR TW UA US UY UZ VA VC VI XK",
  high: "AO AR AZ BA BB BD BF BG BJ BO BT BW CI CM CN CO CU CV CW DJ DZ EC ET FJ GD GE GH GI GM GN IM IQ JM JO KE KG KH KM KN KW LB LC LK LS MA MC MG ML MN MR MS MV MW MX MZ NA NE NG NI NP NU PG PH PK PS PW RW SB SC SL SN SR ST SV SZ TC TH TJ TL TM TN TT TZ UG VG VN VU WS ZA ZM ZW",
  "very-high": "AF BI BY CD CF CG ER GA GQ GW HT IR KP LA LR LY MM RU SD SO SS SX SY TD TG TO VE YE",
} satisfies Record<RiskBand, string>;
/**
 * Releases from the frozen minimum, new in policy 1.1.0. Each of these 4.1.0
 * bands came from a calculation with no governance figures, which let the
 * assessment grades carry the whole score. Method 4.3.0 estimates governance
 * for them; their assessment grades have not changed. VG stays high.
 */
const NO_GOVERNANCE_FAULT = "The 4.1.0 minimum came from a calculation with no governance figures. Assessment grades are unchanged.";
export const COUNTRY_TREATMENT_RELEASES: ReadonlyArray<{
  code: string; from: RiskBand; to: RiskBand; reviewed: string; reason: string;
}> = [
  { code: "SX", from: "very-high", to: "high" },
  { code: "CW", from: "high", to: "moderate" },
  { code: "TC", from: "high", to: "moderate" },
  { code: "GI", from: "high", to: "moderate" },
  { code: "IM", from: "high", to: "moderate" },
  { code: "MS", from: "high", to: "moderate" },
].map((release) => ({ ...release, from: release.from as RiskBand, to: release.to as RiskBand, reviewed: "2027-01-02", reason: NO_GOVERNANCE_FAULT }));

const rank: Record<RiskBand, number> = { low: 0, moderate: 1, high: 2, "very-high": 3 };
const minimumByCountry = new Map<string, RiskBand>();
for (const band of Object.keys(minima) as RiskBand[]) {
  for (const code of minima[band].split(" ")) {
    if (minimumByCountry.has(code)) throw new Error(`Duplicate treatment policy for ${code}`);
    minimumByCountry.set(code, band);
  }
}
for (const { code, from, to } of COUNTRY_TREATMENT_RELEASES) {
  if (minimumByCountry.get(code) !== from) throw new Error(`Treatment release for ${code} does not match its minimum`);
  minimumByCountry.set(code, to);
}

export interface CountryTreatmentPolicy {
  /** Internal decision input only. Never show this as a second risk label. */
  controlBand: RiskBand | null;
  retained: boolean;
  note: string | null;
}

/** Missing evidence stays on the unscored review route; never infer standard checks. */
export function countryTreatmentPolicy(
  iso2: string | undefined,
  ratingBand: RiskBand | null,
): CountryTreatmentPolicy {
  const minimum = minimumByCountry.get(iso2?.trim().toUpperCase() ?? "");
  if (!minimum) throw new Error("A reviewed country treatment policy is required before recommending checks.");
  if (ratingBand === null || rank[ratingBand] >= rank[minimum]) {
    return { controlBand: ratingBand, retained: false, note: null };
  }
  return {
    controlBand: minimum,
    retained: true,
    note: "Keep the existing checks. A lower rating under the revised method is not evidence that controls have improved.",
  };
}

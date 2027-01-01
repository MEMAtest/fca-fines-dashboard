/**
 * Offline sensitivity check, not a production score or a six-pillar model.
 * Run: node_modules/.bin/tsx scripts/country-risk/diagnose-v4.ts 2026-12-30
 * Uses bundled data only; the date checks freshness and minimums, not historical vintages.
 */
import { getFatfAssessment } from "../../src/data/fatfAssessmentData.js";
import { incomeForAudit } from "./lib/incomeGroupsFY27.js";
import { fileURLToPath } from "node:url";
import { pageCountries } from "../../src/data/countryView.js";
import { currentBandFor as bandFor } from "../../src/data/countryRiskV3.js";
import { parseAsOfDate } from "../../src/data/countryRiskShadow.js";
import {
  computeCountryRiskV3, COUNTRY_RISK_V3_METHODOLOGY_VERSION, COUNTRY_RISK_V3_PILLAR_WEIGHTS,
  type CountryRiskV3Result,
} from "../../src/data/countryRiskV3.js";
import { SANCTIONS_APPROVED_SNAPSHOT } from "../../src/data/sanctionsApprovedData.js";
import { reviewRoute } from "../../src/data/countrySanctionsReview.js";

// Trial B, in percentage points. Only complete profiles use the four-pillar model.
const weights = { effectiveness: 40, safeguards: 35, governance: 15, stability: 10 } as const;
const shift = 5;

export function compareWeights(result: CountryRiskV3Result) {
  const { effectiveness, safeguards, governance, stability } = result.pillars;
  const e = effectiveness.score, t = safeguards.score, g = governance.score, p = stability.score;
  if (result.status !== "complete" || e === null || t === null || g === null || p === null ||
      result.score === null || result.underlyingScore === null) return null;

  // Use integer tenths for the one-decimal inputs to avoid unstable half-way rounding.
  const inputs = { effectiveness: e, safeguards: t, governance: g, stability: p };
  const keys = Object.keys(weights) as Array<keyof typeof weights>;
  const tenths = keys.map(key => Math.round(inputs[key] * 10));
  const weighted = keys.reduce((sum, key, index) => sum + weights[key] * tenths[index], 0);
  const rounded = (sum: number) => Math.round(sum / 100) / 10;
  const minimum = result.minimumScore?.value ?? null;
  const applyMinimum = (x: number) => Math.max(minimum ?? 0, x);
  const underlying = rounded(weighted);
  const score = applyMinimum(underlying);
  // Each pillar can donate five points. The extremes of all 12 directed
  // transfers are between the highest and lowest input before rounding.
  const spread = shift * (Math.max(...tenths) - Math.min(...tenths));
  const low = applyMinimum(rounded(weighted - spread));
  const high = applyMinimum(rounded(weighted + spread));
  return {
    inputs,
    minimum, minimumReason: result.minimumScore?.reason ?? null,
    baseline: { underlying: result.underlyingScore, score: result.score, floorApplied: !!result.minimumScore?.applied },
    experiment: { underlying, score, floorApplied: score > underlying },
    sensitivity: { low, high, crossesBand: bandFor(low) !== bandFor(high) },
  };
}

function summarize(rows: Array<{ comparison: ReturnType<typeof compareWeights>; review: ReturnType<typeof reviewRoute> }>) {
  const pairs = rows.flatMap(r => r.comparison ? [r.comparison] : []);
  const counts = (key: "baseline" | "experiment") => ({
    highOrAbove: pairs.filter(p => p[key].score >= 5).length,
    veryHigh: pairs.filter(p => p[key].score >= 7).length,
    raisedByMinimum: pairs.filter(p => p[key].floorApplied).length,
  });
  const routes: Record<string, number> = {};
  for (const { review: { route } } of rows) routes[route] = (routes[route] ?? 0) + 1;
  return {
    profiles: rows.length, compared: pairs.length, excluded: rows.length - pairs.length,
    baseline: counts("baseline"), experiment: counts("experiment"),
    changedBand: pairs.filter(p => bandFor(p.baseline.score) !== bandFor(p.experiment.score)).length,
    sensitiveBand: pairs.filter(p => p.sensitivity.crossesBand).length,
    routesAllProfiles: routes,
  };
}

// Group only after calculating the scores. A technical re-rating is not an
// effectiveness assessment and cannot reset the age of that assessment.
export function reviewAge(assessment: string | undefined, asOf: Date) {
  if (!assessment || !/^\d{4}-(0[1-9]|1[0-2])$/.test(assessment)) return "unknown";
  const months = (asOf.getUTCFullYear() - Number(assessment.slice(0, 4))) * 12 +
    asOf.getUTCMonth() + 1 - Number(assessment.slice(5));
  return months < 0 ? "unknown" : months >= 60 ? "fiveYearsOrOlder" : "underFiveYears";
}

export function diagnose(asOf: Date) {
  const rows = pageCountries().map(({ iso2, iso3, name, region }) => {
    const result = computeCountryRiskV3(iso2, { asOf });
    return {
      iso2, name, region, basis: result.resultKind, comparison: compareWeights(result),
      income: incomeForAudit(iso3),
      vintage: reviewAge(getFatfAssessment(iso2)?.assessmentDate, asOf),
      review: reviewRoute(result.overlays.sanctions, asOf, result.iso2),
    };
  });
  const regions = [...new Set(rows.map(r => r.region))];
  const byAge = (sample: typeof rows) => Object.fromEntries(
    ["underFiveYears", "fiveYearsOrOlder", "unknown"].map(age =>
      [age, summarize(sample.filter(row => row.vintage === age))]),
  );
  const groups = ["LIC", "LMC", "UMC", "HIC", "unclassified"];
  return {
    purpose: "Offline weight sensitivity only; not an approved rating or regulatory decision.",
    baselineVersion: COUNTRY_RISK_V3_METHODOLOGY_VERSION,
    baselineWeights: Object.fromEntries(Object.entries(COUNTRY_RISK_V3_PILLAR_WEIGHTS).map(([key, value]) => [key, value * 100])),
    weights, shiftPercentagePoints: shift,
    freshnessDate: asOf.toISOString().slice(0, 10),
    sanctionsSnapshot: SANCTIONS_APPROVED_SNAPSHOT.version,
    externalValidation: SANCTIONS_APPROVED_SNAPSHOT.externalValidation,
    limitations: [
      "Only complete four-pillar profiles compared. Existing minimums retained; no missing dimensions imputed.",
      "Weights are percentages. Trial B shifts five points from governance to technical compliance. The range transfers five points between any two Trial B pillars.",
      "Changes in bands do not establish fairness or predictive accuracy. Sensitivity ranges are not confidence intervals.",
      "Bundled evidence only. The date tests freshness and minimum applicability, not historical data or live restrictions.",
      "Routes cover all profiles. Count distinct broad US, UK and EU programmes by authority, not by instrument. UN measures still require review.",
      "No route determines whether a person is listed or a transaction is permitted. Check parties, ownership, activity and applicable rules separately.",
    ],
    global: summarize(rows),
    assessmentAge: byAge(rows),
    incomeAudit: {
      source: "World Bank FY2027 economy classification, collected 2026-12-27",
      url: "https://api.worldbank.org/v2/country?format=json&per_page=400",
      note: "Descriptive only. Income is never scored. Age is measured in calendar months; no parent economy substitutions.",
      groups: Object.fromEntries(groups.map(group => {
        const sample = rows.filter(row => row.income === group);
        return [group, { ...summarize(sample), byAge: byAge(sample) }];
      })),
      unmapped: rows.filter(row => row.income === "unclassified").map(row => row.iso2),
    },
    verifyInstrumentDates: rows.filter(r => r.review.route === "verify-instrument-dates").map(r => r.iso2),
    verifyMeasures: rows.filter(r => r.review.route === "verify-measures").map(r => r.iso2),
    regions: Object.fromEntries(regions.map(region => [region, summarize(rows.filter(r => r.region === region))])),
    examples: rows.filter(r => ["BY", "NG", "RU", "SZ"].includes(r.iso2)),
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (process.argv.length > 3) throw new Error("Usage: diagnose-v4.ts [YYYY-MM-DD]");
  const asOf = parseAsOfDate(process.argv[2] ?? new Date().toISOString().slice(0, 10));
  console.log(JSON.stringify(diagnose(asOf), null, 2));
}

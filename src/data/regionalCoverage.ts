import {
  PIPELINE_REGULATOR_NAV_ITEMS,
  REGULATOR_NAV_ITEMS,
  type RegulatorCoverage,
} from "./regulatorCoverage.js";

export interface UpcomingCoverageItem {
  regulator: string;
  country: string;
}

/**
 * Regulators we plan to add. The first group is already set up in the coverage
 * list, so it is read from there: a hand-kept copy once left out CONSOB and
 * Banco de Portugal on the same page that named them as upcoming.
 */
export const UPCOMING_COVERAGE: readonly UpcomingCoverageItem[] = [
  ...PIPELINE_REGULATOR_NAV_ITEMS.map((item) => ({ regulator: item.fullName, country: item.country })),
  { regulator: "Financial Services Commission", country: "Mauritius" },
  { regulator: "Securities and Exchange Commission", country: "Philippines" },
  { regulator: "Securities and Exchange Commission", country: "Thailand" },
].sort((a, b) => a.country.localeCompare(b.country));

/** Regulators already covered where further records are planned. */
export const COVERAGE_EXTENSIONS: readonly UpcomingCoverageItem[] = [
  { regulator: "CNBV", country: "Mexico" },
  { regulator: "OJK", country: "Indonesia" },
];

export interface RegionalCoverageSummary {
  region: string;
  live: number;
  countries: number;
}

const REGION_NAMES: Partial<Record<RegulatorCoverage["region"], string>> = {
  APAC: "Asia-Pacific",
  MENA: "Middle East and North Africa",
  Offshore: "Offshore centres",
};

/** The UK sits with Europe, as it does in the filter on the Regulators page. */
const regionGroup = (region: RegulatorCoverage["region"]) => region === "UK" ? "Europe" : region;

/** Every region with at least one live regulator, largest first. */
export const REGIONAL_COVERAGE: readonly RegionalCoverageSummary[] = [
  ...new Set(REGULATOR_NAV_ITEMS.map((item) => regionGroup(item.region))),
]
  .map((region) => {
    const live = REGULATOR_NAV_ITEMS.filter((item) => regionGroup(item.region) === region && item.stage === "live");
    return {
      region: REGION_NAMES[region] ?? region,
      live: live.length,
      countries: new Set(live.map((item) => item.countryCode)).size,
    };
  })
  .filter((summary) => summary.live > 0)
  .sort((a, b) => b.live - a.live);

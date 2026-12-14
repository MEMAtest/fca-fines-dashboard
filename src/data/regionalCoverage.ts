import { REGULATOR_NAV_ITEMS, type RegulatorCoverage } from "./regulatorCoverage.js";

export interface RegionalCoverageSummary {
  region: RegulatorCoverage["region"];
  live: number;
  pipeline: number;
  internal: number;
  researched: number;
  tracked: number;
  gaps: string[];
  roadmap: string;
}

const REGIONAL_GAPS: Partial<Record<RegulatorCoverage["region"], string[]>> = {
  Europe: ["CONSOB", "Banco de Portugal", "ESMA (internal)"],
  "Latin America": ["Colombia", "Peru"],
};

const REGIONAL_ROADMAP: Partial<Record<RegulatorCoverage["region"], string>> = {
  Europe: "Prioritised later roadmap: CONSOB and Banco de Portugal ingestion, then ESMA internal promotion evidence.",
  "Latin America": "Mexico (CNBV), Brazil (CVM and BCB), Argentina (CNV) and Chile (CMF sanctions and UAF anti-money-laundering sanctions) are live. Colombia, Peru and other Latin American jurisdictions are not yet tracked and are not represented as covered.",
};

export function getRegionalCoverageSummary(region: RegulatorCoverage["region"]): RegionalCoverageSummary {
  const entries = REGULATOR_NAV_ITEMS.filter((item) => item.region === region);
  return {
    region,
    live: entries.filter((item) => item.stage === "live").length,
    pipeline: entries.filter((item) => item.stage === "pipeline").length,
    internal: entries.filter((item) => item.stage === "internal").length,
    researched: entries.length,
    tracked: entries.length,
    gaps: REGIONAL_GAPS[region] ?? [],
    roadmap: REGIONAL_ROADMAP[region] ?? "Additional regional regulators remain outside the current tracked set and are not represented as covered.",
  };
}

export const HONEST_REGIONAL_COVERAGE = (["Europe", "Latin America"] as const).map(getRegionalCoverageSummary);

export interface UpcomingCoverageItem {
  regulator: string;
  country: string;
}

/**
 * Public launch queue. Mexico and Indonesia are coverage extensions, not new
 * countries. Source access notes belong in docs/coverage, not the public list.
 */
export const UPCOMING_COVERAGE: readonly UpcomingCoverageItem[] = [
  {
    regulator: "FSC Mauritius",
    country: "Mauritius",
  },
  {
    regulator: "CMA Saudi Arabia",
    country: "Saudi Arabia",
  },
  {
    regulator: "SEC Philippines",
    country: "Philippines",
  },
  {
    regulator: "SEC Thailand",
    country: "Thailand",
  },
  {
    regulator: "CNBV — additional enforcement notices",
    country: "Mexico",
  },
  {
    regulator: "OJK — banking, insurance and fintech",
    country: "Indonesia",
  },
];

import type { CountryRiskSourceStatus } from "./countryRiskSources.js";

type CountryRiskReadinessResult = Pick<{
  status: "complete" | "provisional" | "insufficient-data";
  score: number | null;
  resultKind?: "complete" | "provisional" | "indicative-governance-proxy";
}, "status" | "score" | "resultKind">;

export interface CountryRiskReadiness {
  readyForDefault: boolean;
  reasons: string[];
  coverage: {
    total: number;
    complete: number;
    provisional: number;
    indicativeGovernanceProxy: number;
    insufficientData: number;
  };
}

function coverageOf(results: CountryRiskReadinessResult[]): CountryRiskReadiness["coverage"] {
  return {
    total: results.length,
    complete: results.filter((result) => result.status === "complete").length,
    provisional: results.filter((result) => result.status === "provisional").length,
    indicativeGovernanceProxy: results.filter((result) => result.resultKind === "indicative-governance-proxy").length,
    insufficientData: results.filter((result) => result.status === "insufficient-data").length,
  };
}

function sourceReasons(sources: CountryRiskSourceStatus[]): string[] {
  const unhealthy = sources.filter((source) => source.scored && source.state !== "current" && !source.partlyCurrent);
  return unhealthy.length ? [`Scored sources not current: ${unhealthy.map((source) => source.id).join(", ")}`] : [];
}

/**
 * Release readiness follows the published missing-data policy: provisional is
 * an intentional output, while insufficient-data and unhealthy scored sources
 * fail closed.
 */
export function assessCountryRiskReadiness(
  results: CountryRiskReadinessResult[],
  sources: CountryRiskSourceStatus[],
): CountryRiskReadiness {
  const coverage = coverageOf(results);
  const reasons = sourceReasons(sources);
  if (coverage.insufficientData) reasons.push(`${coverage.insufficientData} jurisdictions have fewer than two available pillars`);
  if (results.some((result) => result.score === 0)) reasons.push("A zero headline score requires investigation before release");
  return { readyForDefault: reasons.length === 0, reasons, coverage };
}

/** The first few places a reason is about, so a refused update says where to look. */
function named(results: Array<{ iso2: string }>): string {
  const shown = results.slice(0, 8).map((result) => result.iso2).join(", ");
  return results.length > 8 ? `${shown} and ${results.length - 8} more` : shown;
}

/**
 * The gate the weekly and monthly updates pass before they publish. Give it the results of the
 * method readers see. Until January 2027 it was given the retired 2.0.0 model, which cannot rate
 * a place added after it was retired: it holds no 2024 World Bank figures for Kiribati,
 * Micronesia, Tuvalu or Puerto Rico, so those four alone would have refused every update, as US
 * Virgin Islands once did. That model also stopped an update when sanctions coverage was
 * incomplete, but only for the few places it left with one pillar. Here it is a rule for all.
 * Each reason names the places it is about.
 */
export function assessCountryRiskRelease(
  results: Array<CountryRiskReadinessResult & { iso2: string; sanctionsCoverageComplete: boolean }>,
  sources: CountryRiskSourceStatus[],
): CountryRiskReadiness {
  const unrated = results.filter((result) => result.status === "insufficient-data" || result.score === null);
  const zero = results.filter((result) => result.score === 0);
  const uncovered = results.filter((result) => !result.sanctionsCoverageComplete);
  const reasons = sourceReasons(sources);
  if (unrated.length) reasons.push(`No rating under the published method: ${named(unrated)}`);
  if (zero.length) reasons.push(`A zero headline score requires investigation before release: ${named(zero)}`);
  if (uncovered.length) reasons.push(`Sanctions coverage not complete: ${named(uncovered)}`);
  return { readyForDefault: reasons.length === 0, reasons, coverage: coverageOf(results) };
}

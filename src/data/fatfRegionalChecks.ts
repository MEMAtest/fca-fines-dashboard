import checks from "./fatfRegionalChecks.json" with { type: "json" };
import { FATF_MEMBERS, FSRB_MEMBERSHIP } from "./fsrbMembership.js";

/**
 * When each regional body's report list was last read with nothing left to add.
 * Written by scripts/country-risk/check-regional-reports.ts.
 */
export const FATF_REGIONAL_CHECKS: Readonly<Record<string, string>> = checks;
export const FATF_RATINGS_MAXIMUM_AGE_DAYS = 45;

const isRecent = (date: string | undefined, asOf: Date) => {
  const age = date ? (asOf.getTime() - new Date(date).getTime()) / 86_400_000 : NaN;
  return age >= -1 && age <= FATF_RATINGS_MAXIMUM_AGE_DAYS;
};

/**
 * The older of the check dates for the bodies that publish this country's
 * reports, when every one of them was checked recently. FATF members can have
 * reports that only FATF publishes, so a regional check never vouches for them.
 */
export function regionalCheckFor(iso2: string, asOf: Date, held = FATF_REGIONAL_CHECKS): string | null {
  const bodies = FSRB_MEMBERSHIP[iso2] ?? [];
  if (!bodies.length || FATF_MEMBERS.includes(iso2)) return null;
  const dates = bodies.map((body) => held[body]);
  return dates.every((date) => isRecent(date, asOf)) ? [...dates].sort()[0] : null;
}

/** True when at least one body has been checked recently, so ratings are still being watched. */
export const regionalChecksRunning = (asOf: Date, held = FATF_REGIONAL_CHECKS) =>
  Object.values(held).some((date) => isRecent(date, asOf));

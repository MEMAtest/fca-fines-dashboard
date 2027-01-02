/**
 * The two exposure ratings in a few words, for places that show them beside the
 * score. Neither one is part of the score.
 */
import { getConflictExposure } from "./conflictExposure.js";
import { getCrimeExposure } from "./crimeExposure.js";

export const EXPOSURE_HEADING = "Exposure, not part of the score";

export function exposureSummary(iso2: string): { crime: string; conflict: string } {
  const crime = getCrimeExposure(iso2);
  return {
    crime: crime.level === "not-rated" ? "No comparable rating" : crime.label,
    conflict: getConflictExposure(iso2).label,
  };
}

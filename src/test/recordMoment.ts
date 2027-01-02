import { countryRiskSourcesAsOf } from "../data/countryRiskSources.js";
import { FATF_REGIONAL_CHECKS } from "../data/fatfRegionalChecks.js";
import { SANCTIONS_APPROVED_SNAPSHOT, SANCTIONS_APPROVED_STATUS } from "../data/sanctionsApprovedData.js";

const DAY = 86_400_000;
/** The EU renewals in euSanctionsRenewal.ts were read on 1 January 2027 and are not applied to an earlier day. */
const RENEWALS_READ = Date.parse("2027-01-01T12:00:00Z");

const made = Date.parse(SANCTIONS_APPROVED_SNAPSHOT.generatedAt ?? "");
const gathered = [
  ...countryRiskSourcesAsOf(new Date(made), undefined, "v3").map((source) => source.retrievedAt),
  ...Object.values(FATF_REGIONAL_CHECKS),
].map((date) => Date.parse(date ?? "")).filter(Number.isFinite);

/**
 * A moment at which the sanctions record in the repo is in date: when the newest evidence here was gathered.
 *
 * The weekly update replaces the record every Sunday without running these tests, so a test that needs the record
 * in date must not fix its own day. A day before the new record makes it read as not yet made, and every country
 * then answers "verify coverage"; a later day goes wrong once the record is eight days old. Take the day from here.
 */
export const RECORD_MOMENT = new Date(Math.min(Math.max(made, RENEWALS_READ, ...gathered), made + 7 * DAY));

/**
 * Places with a programme in force whose recorded dates do not cover the given moment, in alphabetical order. The
 * EU's map can show a renewal months late, so this list grows and shrinks with the record and with the calendar:
 * never write it out in a test. A test that reads today's date takes the list for today.
 */
export function datesToCheckOn(moment: Date): string[] {
  const day = moment.toISOString().slice(0, 10);
  return SANCTIONS_APPROVED_STATUS
    .filter(({ programs }) => programs.some((p) => p.legalStatus === "active" && p.relationship === "direct-country-exposure"
      && ((p.legalEffectiveFrom && p.legalEffectiveFrom > day) || (p.legalEffectiveTo && p.legalEffectiveTo < day))))
    .map(({ iso2 }) => iso2).sort();
}

/** That list at RECORD_MOMENT. */
export const DATES_TO_CHECK = datesToCheckOn(RECORD_MOMENT);

import { getCountryByIso2 } from "../../../src/data/countries.js";
import { decisionFor } from "../../../src/data/euSanctionsRenewal.js";
import { SANCTIONS_APPROVED_STATUS } from "../../../src/data/sanctionsApprovedData.js";

type Place = Pick<(typeof SANCTIONS_APPROVED_STATUS)[number], "iso2" | "programs">;

export interface EndDateToCheck {
  iso2: string;
  country: string;
  imposer: string;
  programme: string;
  /** The last day we hold for the programme: the record's end date, or the end of a renewal on file. */
  endsOn: string;
  /** The EU decision, when endsOn is the end of a renewal on file. */
  renewal?: string;
  /** False while the date is still to come. */
  passed: boolean;
}

const dayAfter = (day: string) => new Date(Date.parse(day) + 86_400_000).toISOString().slice(0, 10);

/**
 * Programmes in force whose last day on our books has passed, or passes within `ahead` days. That day is the end
 * date in the record, or the end of a renewal on file that follows it without a gap: a renewal is warned about in
 * its turn. From the day after, the place's page says its sanctions check is not complete, until the source shows
 * a new date or the next renewal is added to src/data/euSanctionsRenewal.ts. Ratings do not move.
 */
export function endDatesToCheck(today: Date, places: readonly Place[] = SANCTIONS_APPROVED_STATUS, ahead = 7): EndDateToCheck[] {
  const day = today.toISOString().slice(0, 10);
  const horizon = new Date(today.getTime() + ahead * 86_400_000).toISOString().slice(0, 10);
  return places.flatMap(({ iso2, programs }) => programs
    .filter(p => p.legalStatus === "active" && p.relationship === "direct-country-exposure" && Boolean(p.legalEffectiveTo))
    .map(p => {
      const recorded = p.legalEffectiveTo as string;
      const renewal = decisionFor(iso2, p);
      const extended = renewal && renewal.appliesUntil > recorded && renewal.effectiveFrom <= dayAfter(recorded) ? renewal : null;
      const endsOn = extended ? extended.appliesUntil : recorded;
      return {
        iso2, country: getCountryByIso2(iso2)?.name ?? iso2, imposer: p.imposer, programme: p.program,
        endsOn, ...(extended ? { renewal: extended.decision } : {}), passed: endsOn < day,
      };
    })
    .filter(item => item.endsOn <= horizon))
    .sort((a, b) => a.endsOn.localeCompare(b.endsOn) || a.iso2.localeCompare(b.iso2) || a.programme.localeCompare(b.programme));
}

/** The text of the weekly alert, or null when there is nothing to read. */
export function endDatesReport(today: Date, places: readonly Place[] = SANCTIONS_APPROVED_STATUS): string | null {
  const found = endDatesToCheck(today, places);
  if (!found.length) return null;
  const line = (item: EndDateToCheck) => item.renewal
    ? `- **${item.country}** (${item.imposer}): "${item.programme}" is covered by EU decision ${item.renewal} on file, which ${item.passed ? "ended" : "ends"} on ${item.endsOn}.`
    : `- **${item.country}** (${item.imposer}): "${item.programme}" ${item.passed ? "ended" : "ends"} on ${item.endsOn} in our record.`;
  const passed = found.filter(item => item.passed);
  const soon = found.filter(item => !item.passed);
  return [
    "# End dates in the sanctions record to check",
    "",
    "These programmes reach the last day we hold for them, in the record or in a renewal on file, and no later renewal is on file. The record's date comes from the official source, which can show a renewal weeks late. Ratings do not move, but from the day after the date the place's page says its sanctions check is not complete.",
    ...(passed.length ? ["", "## Passed: the page already says so", "", ...passed.map(line)] : []),
    ...(soon.length ? ["", "## Passing within a week", "", ...soon.map(line)] : []),
    "",
    "What to do: find the renewal in the Official Journal, read it, and add it to `src/data/euSanctionsRenewal.ts` (and to `src/test/euRenewals.ts`). If the measures were allowed to lapse, nothing is needed: the weekly update drops the programme once the source does. This issue closes by itself when none is left.",
  ].join("\n");
}

import { getCountryByIso2 } from "../../../src/data/countries.js";
import { decisionFor } from "../../../src/data/euSanctionsRenewal.js";
import { SANCTIONS_APPROVED_STATUS } from "../../../src/data/sanctionsApprovedData.js";

type Place = Pick<(typeof SANCTIONS_APPROVED_STATUS)[number], "iso2" | "programs">;

export interface EndDateToCheck {
  iso2: string;
  country: string;
  imposer: string;
  programme: string;
  endsOn: string;
  /** False while the date is still to come. */
  passed: boolean;
}

/**
 * Programmes in force whose end date in our record has passed, or passes within `ahead` days, with no renewal
 * on file. From the day after that date the place's page says its sanctions check is not complete, until the
 * source shows a new date or the renewal is added to src/data/euSanctionsRenewal.ts. Ratings do not move.
 */
export function endDatesToCheck(today: Date, places: readonly Place[] = SANCTIONS_APPROVED_STATUS, ahead = 7): EndDateToCheck[] {
  const day = today.toISOString().slice(0, 10);
  const horizon = new Date(today.getTime() + ahead * 86_400_000).toISOString().slice(0, 10);
  return places.flatMap(({ iso2, programs }) => programs
    .filter(p => p.legalStatus === "active" && p.relationship === "direct-country-exposure"
      && Boolean(p.legalEffectiveTo) && (p.legalEffectiveTo as string) <= horizon)
    .filter(p => { const renewal = decisionFor(iso2, p); return !renewal || renewal.appliesUntil < day; })
    .map(p => ({
      iso2, country: getCountryByIso2(iso2)?.name ?? iso2, imposer: p.imposer, programme: p.program,
      endsOn: p.legalEffectiveTo as string, passed: (p.legalEffectiveTo as string) < day,
    })))
    .sort((a, b) => a.endsOn.localeCompare(b.endsOn) || a.iso2.localeCompare(b.iso2) || a.programme.localeCompare(b.programme));
}

/** The text of the weekly alert, or null when there is nothing to read. */
export function endDatesReport(today: Date, places: readonly Place[] = SANCTIONS_APPROVED_STATUS): string | null {
  const found = endDatesToCheck(today, places);
  if (!found.length) return null;
  const line = (item: EndDateToCheck) => `- **${item.country}** (${item.imposer}): "${item.programme}" ${item.passed ? "ended" : "ends"} on ${item.endsOn} in our record.`;
  const passed = found.filter(item => item.passed);
  const soon = found.filter(item => !item.passed);
  return [
    "# End dates in the sanctions record to check",
    "",
    "The record gives these programmes an end date and no renewal is on file. The date comes from the official source, which can show a renewal weeks late. Ratings do not move, but from the day after the date the place's page says its sanctions check is not complete.",
    ...(passed.length ? ["", "## Passed: the page already says so", "", ...passed.map(line)] : []),
    ...(soon.length ? ["", "## Passing within a week", "", ...soon.map(line)] : []),
    "",
    "What to do: find the renewal in the Official Journal, read it, and add it to `src/data/euSanctionsRenewal.ts` (and to `src/test/euRenewals.ts`). If the measures were allowed to lapse, nothing is needed: the weekly update drops the programme once the source does. This issue closes by itself when none is left.",
  ].join("\n");
}

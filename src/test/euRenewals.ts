import { SANCTIONS_APPROVED_STATUS } from "../data/sanctionsApprovedData.js";
import { RECORD_MOMENT } from "./recordMoment.js";

export const shiftDay = (day: string, days: number) => new Date(Date.parse(day) + days * 86_400_000).toISOString().slice(0, 10);
export const regimeUrl = (regime: number) => `https://sanctionsmap.eu/api/v1/regime/${regime}?lang=en`;

// The renewals in euSanctionsRenewal.ts: ISO, Sanctions Map regime, OJ decision, adoption, publication, entry into force, applies until.
export const RENEWALS = [
  ["BI", 7, "2026/2197", "2026-09-28", "2026-09-29", "2026-09-30", "2027-10-31"],
  ["CD", 11, "2026/2731", "2026-12-10", "2026-12-11", "2026-12-11", "2027-12-12"],
  ["GN", 14, "2026/2317", "2026-10-13", "2026-10-14", "2026-10-15", "2027-10-27"],
  ["NE", 58, "2026/2277", "2026-10-09", "2026-10-12", "2026-10-13", "2027-10-24"],
  ["SD", 57, "2026/2261", "2026-10-09", "2026-10-09", "2026-10-10", "2027-10-10"],
] as const;
export type Renewal = (typeof RENEWALS)[number];

/** The end date the EU's map gave before the renewal, as a day in Brussels: a year before the renewed one. */
export const endBefore = (renewal: Renewal) => renewal[6].replace("2027-", "2026-");

/**
 * What the record says about a renewed regime at RECORD_MOMENT.
 * "open": it still gives the old end date, so the country's pages must show the renewal.
 * "overtaken": it gives the renewed date or none, the regime has gone, or the renewed term has itself run out.
 *   Nothing is shown and nothing needs doing: the entry can stay or be removed.
 * "unknown": it gives some other date. That is a fault, because the renewal has silently stopped being shown.
 */
export function renewalState(renewal: Renewal): "open" | "overtaken" | "unknown" {
  const [iso2, regime, , , , , appliesUntil] = renewal;
  const recorded = SANCTIONS_APPROVED_STATUS.find((place) => place.iso2 === iso2)?.programs
    .find((programme) => programme.officialGuidanceUrl === regimeUrl(regime))?.legalEffectiveTo;
  if (!recorded || recorded >= shiftDay(appliesUntil, -1) || RECORD_MOMENT.toISOString().slice(0, 10) > appliesUntil) return "overtaken";
  return recorded === endBefore(renewal) || recorded === shiftDay(endBefore(renewal), -1) ? "open" : "unknown";
}

/** The renewals the pages must show today. The EU's map catches up in its own time, so never write this list out in a test. */
export const OPEN_RENEWALS = RENEWALS.filter((renewal) => renewalState(renewal) === "open");
export const renewalOpen = (iso2: string) => OPEN_RENEWALS.some(([code]) => code === iso2);

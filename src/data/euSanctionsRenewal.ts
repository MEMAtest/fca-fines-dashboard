import type { ApprovedSanctionsProgram } from "./sanctionsApprovedData.js";

// Primary law supplements the dated snapshot. Never substitute these CFSP
// dates for a regulation, named-party listing or another sanctions regime.
// recordedTo is the last day the EU Sanctions Map gives for the measures, as a day in Brussels.
const decisions = [
  {
    iso2: "BI", regime: 7, recordedTo: "2026-10-31", decision: "2026/2197",
    provision: "2015/1763, Article 6(2)", scope: "Measures concerning Burundi",
    adopted: "2026-09-28", published: "2026-09-29", effectiveFrom: "2026-09-30", appliesUntil: "2027-10-31",
    sourceSha256: "323349b30c1b1f67e6dcf69f5387c48686b3f1cf87d107bfbf706de457c3ccf8",
  },
  {
    iso2: "CD", regime: 11, recordedTo: "2026-12-12", decision: "2026/2731",
    provision: "2010/788, Article 9(2)", scope: "Only the EU measures under Article 3(2) concerning DR Congo, not all UN or EU restrictions",
    adopted: "2026-12-10", published: "2026-12-11", effectiveFrom: "2026-12-11", appliesUntil: "2027-12-12",
    sourceSha256: "437647c1bc239f8064f5bc5a932d26e64867062c2a3f5bb3961301f14e635d0b",
  },
  {
    iso2: "GN", regime: 14, recordedTo: "2026-10-27", decision: "2026/2317",
    provision: "2010/638, Article 8(2)", scope: "Measures concerning Guinea; the decision also removes two entries from the annex",
    adopted: "2026-10-13", published: "2026-10-14", effectiveFrom: "2026-10-15", appliesUntil: "2027-10-27",
    sourceSha256: "7d8f7ce91cd2f88c862f05cd774b786c93b11b5170589577b19a735ef5a9d91c",
  },
  {
    iso2: "NE", regime: 58, recordedTo: "2026-10-24", decision: "2026/2277",
    provision: "2023/2287, Article 9, first paragraph", scope: "Measures concerning Niger",
    adopted: "2026-10-09", published: "2026-10-12", effectiveFrom: "2026-10-13", appliesUntil: "2027-10-24",
    sourceSha256: "49ff75f1672309ca79daceff2fd473db046cab7340cfcae95fb65134bed17bcc",
  },
  {
    iso2: "SD", regime: 57, recordedTo: "2026-10-10", decision: "2026/2261",
    provision: "2023/2135, Article 9(1)", scope: "Only the 2023 Sudan framework, not the separate 2014 or UN measures; three entries were amended",
    adopted: "2026-10-09", published: "2026-10-09", effectiveFrom: "2026-10-10", appliesUntil: "2027-10-10",
    sourceSha256: "72a49ff607bc339c876e4615c0911d01d241ddc251c62b2ddc1d4597f0f48c9d",
  },
] as const;

type Programme = Pick<ApprovedSanctionsProgram, "imposer" | "relationship" | "legalStatus" | "legalEffectiveTo">
  & Partial<Pick<ApprovedSanctionsProgram, "officialGuidanceUrl">>;

// The map gives each end date as midnight in Brussels. The record of 27 December 2026 read that as the
// evening before in UTC, so it holds every date one day early. Later records hold the Brussels day.
const dayBefore = (day: string) => new Date(Date.parse(day) - 86_400_000).toISOString().slice(0, 10);

export function decisionFor(iso2: string, programme: Programme) {
  if (programme.imposer !== "EU" || programme.legalStatus !== "active" ||
      programme.relationship !== "direct-country-exposure") return;
  const recorded = programme.legalEffectiveTo;
  const entry = decisions.find(d => d.iso2 === iso2 && (recorded === d.recordedTo || recorded === dayBefore(d.recordedTo)) &&
    programme.officialGuidanceUrl === `https://sanctionsmap.eu/api/v1/regime/${d.regime}?lang=en`);
  if (!entry || !recorded) return;
  // recordedTo is reported as the record holds it, so it always matches the programme it supplements.
  return { ...entry, recordedTo: recorded, checkedOn: "2027-01-01", sourceUrl: `https://eur-lex.europa.eu/eli/dec/${entry.decision}/oj/eng` };
}

export type EuRenewal = NonNullable<ReturnType<typeof decisionFor>>;

/** True when a renewal on file applies to the programme on that day. The page makes the same test before it shows one. */
export function renewalCovers(iso2: string, programme: Programme, day: string): boolean {
  const renewal = decisionFor(iso2, programme);
  return Boolean(renewal && day >= renewal.checkedOn && day >= renewal.effectiveFrom && day <= renewal.appliesUntil);
}

export function renewalText(d: EuRenewal) {
  const until = new Date(d.appliesUntil).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  return `EU decision ${d.decision} extended the measures until ${until}. ${d.scope}. Check current measures and screen named parties before proceeding.`;
}

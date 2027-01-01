/** The country risk Excel file: today's ratings, every score we can compare, dated changes, and a firm's own ratings. */
import { REGIONAL_LIMITS } from "./occupiedRegions.js";
import { bandRiskLabel, RISK_BANDS } from "../components/risk/riskBands.js";
import type { Cell, Column, Sheet } from "../utils/workbook.js";
import { countrySlug, getCountryByIso2 } from "./countries.js";
import { buildCountryChanges, CHANGE_KIND_LABELS } from "./countryChanges.js";
import type { EnhancedScope } from "./countryDecision.js";
import { COUNTRY_CHECKS_RULE, COUNTRY_METHOD_LABEL, COUNTRY_WEIGHT_SUMMARY } from "./countryRiskV3Presentation.js";
import { publicCountryRiskStatusLabel } from "./countryRiskPresentation.js";
import { SCORE_RULE_CHANGE } from "./countryRiskMethodology.js";
import { buildCountryHubView, buildCountryIndex, formatDate } from "./countryView.js";
import { officialListsFor } from "./officialLists.js";
import { inForce, OWN_LEVEL_LABEL, reasonsToLook, type OwnDecision } from "./ownRatings.js";
import { NAME_LISTS, nameTotal, type NameList } from "./sanctionedNames.js";
import { comparableSnapshots } from "./scoreMovers.js";
import { seenToday } from "./seenToday.js";
import { unscoredStatusLabel } from "./unscoredStatus.js";

const SITE = "https://regactions.com";
const ENHANCED_CHECKS: Record<EnhancedScope, string> = {
  every: "Every relationship",
  triggers: "Where risk triggers apply",
  standard: "Not by default",
};
export interface WorkbookInput {
  today: string;
  /** Null when the counts could not be read, so the file says so instead of showing noughts. */
  names: readonly NameList[] | null;
  /** The reader's own decisions, when they are signed in and have made some. */
  own: readonly OwnDecision[];
}

function todaySheet({ names, own, today }: WorkbookInput): Sheet {
  const mine = inForce(own);
  const lists = officialListsFor("GB");
  const columns: Column[] = [
    { title: "Country", width: 34 }, { title: "Code", width: 7 }, { title: "Region", width: 14 },
    { title: "Score (0 to 10)", width: 10, kind: "score" }, { title: "Rating", width: 12, levels: true },
    ...(mine.size ? [{ title: "Your rating", width: 18, levels: true }, { title: "Your reason", width: 44, kind: "wrap" as const }, { title: "Decided", width: 13, kind: "date" as const }, { title: "Review by", width: 13, kind: "date" as const }, { title: "Look again?", width: 34, kind: "wrap" as const }] : []),
    { title: "Information held", width: 28 }, { title: "Suggested checks", width: 34 },
    { title: "Enhanced checks (EU list applies)", width: 27, kind: "wrap" },
    { title: "Enhanced checks (EU list does not apply)", width: 30, kind: "wrap" },
    { title: "Checks retained", width: 55, kind: "wrap" },
    ...lists.map((list) => ({ title: list.name, width: 15 })),
    ...["UN", "UK", "EU", "US"].map((imposer) => ({ title: `${imposer} country sanctions`, width: 17 })),
    ...(names ?? []).map((list) => ({ title: `Sanctioned names, ${NAME_LISTS[list.id].label} list`, width: 13, kind: "number" as const })),
    { title: "Report", width: 62, kind: "link" },
  ];
  const rows = [...buildCountryIndex()].sort((a, b) => a.country.name.localeCompare(b.country.name)).map((entry): Cell[] => {
    const { country } = entry;
    const view = buildCountryHubView(country);
    const decision = mine.get(country.iso2);
    return [
      country.name, country.iso2, country.region, entry.score, entry.band ? RISK_BANDS[entry.band].label : unscoredStatusLabel(country.iso2),
      ...(mine.size ? decision ? [OWN_LEVEL_LABEL[decision.level!], decision.reason, decision.at, decision.reviewOn, reasonsToLook(decision, seenToday(country.iso2), today).join("; ")] : [null, null, null, null, null] : []),
      publicCountryRiskStatusLabel(entry.status), view.decision.treatmentHeadline,
      ENHANCED_CHECKS[view.decision.enhancedScope], ENHANCED_CHECKS[view.decision.enhancedScopeOutsideEu], view.decision.treatmentNote,
      ...officialListsFor(country.iso2).map((list) => list.status),
      ...["UN", "UK", "EU", "US"].map((imposer) => {
        const found = view.attribution.sanctions.imposers.find((item) => item.imposer === imposer);
        return !view.sanctionsCoverageComplete || !found ? "Check not complete" : found.active ? found.tierLabel ?? "In force" : imposer !== "UN" && REGIONAL_LIMITS[country.iso2] ? REGIONAL_LIMITS[country.iso2].short : "None";
      }),
      ...(names ?? []).map((list) => nameTotal(list.countries[country.iso2])),
      `${SITE}/countries/${countrySlug(country)}`,
    ];
  });
  return { name: "Countries today", columns, rows, freeze: 1 };
}

function historySheet(): Sheet {
  const taken = comparableSnapshots();
  const rows = [...buildCountryIndex()].sort((a, b) => a.country.name.localeCompare(b.country.name)).map(({ country: { iso2, name } }): Cell[] => {
    const rule = SCORE_RULE_CHANGE.moved.find((item) => item.iso2 === iso2);
    return [name, iso2, ...taken.map((snapshot) => snapshot.scores[iso2] ?? null),
      rule ? `Moved from ${rule.before.toFixed(1)} to ${rule.after.toFixed(1)} on ${formatDate(SCORE_RULE_CHANGE.date)} because our scoring rule changed: it is ${rule.reason}.` : null];
  });
  return {
    name: "Score history", freeze: 1, rows,
    columns: [{ title: "Country", width: 28 }, { title: "Code", width: 7 }, ...taken.map((snapshot) => ({ title: formatDate(snapshot.date), width: 12, kind: "score" as const })), { title: "Note", width: 60 }],
  };
}

function changesSheet(): Sheet {
  return {
    name: "What changed",
    columns: [{ title: "Date", width: 13, kind: "date" }, { title: "Country", width: 26 }, { title: "About", width: 20 }, { title: "What happened", width: 56, kind: "wrap" }, { title: "Detail", width: 90, kind: "wrap" }, { title: "Read more", width: 60, kind: "link" }],
    rows: buildCountryChanges().map((event) => [
      event.date, event.iso2 ? getCountryByIso2(event.iso2)?.name ?? event.iso2 : "Every country", CHANGE_KIND_LABELS[event.kind], event.title, event.detail,
      new URL(event.href, SITE).href,
    ]),
  };
}

function decisionsSheet(own: readonly OwnDecision[]): Sheet {
  return {
    name: "Your decisions",
    columns: [{ title: "Date", width: 13, kind: "date" }, { title: "Country", width: 26 }, { title: "Your rating", width: 24, levels: true }, { title: "Your reason", width: 70, kind: "wrap" }, { title: "Review by", width: 13, kind: "date" },
      { title: "Our score that day", width: 11, kind: "score" }, { title: "Our rating that day", width: 14, levels: true }, { title: "On these lists that day", width: 50, kind: "wrap" }],
    rows: [...own].sort((a, b) => b.id - a.id).map((item) => [
      item.at, getCountryByIso2(item.country)?.name ?? item.country, item.level ? OWN_LEVEL_LABEL[item.level] : "Back to our rating", item.reason, item.reviewOn,
      item.seen.score, item.seen.level ? RISK_BANDS[item.seen.level].label : "Not scored", item.seen.lists.join(", ") || "None",
    ]),
  };
}

function aboutSheet({ today, names, own }: WorkbookInput): Sheet {
  const taken = comparableSnapshots();
  const rows: Cell[][] = [
    ["Downloaded", formatDate(today)],
    ["Current method", `${COUNTRY_METHOD_LABEL}. ${COUNTRY_WEIGHT_SUMMARY}`],
    ["What the score means", `0 is lower risk and 10 is very high risk. ${Object.keys(RISK_BANDS).map((band) => `${bandRiskLabel(band as keyof typeof RISK_BANDS)}: ${RISK_BANDS[band as keyof typeof RISK_BANDS].range}`).join(". ")}.`],
    ["A low score rated Moderate", "We never call a country lower risk when some of its information is missing. A provisional score of 3.7 or less stays Moderate."],
    ["Customer checks", COUNTRY_CHECKS_RULE],
    ["No score", "Some places do not have enough information for a score. That is a gap, not a sign of low risk."],
    ["Score history", taken.length ? `${taken.length} dated scores, from ${formatDate(taken[0].date)} to ${formatDate(taken[taken.length - 1].date)}. Earlier scores used a different method, so they are left out.` : "No comparable scores are held yet."],
    ["Official lists", officialListsFor("GB").map((list) => `${list.name}: ${list.edition ? `list dated ${formatDate(list.edition)}, ` : ""}checked ${formatDate(list.checkedAt)}`).join(". ") + "."],
    ["Sanctioned names", names ? `People, organisations, ships and aircraft that each list links to a country. The same name can be on several lists, so do not add them up. ${names.map((list) => `${NAME_LISTS[list.id].label} list dated ${formatDate(list.publishedAt)}`).join(", ")}.` : "We could not read these counts when the file was made, so they are left out. That does not mean there are none."],
    ...(own.length ? [["Your ratings", "The ones you set in your account. They are yours, not ours. Every earlier decision is on its own sheet."]] : []),
    ["Sources", "FATF, World Bank Worldwide Governance Indicators (CC BY 4.0), and the UN, UK, EU, French and US official lists."],
    ["Using this file", "You can use it inside your own organisation. Putting it in a product or service for customers, or publishing it as a dataset, needs a licence. General information, not legal advice."],
    ["Terms", `${SITE}/terms`],
    ["How scores are calculated", `${SITE}/countries/methodology`],
  ];
  return { name: "About this file", filter: false, columns: [{ title: "RegActions", width: 28 }, { title: "Country risk ratings and history", width: 110, kind: "wrap" }], rows };
}

export function countryWorkbook(input: WorkbookInput): Sheet[] {
  return [aboutSheet(input), todaySheet(input), historySheet(), changesSheet(), ...(input.own.length ? [decisionsSheet(input.own)] : [])];
}

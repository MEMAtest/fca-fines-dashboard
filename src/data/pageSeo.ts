/**
 * Titles and descriptions for the pages Google shows most. The prerendered HTML
 * and the live page both call these, so a searcher and a visitor see one answer.
 */
import { getCountryByIso2 } from "./countries.js";
import type { CountryView } from "./countryView.js";
import { buildSanctionsStatement } from "./countrySanctionsStatement.js";
import { titleYear } from "./scoreMovers.js";
import { firstToFit } from "../utils/searchListing.js";
import { FATF_LAST_PLENARY, FATF_RECENT_CHANGES, FATF_STATUS } from "./fatfStatus.js";

export interface PageSeo { title: string; description: string }

const YEAR = titleYear();

export function countrySeo(view: CountryView): PageSeo {
  const { name, iso2 } = view.country;
  const list = view.fatf?.listing === "call-for-action" ? "black list" : view.fatf ? "grey list" : null;
  const sanctions = buildSanctionsStatement({
    name, iso2, sanctions: view.sanctions, coverageComplete: view.sanctionsCoverageComplete,
  });
  const sanctioned = view.sanctionsCoverageComplete && Boolean(view.sanctions?.programs.length);
  const score = view.riskV3.score === null ? "" : ` Risk score ${view.riskV3.score.toFixed(1)} out of 10.`;
  return {
    title: list
      ? firstToFit(`${name} FATF Status ${YEAR}: ${list === "black list" ? "Black" : "Grey"} List, Sanctions, Risk`, `${name}: FATF ${list === "black list" ? "Black" : "Grey"} List ${YEAR}`)
      : sanctioned
        ? firstToFit(`Is ${name} Sanctioned? Sanctions and FATF Status ${YEAR}`, `Is ${name} Sanctioned? (${YEAR})`)
        : firstToFit(`${name} Country Risk ${YEAR}: FATF Status and Sanctions`, `${name} Country Risk ${YEAR}: FATF and Sanctions`, `${name} Country Risk ${YEAR}`),
    description: `${name} is ${list ? `on the FATF ${list}` : "not on the FATF grey or black list"}.${score} ${sanctions.headline.replace(`${name} is `, "It is ")}`,
  };
}

const names = (codes: string[]) => {
  const list = codes.map((iso2) => getCountryByIso2(iso2)?.name ?? iso2);
  return list.length > 1 ? `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}` : list[0];
};

export function fatfListSeo(): PageSeo {
  const count = (listing: string) => FATF_STATUS.filter((item) => item.listing === listing).length;
  const latest = (change: "added" | "removed") => FATF_RECENT_CHANGES
    .filter((item) => item.date === FATF_LAST_PLENARY && item.change === change && item.listing === "increased-monitoring")
    .map((item) => item.iso2);
  const added = latest("added");
  const removed = latest("removed");
  const month = new Date(`${FATF_LAST_PLENARY}T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
  return {
    title: `FATF Grey List ${YEAR}: All ${count("increased-monitoring")} Countries (${month})`,
    description: `The ${count("increased-monitoring")} countries on the FATF grey list and ${count("call-for-action")} on the black list after the ${month} meeting.${added.length ? ` Added: ${names(added)}.` : ""}${removed.length ? ` Removed: ${names(removed)}.` : ""}`,
  };
}

import { formatDate } from "../../src/data/countryView.js";
import { PLACE_NAMES, PLACE_RULES, PLACES, RULES_CHECKED_AT, type Place } from "../../src/data/operatingRules.js";
import {
  CRIME_AND_CONTROLS, CRIME_AND_CONTROLS_HEADING, dutyNames, placeHeading, placeIntro, placePath, placeTitle,
  RULES_DESCRIPTION, RULES_HEADING, RULES_INTRO, RULES_LIMITS, RULES_PATH, RULES_TITLE, rulesRows,
} from "../../src/data/rulesPage.js";
import { countrySlug } from "../../src/data/countries.js";

type Escape = (text: string) => string;

/** Static copies of /countries/rules and its three pages. */
export function countryRulesPages(escapeHtml: Escape, baseUrl: string) {
  const wrap = (heading: string, body: string) => `<div class="seo-doc"><div class="seo-doc__container"><article class="seo-doc__article"><h1 class="seo-doc__title">${escapeHtml(heading)}</h1><div class="seo-doc__body">${body}</div></article></div></div>`;
  const law = (place: Place) => {
    const rule = PLACE_RULES[place];
    return `<h3>When the rule applies</h3><p>${escapeHtml(rule.trigger)}</p><h3>What you must do</h3><p>${escapeHtml(rule.duty)}</p><h3>What it doesn’t cover</h3><p>${escapeHtml(rule.limit)}</p>`;
  };
  const crime = `<h2>${CRIME_AND_CONTROLS_HEADING}</h2>${CRIME_AND_CONTROLS.map((line) => `<p>${escapeHtml(line)}</p>`).join("")}`;
  const sources = (places: readonly Place[]) => `<h2>Official sources</h2><ul>${places.flatMap((place) => PLACE_RULES[place].sources).map((source) => `<li><a href="${escapeHtml(source.url)}" rel="noopener">${escapeHtml(source.name)}</a></li>`).join("")}</ul><p>Checked ${formatDate(RULES_CHECKED_AT)}. ${escapeHtml(RULES_LIMITS)}</p>`;
  const links = `<p>${PLACES.map((place) => `<a href="${placePath(place)}">${placeHeading[place]}</a>`).join(" · ")} · <a href="${RULES_PATH}">Compare all three</a> · <a href="/customer-check">Check a customer</a></p>`;
  const page = (path: string, title: string, description: string, heading: string, label: string, body: string) => ({
    path, title, description, ogType: "website", breadcrumbLabel: label, dateModified: RULES_CHECKED_AT,
    keywords: "high-risk third countries, enhanced due diligence countries, UK high-risk countries, EU high-risk third countries list, section 311, AML country risk rules",
    bodyContent: wrap(heading, body),
    jsonLd: { "@context": "https://schema.org", "@type": "WebPage", name: heading, description, url: `${baseUrl}${path}`, dateModified: RULES_CHECKED_AT, publisher: { "@id": `${baseUrl}/#organization` } },
  });
  return [
    page(RULES_PATH, RULES_TITLE, RULES_DESCRIPTION, RULES_HEADING, "Rules you follow",
      `<p>${escapeHtml(RULES_INTRO)}</p>${PLACES.map((place) => `<h2>${PLACE_NAMES[place]}</h2>${law(place)}<p>Countries today: ${dutyNames(place).map((country) => `<a href="/countries/${countrySlug(country)}">${escapeHtml(country.name)}</a>`).join(", ")}.</p>`).join("")}${crime}${sources(PLACES)}${links}`),
    ...PLACES.map((place) => {
      const rows = rulesRows(place);
      const table = `<table><thead><tr><th>Country</th><th>${place} law</th><th>${place} sanctions</th><th>Crime exposure</th><th>Controls</th><th>Risk score</th></tr></thead><tbody>${rows.map((row) =>
        `<tr><td><a href="${row.href}">${escapeHtml(row.name)}</a></td><td>${row.duty}</td><td>${row.sanctions}</td><td>${row.crimeLabel}</td><td>${row.controlsLabel}</td><td>${row.score === null ? "Not scored" : row.score.toFixed(1)}</td></tr>`).join("")}</tbody></table>`;
      return page(placePath(place), placeTitle[place], placeIntro(place), placeHeading[place], PLACE_NAMES[place],
        `<p>${escapeHtml(placeIntro(place))}</p><h2>What the law says</h2>${law(place)}<h2>Countries</h2>${table}${crime}${sources([place])}${links}`);
    }),
  ];
}

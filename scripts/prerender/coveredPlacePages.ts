import { relatedRating } from "../../src/data/coveredPlaceRating.js";
import { coveredPageCopy, coveredPages, coveredPath, type CoveredPlace } from "../../src/data/coveredPlaces.js";
import { countryRiskV3BandLabel } from "../../src/data/countryRiskV3Presentation.js";
import { OCCUPIED_RULES } from "../../src/data/occupiedRegions.js";
import { lastSnapshotDate } from "../../src/data/scoreMovers.js";

type Escape = (text: string) => string;

function body(escapeHtml: Escape, place: CoveredPlace): string {
  const copy = coveredPageCopy(place);
  const rating = relatedRating(place);
  const score = place.kind === "territory" && rating.score !== null
    ? `<h2>${escapeHtml(`${rating.country.name}'s rating`)}</h2><p>${escapeHtml(`${rating.score.toFixed(1)} out of 10 (${countryRiskV3BandLabel(rating.band!)}). ${rating.status}.`)}</p>`
    : "";
  const dutch = place.slug === "saint-martin" ? '<p>The Dutch part, <a href="/countries/sint-maarten">Sint Maarten</a>, has its own rating.</p>' : "";
  const occupied = place.slug === "crimea"
    ? `<h2>Sanctions on the occupied regions</h2><ul>${Object.entries(OCCUPIED_RULES).map(([imposer, rule]) => `<li>${escapeHtml(`${imposer}: ${rule.where}.`)} <a href="${rule.url}" rel="noopener">${escapeHtml(rule.provision)}</a></li>`).join("")}</ul><p><a href="/countries/ukraine#rules">What these rules mean for a firm, on Ukraine's page</a></p>`
    : "";
  return `<div class="seo-doc"><div class="seo-doc__container"><article class="seo-doc__article"><h1 class="seo-doc__title">${escapeHtml(place.name)}</h1><div class="seo-doc__body"><p><strong>${escapeHtml(copy.status)}</strong></p>${copy.paragraphs.map((text) => `<p>${escapeHtml(text)}</p>`).join("")}${dutch}${score}<p><a href="${rating.path}">${escapeHtml(copy.linkLabel)}</a></p>${occupied}<p><a href="/countries">All country risk reports</a></p></div></article></div></div>`;
}

/** Static copies of the pages for places with no rating of their own. */
export function coveredPageMetas(escapeHtml: Escape, baseUrl: string) {
  const dateModified = lastSnapshotDate() ?? undefined;
  return coveredPages().map((place) => {
    const { title, description } = coveredPageCopy(place);
    const path = coveredPath(place);
    return {
      path, title, description, ogType: "website", breadcrumbLabel: place.name, dateModified,
      keywords: `${place.name} country risk, ${place.name} AML risk, ${place.name} sanctions`,
      bodyContent: body(escapeHtml, place),
      jsonLd: { "@context": "https://schema.org", "@type": "WebPage", name: place.name, description, url: `${baseUrl}${path}`, publisher: { "@id": `${baseUrl}/#organization` } },
    };
  });
}

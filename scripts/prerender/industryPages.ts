import postgres from "postgres";
import { buildServerlessPostgresOptions, resolveConnectionString } from "../../server/db.js";
import { industryDetail, listIndustries } from "../../server/services/industries.js";
import {
  basisLine, cases, coverageLine, INDUSTRIES, INDUSTRIES_HEADING, INDUSTRIES_INTRO, INDUSTRIES_PATH, INDUSTRIES_TITLE,
  industryHeading, industryIntro, industryPath, industryTitle, percent, READ_IT, READ_IT_HEADING, recentYears, yearsText,
} from "../../src/data/industries.js";
import { formatWorkspaceAmount as money } from "../../src/utils/workspaceAnalytics.js";

type Escape = (text: string) => string;
/** Below this, a page says too little to be worth listing in search results. */
const MIN_CASES = 10;

/** Static copies of /sectors and one page per industry, counted from the same records as the live pages. */
export async function industryPages(escapeHtml: Escape, baseUrl: string) {
  const url = resolveConnectionString() || "";
  const sql = url ? postgres(url, { ...buildServerlessPostgresOptions(url), max: 4 }) : null;
  const years = recentYears();
  const read = `<h2>${READ_IT_HEADING}</h2>${READ_IT.map((line) => `<p>${escapeHtml(line)}</p>`).join("")}`;
  const page = (path: string, title: string, description: string, heading: string, body: string, noindex = false) => ({
    path, title, description, ogType: "website", noindex, includeInSitemap: !noindex, breadcrumbLabel: heading,
    keywords: "fines by industry, fines by sector, FCA fines by sector, bank fines, insurance fines, payment firm fines, AML fines by industry",
    bodyContent: `<div class="seo-doc"><div class="seo-doc__container"><article class="seo-doc__article"><h1 class="seo-doc__title">${escapeHtml(heading)}</h1><div class="seo-doc__body"><p>${escapeHtml(description)}</p>${body}${read}</div></article></div></div>`,
    jsonLd: { "@context": "https://schema.org", "@type": "WebPage", name: heading, description, url: `${baseUrl}${path}`, publisher: { "@id": `${baseUrl}/#organization` } },
  });
  const row = (cells: string[]) => `<tr>${cells.map((cell) => `<td>${cell}</td>`).join("")}</tr>`;
  const table = (heads: string[], rows: string[]) => `<table><thead><tr>${heads.map((head) => `<th>${head}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table>`;
  const links = `<ul>${INDUSTRIES.map((industry) => `<li><a href="${industryPath(industry)}">${escapeHtml(industryHeading(industry))}</a></li>`).join("")}</ul>`;
  // Without the database the page still opens and fills itself in; a release must not stop for it.
  const plain = [page(INDUSTRIES_PATH, INDUSTRIES_TITLE, INDUSTRIES_INTRO, INDUSTRIES_HEADING, links)];
  if (!sql) return plain;
  try {
    const [overview, details] = await Promise.all([listIndustries(sql, { years }), Promise.all(INDUSTRIES.map((industry) => industryDetail(sql, industry, { years })))]);
    return [
      page(INDUSTRIES_PATH, INDUSTRIES_TITLE, INDUSTRIES_INTRO, INDUSTRIES_HEADING,
        `<h2>All countries, ${yearsText(years)}</h2>${table(["Industry", "Cases", "Total amount", "Where most cases are", "Main reason recorded"], overview.rows.map((item) => row([
          `<a href="${industryPath(item.industry)}">${escapeHtml(item.industry)}</a>`, item.cases.toLocaleString("en-GB"), item.priced ? money(item.amount) : "None published",
          item.countries.map((country) => `${escapeHtml(country.name)} ${percent(country.cases, item.cases)}`).join(", "), item.reason ?? "Not recorded"])))}<p>${escapeHtml(coverageLine(overview))} ${escapeHtml(basisLine(overview.basis))}</p>`),
      ...details.map((item) => page(industryPath(item.industry), industryTitle(item.industry), industryIntro(item.industry), industryHeading(item.industry),
        `<h2>Where, ${yearsText(years)}</h2><p>${cases(item.cases)}${item.priced ? `, ${money(item.amount)} in total` : ""}.</p>${table(["Country", "Cases", "Total amount", "Largest", "Main reason recorded"], item.countries.map((country) => row([
          escapeHtml(country.name), country.cases.toLocaleString("en-GB"), country.priced ? money(country.amount) : "None published", country.priced ? money(country.largest) : "–", country.reason ?? "Not recorded"])))}${item.reasons.length ? `<h2>What cases are about</h2><ul>${item.reasons.map((reason) => `<li>${reason.label}: ${cases(reason.cases)}</li>`).join("")}</ul>` : ""}<p>${escapeHtml(basisLine(item.basis))} <a href="${INDUSTRIES_PATH}">All industries</a>.</p>`,
        item.cases < MIN_CASES)),
    ];
  } catch (error) {
    console.warn("Fines by industry printed without figures:", error instanceof Error ? error.message : error);
    return plain;
  } finally {
    await sql.end({ timeout: 5 });
  }
}

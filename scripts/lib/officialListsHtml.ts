/** The official lists table as plain HTML, for the copy of each country page that search engines read. */
import { formatDate } from "../../src/data/countryView.js";
import { LISTS_AND_SCORE, officialListsFor } from "../../src/data/officialLists.js";

const safe = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function officialListsHtml(country: { iso2: string; name: string }): string {
  const rows = officialListsFor(country.iso2).map((row) =>
    `<tr><td>${safe(row.name)}</td><td>${safe(row.status)}${row.note ? `. ${safe(row.note)}` : ""}</td><td>${row.edition ? safe(formatDate(row.edition)) : "No date given"}</td><td><a href="${safe(row.sourceUrl)}" rel="noopener">${safe(row.publisher)}</a></td></tr>`);
  return `<h3>Is ${safe(country.name)} on an official list?</h3><table><thead><tr><th>List</th><th>Status</th><th>List dated</th><th>Source</th></tr></thead><tbody>${rows.join("")}</tbody></table><p>${safe(LISTS_AND_SCORE)}</p>`;
}

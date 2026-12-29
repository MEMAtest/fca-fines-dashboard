/** What each home country's law asks because of this country, as plain HTML for the copy search engines read. */
import { countryRules, FIRM_HOMES, RULES_CHECKED_AT, RULES_SCOPE, rulesSummary } from "../../src/data/countryRules.js";
import type { Country } from "../../src/data/countries.js";
import { buildCountryHubView, formatDate } from "../../src/data/countryView.js";
import { ruleFacts } from "../../src/data/ruleFacts.js";

const safe = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function countryRulesHtml(country: Country): string {
  const facts = ruleFacts(buildCountryHubView(country));
  const homes = FIRM_HOMES.map((home) => {
    const rules = countryRules(home.id, facts);
    const items = [...rules.must, ...rules.business].map((rule) => `<li><strong>${safe(rule.title)}.</strong> ${safe(rule.because)} ${safe(rule.what)} <a href="${safe(rule.url)}" rel="noopener">${safe(rule.provision)}</a></li>`);
    return `<h4>Firms in ${home.id === "fr" ? "" : "the "}${safe(home.label)}</h4><p>${safe(rulesSummary(home.id, facts.name, rules))}</p>${items.length ? `<ul>${items.join("")}</ul>` : ""}${rules.know.map((note) => `<p>${safe(note)}</p>`).join("")}`;
  });
  return `<h3>Which rules apply because of ${safe(facts.name)}?</h3>${homes.join("")}<p>${safe(RULES_SCOPE)} Checked against official sources on ${safe(formatDate(RULES_CHECKED_AT))}.</p>`;
}

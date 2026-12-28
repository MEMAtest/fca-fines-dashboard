import { regionCountries, regions, type Answer, type Plan } from "../../src/data/ask.js";
import { namesSubject, ruleTopics, type AskContext, type AskPlace, type AskRule } from "../../src/data/askContext.js";
import { ASK_REGULATORS, BANK_OF_ENGLAND } from "../../src/data/askRegulators.js";
import { countrySlug, getCountryByIso2 } from "../../src/data/countries.js";
import { buildCountryHubView } from "../../src/data/countryView.js";
import { buildSanctionsStatement } from "../../src/data/countrySanctionsStatement.js";
import { isEuHighRiskListed } from "../../src/data/euHighRiskList.js";
import { REGULATORY_RULES, rulePlaces } from "../../src/data/regulatoryRules.js";
import { bandRiskLabel } from "../../src/components/risk/riskBands.js";

const countryOf = (code: string) => ASK_REGULATORS.find((regulator) => [regulator.code, regulator.name].includes(code) || (code === BANK_OF_ENGLAND && regulator.code === "PRA"))?.countryCode;
const covered = new Set(ASK_REGULATORS.map((regulator) => regulator.countryCode as string));

/** The same facts the country's own page shows, from the same source. */
function place(iso2: string): AskPlace[] {
  const country = getCountryByIso2(iso2);
  if (!country) return [];
  const view = buildCountryHubView(country);
  const { score, band } = view.riskCurrent;
  return [{
    iso2, name: country.name, href: "/countries/" + countrySlug(country), score, rating: band ? bandRiskLabel(band) : "",
    lists: [...(view.fatf ? ["FATF " + view.statusHeading.toLowerCase()] : []), ...(isEuHighRiskListed(iso2) ? ["EU high-risk list"] : [])],
    sanctions: buildSanctionsStatement({ name: country.name, iso2, sanctions: view.sanctions, coverageComplete: view.sanctionsCoverageComplete }).headline,
    covered: covered.has(iso2),
  }];
}

const hasRules = (iso2: string) => rulePlaces(iso2).some((where) => REGULATORY_RULES.some((rule) => rule.place === where));
const MAIN_PLACES = ["GB", "EU", "US"];
/** The country and the rules that go with an answer. All of it is checked-in data, so it costs no database time. */
export function contextFor(p: Plan, answer: Partial<Pick<Answer, "regulators" | "themes">>, asksRules: boolean): AskContext {
  const named = p.countries.filter((value) => !regions.includes(value));
  const byRegulator = [...new Set(p.codes.flatMap((code) => countryOf(code) ?? []))];
  // A firm's answer takes the country of the regulator that acted most often.
  const byAnswer = p.firm && answer.regulators?.[0] ? [countryOf(answer.regulators[0].label) ?? ""].filter(Boolean) : [];
  const asked = [...new Set([...named, ...byRegulator])];
  // A region stands for the places in it whose rules we hold.
  const byRegion = p.countries.filter((value) => regions.includes(value)).map((value) => ({ name: value, holds: value === "Europe" ? ["EU"] : regionCountries(value).filter(hasRules) }));
  const placed = [...new Set([...asked, ...byRegion.flatMap(({ holds }) => holds)])];
  const from = placed.length || byRegion.length ? placed : byAnswer.length ? byAnswer : asksRules ? MAIN_PLACES : [];

  // "AML rules for crypto firms" is about a type of firm; "crypto rules" is about crypto itself.
  const crypto = p.topics.includes("CRYPTO");
  const onlyCrypto = crypto && !p.controlCodes.length && p.topics.every((topic) => ["CRYPTO", "LICENSING", "UNREGISTERED_ACTIVITY"].includes(topic));
  const sectors = [...p.industries.map((sector) => (sector === "Fintech" ? "Payments" : sector)), ...(crypto ? ["Crypto"] : [])];
  let topics = ruleTopics(crypto && !onlyCrypto ? { ...p, topics: p.topics.filter((topic) => topic !== "CRYPTO") } : p);
  // With no subject named, a firm's own records say which rules matter.
  if (!namesSubject(p) && p.firm) topics = ruleTopics({ topics: (answer.themes ?? []).slice(0, 3).map((theme) => theme.label), controlCodes: [] });
  const every = asksRules && !namesSubject(p) && !topics.length;
  const fits = (rule: AskRule) => (every || topics.includes(rule.topic) || (onlyCrypto && rule.sectors.includes("Crypto"))) && (!rule.sectors.length || !sectors.length || sectors.some((sector) => rule.sectors.includes(sector)));
  const held = from.length > 3 && !asksRules ? [] : from.map((iso2) => {
    const order = (rule: AskRule) => (every ? 0 : topics.indexOf(rule.topic));
    const found = rulePlaces(iso2).flatMap((where) => REGULATORY_RULES.filter((rule) => rule.place === where && fits(rule)).sort((a, b) => order(a) - order(b)));
    // Where a type of firm has a rule of its own, that comes first.
    return { iso2, found: sectors.length ? found.sort((a, b) => Number(b.sectors.length > 0) - Number(a.sectors.length > 0)) : found };
  });
  return {
    places: named.length + byRegulator.length > 3 ? [] : asked.flatMap(place),
    rules: [...new Set(held.flatMap(({ found }) => found))],
    noRules: [
      ...(asksRules || topics.length ? held : []).filter(({ found }) => !found.length).flatMap(({ iso2 }) => getCountryByIso2(iso2)?.name ?? []),
      ...(asksRules ? byRegion.filter(({ holds }) => !holds.length).map(({ name }) => name) : []),
    ],
  };
}

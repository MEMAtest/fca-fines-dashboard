import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, Globe2, ScrollText } from "lucide-react";
import { RULE_TOPICS, type AskContext, type AskRule } from "../../data/askContext.js";
import { getCountryByIso2 } from "../../data/countries.js";

const placeName = (code: string) => (code === "EU" ? "European Union" : (getCountryByIso2(code)?.name ?? code));
const FIRST = 4;

/** What the law or rulebook requires, each line with its exact provision and the official page. */
export function AskRules({ context, asked }: { context: AskContext; asked: boolean }) {
  const [all, showAll] = useState(false);
  useEffect(() => showAll(false), [context]);
  const { rules, noRules } = context;
  if (!rules.length && !asked) return null;
  const places = [...new Set(rules.map((rule) => rule.place))];
  // Each place gets its share of the short list.
  const each = Math.max(2, Math.floor((asked ? 6 : FIRST) / Math.max(places.length, 1)));
  const shown = (place: string) => rules.filter((rule) => rule.place === place).slice(0, all ? undefined : each);
  const hidden = rules.length - places.reduce((sum, place) => sum + shown(place).length, 0);
  return (
    <section className="ask-rules" id="ask-rules" tabIndex={-1} aria-labelledby="ask-rules-title">
      <h2 id="ask-rules-title"><ScrollText size={20} aria-hidden="true" />What the rules require</h2>
      {places.map((place) => (
        <div key={place}>
          {(places.length > 1 || asked) && <h3>{placeName(place)}</h3>}
          <ul>{shown(place).map((rule) => <Rule key={rule.rule + rule.requirement} rule={rule} />)}</ul>
        </div>
      ))}
      {hidden > 0 && <button type="button" className="px-link" onClick={() => showAll(true)}>Show {hidden} more</button>}
      {noRules.length > 0 && <p className="px-note">We don’t hold the rules on this for {new Intl.ListFormat("en-GB").format(noRules)} yet.</p>}
      {!rules.length && !noRules.length && <p className="px-note">We don’t hold rules on this subject yet.</p>}
      {rules.length > 0 && <p className="px-note">Short summaries of the main rules, not a full list and not legal advice. Follow the link for the exact wording.</p>}
    </section>
  );
}
function Rule({ rule }: { rule: AskRule }) {
  return (
    <li>
      <b>{RULE_TOPICS[rule.topic] ?? rule.topic}</b>
      <p>{rule.requirement}</p>
      <small>Applies to {rule.who}.{rule.guidance && " This is the regulator’s guidance, not the law itself."}</small>
      <a className="px-link" href={rule.url} target="_blank" rel="noopener noreferrer">{rule.rule}<ArrowUpRight size={14} aria-hidden="true" /></a>
    </li>
  );
}

/** The country's published risk rating, the lists it is on and its sanctions, as its own page states them. */
export function AskCountries({ context }: { context: AskContext }) {
  if (!context.places.length) return null;
  return (
    <section className="ask-places" id="ask-country" tabIndex={-1} aria-labelledby="ask-country-title">
      <h2 id="ask-country-title"><Globe2 size={20} aria-hidden="true" />Country risk</h2>
      {context.places.map((place) => (
        <div key={place.iso2}>
          <h3>{place.name}</h3>
          <dl>
            <div><dt>Financial crime risk</dt><dd>{place.score === null ? "No score published" : `${place.rating}, ${place.score.toFixed(1)} out of 10`}</dd></div>
            <div><dt>Official lists</dt><dd>{place.lists.length ? place.lists.join(", ") : "Not on the FATF or EU high-risk lists"}</dd></div>
            <div><dt>Sanctions</dt><dd>{place.sanctions}</dd></div>
          </dl>
          <Link className="px-link" to={place.href}>See the full {place.name} rating</Link>
        </div>
      ))}
    </section>
  );
}

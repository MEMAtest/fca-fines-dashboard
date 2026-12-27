import { FIRST_YEAR, themes, controls, sectors, yearsLabel, type Plan } from "./ask.js";
import { PUBLIC_REGULATOR_NAV_ITEMS } from "./regulatorCoverage.js";

/** Write a plan as one fixed question. parseAsk reads it back to the same plan. */
export function describe(p: Plan) {
  const words = (items: string[], dict: Record<string, string>) =>
    items
      .map((v) => Object.keys(dict).find((k) => dict[k] === v))
      .join(" and ");
  const countries = p.countries.map(
    (code) =>
      ({ GB: "UK", US: "US", AE: "UAE" } as Record<string, string>)[code] ?? PUBLIC_REGULATOR_NAV_ITEMS.find((r) => r.countryCode === code)?.country ?? code,
  );
  const years = yearsLabel(p.years, " and ").replace("up to ", FIRST_YEAR + " to ");
  return [
    p.firm ? '"' + p.firm.replace(/["“”]/g, "") + '"' : "",
    p.codes.join(" and "),
    countries.join(" and "),
    words(p.industries, sectors),
    words(p.topics, themes),
    words(p.controlCodes, controls),
    p.allActions ? "actions" : "fines",
    p.minimum ? (p.atLeast ? "at least £" : "over £") + p.minimum : "",
    p.maximum ? "up to £" + p.maximum : "",
    years,
    p.byValue ? "by value" : "",
  ]
    .filter(Boolean)
    .join(" ");
}

/**
 * Follow-ups that point at part of the answer already on screen, such as
 * "why?" or "show me the sources". Returns the section to move to.
 */
export function focusFor(text: string): string | undefined {
  const raw = text.trim().replace(/[?.!]+$/, "").replace(/[’`]/g, "'").replace(/^(?:ok(?:ay)?|so|and|but|please|can you|could you)[, ]+/i, "");
  const is = (pattern: RegExp) => pattern.test(raw);
  if (is(/^(?:(?:what|how much)(?: if we| would (?:that|it) be| is (?:left|the total))? )?(?:excluding|exclude|without|remove|take out|ignoring|ignore) (?:the )?(?:biggest|largest|top) (?:fine|amount|penalty|case|one)$/i)) return "ask-without-largest";
  if (is(/^(?:compare (?:the )?regulators|who (?:had|has|issued) the most(?: fines| actions)?|which regulator (?:issued|has|had) the most(?: fines| actions)?|which regulator was (?:it|toughest|strictest)|who (?:fined (?:the most|them|it)|leads by value)|by regulator|break (?:it|this|that) down by regulator)$/i)) return "ask-comparison";
  if (is(/^(?:(?:show|give|let) (?:me )?(?:see )?)?(?:the |your |all )?(?:sources?|evidence|proof|records|cases|notices|links?|details)(?: for (?:this|these|that|it))?$|^where (?:does|did) (?:this|that|it) come from$|^how do you know$|^(?:show|list) (?:them|these|those|it)(?: all)?$/i)) return "ask-records";
  if (is(/^(?:which (?:one|case|fine) was (?:the )?(?:biggest|largest)|what (?:was|is|'s) (?:the )?(?:biggest|largest|highest)(?: one| fine)?$|what did (?:they|it) do(?: wrong)?|what drove|tell me why|why|explain|summari[sz]e|what does (?:this|that) mean|what stands out|what changed|what were (?:the|their) (?:main )?reasons|what (?:were|was) (?:they|these|it|this) (?:fined )?for|what for|show analysis|break (?:it|this|that) down|tell me more|what about the themes|what happened)\b/i)) return "ask-analysis";
  if (is(/^(?:who owns (?:it|them)|show (?:me )?(?:the )?(?:ownership|group structure|relationships))$/i)) return "ask-ownership";
}

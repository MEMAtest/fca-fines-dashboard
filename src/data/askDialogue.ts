import { parseAsk, themes, controls, sectors, type Plan } from "./ask.js";
import { relationship, recognisedNames } from "./askRelationships.js";
import { PUBLIC_REGULATOR_NAV_ITEMS } from "./regulatorCoverage.js";

export function describe(p: Plan) {
  const words = (items: string[], dict: Record<string, string>) =>
    items
      .map((v) => Object.keys(dict).find((k) => dict[k] === v))
      .join(" and ");
  const countries = p.countries.map(
    (code) =>
      PUBLIC_REGULATOR_NAV_ITEMS.find((r) => r.countryCode === code)?.country,
  );
  const years =
    p.years.length > 2 &&
    p.years[p.years.length - 1] - p.years[0] === p.years.length - 1
      ? p.years[0] + " to " + p.years[p.years.length - 1]
      : p.years.join(" and ");
  return [
    p.firm ? '"' + p.firm + '"' : "",
    p.codes.join(" and "),
    countries.join(" and "),
    words(p.industries, sectors),
    words(p.topics, themes),
    words(p.controlCodes, controls),
    p.allActions ? "actions" : "fines",
    p.minimum ? "over £" + p.minimum : "",
    years,
    p.byValue ? "by value" : "",
  ]
    .filter(Boolean)
    .join(" ");
}

export function nextQuestion(
  text: string,
  params: URLSearchParams,
): { next?: URLSearchParams; error?: string; focus?: string } {
  const old = params.get("q") || "";
  const prior = parseAsk(old);
  const raw = text.trim().replace(/[?.!]+$/, "");
  if (/^(start over|reset|new question|clear all)$/i.test(raw))
    return { next: new URLSearchParams("ask=1") };
  const fresh =
    !old || !!prior.error || /^(?:new[: ]|start over[: ])/i.test(raw);
  if (!fresh) {
    if (/^(?:(?:what|how much)(?: if we| would (?:that|it) be| is (?:left|the total))? )?(?:excluding|exclude|without|remove|take out) (?:the )?(?:biggest|largest|top) (?:fine|amount|penalty|case)$/i.test(raw))
      return { focus: "ask-without-largest" };
    if (/^(?:compare (?:the )?regulators|who (?:had|has|issued) the most (?:fines|actions)|which regulator (?:issued|has|had) the most (?:fines|actions)|who (?:fined the most|leads by value))$/i.test(raw))
      return { focus: "ask-comparison" };
    if (
      /^(?:show (?:me )?)?(?:the )?(sources?|evidence|records|cases|notices)( for (this|these|that))?$/i.test(
        raw,
      )
    )
      return { focus: "ask-records" };
    if (
      /^(which (?:one|case|fine) was (?:the )?(?:biggest|largest)|what (?:was|is) (?:the )?(?:biggest|largest|highest)|what did they do wrong|what drove|tell me why|why|explain|summarise|summarize|what does (this|that) mean|what stands out|what changed|what were (the|their) main reasons|what were (they|these) fined for|what for|show analysis|break (it|this) down|tell me more|what about the themes|why were they fined)\b/i.test(
        raw,
      )
    )
      return { focus: "ask-analysis" };
    if (
      /^(who owns (it|them)|show (me )?(the )?(ownership|group structure|relationships))$/i.test(
        raw,
      )
    )
      return { focus: "ask-ownership" };
  }
  // Protect legal names (including words such as Company or Group) before
  // interpreting requests to change the scope.
  const quoted: string[] = [];
  let safe = raw.replace(
    /["“]([^"”]+)["”]/g,
    (_, name) => "~" + (quoted.push(name) - 1) + "~",
  );
  if (!quoted.length) {
    const known = recognisedNames.find((n) => {
      const i = safe.toLowerCase().indexOf(n.toLowerCase());
      return (
        i >= 0 &&
        !/\w/.test(safe[i - 1] || "") &&
        !/\w/.test(safe[i + n.length] || "")
      );
    });
    if (known) {
      const i = safe.toLowerCase().indexOf(known.toLowerCase());
      safe = safe.slice(0, i) + "~0~" + safe.slice(i + known.length);
      quoted.push(known);
    }
  }
  const group =
    /\b(wider group|whole group|verified group|full group|include subsidiaries|group|subsidiaries)\b/i.test(
      safe,
    );
  const related = /\b(related names|similar names|name matches)\b/i.test(safe);
  const company =
    /\b(company only|only the company|just the company|parent only|company alone|bank alone|company itself|company|parent)\b/i.test(
      safe,
    );
  const cleaned = safe
    .replace(
      /^(?:new[: ]+|start over[: ]+|what about |how about |what if |same for |do the same for |can you |could you |please |and |now )+/i,
      "",
    )
    .replace(
      /\b(same (?:thing|question|period|filters)|do the same|keep the same|also include|compared with|compared to|as well|including subsidiaries|include subsidiaries|subsidiaries|wider group|whole group|verified group|full group|related names|similar names|name matches|group|company|parent|only|just|alone|itself|instead|also|those|these|them|they|their|its|that|now|please|restrict it to|narrow it to|filter by|compare that with|compare with|compare to|by count|breakdown|rank|sort|add|include|too|plus|by year|by regulator|all themes|all sectors|all regulators|all countries|all firms|all companies|any amount|remove the minimum|worldwide)\b/gi,
      " ",
    )
    .replace(/\b(?:greater than|above|more than)\b/gi, "over")
    .replace(/£(\d{1,3}(?:,\d{3})+)/g, (m) => m.replaceAll(",", ""))
    .replace(/\b(?:versus|vs)\b/gi, "and")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/~(\d+)~/g, (m, i) => (quoted[i] ? '"' + quoted[i] + '"' : m));
  const p = parseAsk(
    cleaned.replace(/^compare (?:it|them) (?:with|to) /i, "") || "fines",
  );
  if (p.error) return { error: p.error };
  const recognised = !!(
    p.codes.length ||
    p.topics.length ||
    p.years.length ||
    p.countries.length ||
    p.minimum ||
    p.controlCodes.length ||
    p.industries.length
  );
  const continuation =
    /^(what about|how about|and |now |same |do the same|what if|compare (?:that|it|them|with)|show me (?:only|just)|include |add |just |only )|\b(they|their|them|those|these|its|instead|too|also|itself)\b/i.test(
      raw,
    );
  const merge =
    !fresh &&
    (continuation ||
      (!p.firm &&
        !/^(how many|which|show me all .* actions|who |what (?:were|are)|compare )/i.test(
          raw,
        )) ||
      /^(?:compare|versus|vs)\s+(?:with |to )?\d/i.test(raw));
  if (
    p.firm &&
    !relationship(p.firm) &&
    !/^(?:how much (?:was|were|has|have) .+ fined|(?:how much|what) did (?:the )?\w+ fine .+)/i.test(cleaned) &&
    !raw.includes('"') &&
    !raw.includes("“") &&
    !/\b(?:bank|plc|ltd|inc|llc|limited|ag|corp)\b/i.test(p.firm) &&
    (!fresh || raw.split(" ").length > 2)
  )
    return {
      error:
        "Is that a firm? Put its full name in quotes. Or try a year, a regulator code, a country or a theme.",
    };
  let scope = "company";
  if (merge) {
    const add =
      /\b(?:add|too|include|also|plus|compare with|compare to|compare that with|as well)\b/i.test(
        raw,
      );
    for (const k of [
      "codes",
      "countries",
      "topics",
      "industries",
      "controlCodes",
    ] as const) {
      if (!p[k].length || add) p[k] = [...new Set([...prior[k], ...p[k]])];
    }
    const years = params.get("period")
      ? [Number(params.get("period"))]
      : prior.years;
    if (
      !p.years.length ||
      add ||
      /^compare (?:that|it|them) (?:with|to)/i.test(raw)
    )
      p.years = [...new Set([...years, ...p.years])].sort();
    if (!p.minimum) p.minimum = prior.minimum;
    if (!p.firm) p.firm = prior.firm;
    if (p.firm === prior.firm)
      scope = params.get("scope") || (prior.group ? "verified" : "company");
    if (!/\b(actions?|notices?|fines?|fined|penalties)\b/i.test(cleaned))
      p.allActions = params.has("kind")
        ? params.get("kind") === "actions"
        : prior.allActions;
    if (!/\b(count|number|most)\b/i.test(raw)) p.byValue ||= prior.byValue;
  }
  if (/\ball years\b/i.test(raw)) p.years = [];
  if (/\ball regulators\b/i.test(raw)) p.codes = [];
  if (/\ball countries|worldwide\b/i.test(raw)) p.countries = [];
  if (/\ball themes\b/i.test(raw)) {
    p.topics = [];
    p.controlCodes = [];
  }
  if (/\ball sectors\b/i.test(raw)) p.industries = [];
  if (/\bany amount|remove the minimum\b/i.test(raw)) p.minimum = 0;
  if (/\ball firms|all companies\b/i.test(raw)) p.firm = "";
  if (!p.firm && (group || company || related))
    return {
      error: "Which firm should I use? Try Deutsche Bank, HSBC or Barclays.",
    };
  if (group && !relationship(p.firm))
    return {
      error:
        "I don’t have a sourced group for this firm. Try “Related names” to look for possible matches.",
    };
  if (group) scope = "verified";
  else if (related) scope = "group";
  else if (company || !p.firm) scope = "company";
  if (
    !p.firm &&
    !recognised &&
    fresh &&
    !/\b(fines?|actions?|penalties|enforcement)\b/i.test(raw)
  )
    return { error: "Which firm, regulator or topic should I look at?" };
  const q = describe(p);
  if (
    !merge &&
    fresh &&
    p.firm &&
    !relationship(p.firm) &&
    !raw.includes('"') &&
    !raw.includes("“") &&
    /^(what|which|who|why|how)\b/i.test(p.firm)
  )
    return { error: "Try a specific firm or regulator." };
  const check = parseAsk(q);
  if (check.error || check.firm.toLowerCase() !== p.firm.toLowerCase())
    return {
      error:
        "Please shorten that question or use a more specific company name.",
    };
  const next = new URLSearchParams({ ask: "1", q });
  if (scope !== "company") next.set("scope", scope);
  return { next };
}

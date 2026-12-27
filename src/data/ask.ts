import { recognisedNames, relationship } from "./askRelationships.js";
import { PUBLIC_REGULATOR_NAV_ITEMS as regulators } from "./regulatorCoverage.js";

export const examples = [
  "How many times has Deutsche Bank been fined?",
  "Compare FCA and BaFin since 2023",
  "Which regulator issued the most AML fines last year?",
  "Show me banking actions in Germany and the UK in 2024",
];
export const isQuestion = (s: string) =>
  /^(how many|how much|which regulator|compare |what were|what did |who issued)|\?$/i.test(
    s.trim(),
  );
export const askPath = (q: string) =>
  "/search?ask=1&q=" + encodeURIComponent(q.trim());
export const deutscheNames = relationship("Deutsche Bank AG")!.company;
export const controls: Record<string, string> = {
  "customer due diligence": "CDD_KYC",
  kyc: "CDD_KYC",
  "sanctions screening": "SANCTIONS_SCREENING",
  "cash monitoring": "AML_CASH_CONTROLS",
  "client money": "CLIENT_MONEY_ASSETS",
  "aml risk assessment": "AML_RISK_ASSESSMENT",
};
export const themes: Record<string, string> = {
  AML: "AML",
  fraud: "FRAUD",
  sanctions: "SANCTIONS",
  disclosure: "DISCLOSURE",
  "market abuse": "MARKET_ABUSE",
  reporting: "REPORTING",
  "systems and controls": "SYSTEMS_AND_CONTROLS",
};
export const sectors: Record<string, string> = {
  banks: "Banking",
  banking: "Banking",
  fintech: "Fintech",
  fintechs: "Fintech",
  payments: "Payments",
  insurance: "Insurance",
  investments: "Investments",
};
// Trading names identify a legal entity, not a reviewed corporate group.
// https://www.fca.org.uk/publication/final-notices/monzo-bank-limited.pdf
const bankNames = ["monzo", "monzo bank", "monzo bank ltd", "monzo bank limited"];
export const monzoName = "Monzo Bank Limited";
export function firmSuggestion(name: string) {
  // Only offered after an exact search returns no results. A speech or
  // spelling correction must never itself select the firm or its penalties.
  return /^(?:noanza|monza|monso|monzoe|monzoo|monz|monoz|monxo)(?: bank)?$/i.test(name.trim())
    ? monzoName : undefined;
}
export function parseAsk(input: string, now = new Date().getUTCFullYear()) {
  let s =
    " " +
    input
      .trim()
      .toLowerCase()
      .replace(/[?!]+$/, "")
      .replace(/\s+/g, " ") +
    " ";
  const codes: string[] = [],
    countries: string[] = [],
    years: number[] = [],
    topics: string[] = [],
    industries: string[] = [];
  let firm = "",
    error = "",
    minimum = 0;
  const take = (word: string) => {
    const re = new RegExp(
      "\\b" + word.toLowerCase().replace(/[.*+?^$()|[\]\\]/g, "\\$&") + "\\b",
      "g",
    );
    if (!re.test(s)) return false;
    s = s.replace(re, " ");
    return true;
  };
  s = s.replace(/["“]([^"”]+)["”]/g, (_, name) => {
    if (firm) error = "Ask about one firm at a time.";
    firm = name.trim();
    return " ";
  });
  const group = take("wider group") || take("group");
  const controlCodes: string[] = [];
  for (const [phrase, code] of Object.entries(controls))
    if (take(phrase)) controlCodes.push(code);
  if (!firm) {
    // Leave the regulator, years, and any extra restrictions to the normal
    // parser. Don't turn an unknown qualifier into an unrestricted answer.
    s = s.replace(
      /\bhow much (?:was|were|has|have) (.+?) (?:been )?fined\b/,
      (_, name) => { firm = name.trim(); return " fines "; },
    );
    if (!firm) s = s.replace(
      /\b(?:how much|what) did (?:the )?([a-z0-9]+) fine (.+?)(?= (?:in|since|last|this|for|between|over|during)\b| $)/,
      (whole, code, name) => {
        if (!regulators.some(r => r.code.toLowerCase() === code)) return whole;
        firm = name.trim();
        return " " + code + " fines ";
      },
    );
  }
  if (!firm) {
    const known = recognisedNames.find(take);
    if (known) firm = known;
    else
      s = s.replace(
        /\b(?:how many times (?:has|was|have)|how often (?:has|was)) (.+?) (?:been )?fined\b/,
        (_, name) => {
          firm = name.trim();
          return " fines ";
        },
      );
  }
  const profile = relationship(firm);
  if (profile) firm = profile.name;
  const db = firm === "Deutsche Bank AG";
  const allActions =
    /\b(actions?|enforcement activity|notices?)\b/.test(s) &&
    !/\b(fines?|fined|penalties)\b/.test(s);
  s = s
    .replace(/\bthis year\b/g, String(now))
    .replace(/\blast year\b/g, String(now - 1))
    .replace(
      /\b(?:over|above|more than)\s*(?:£|gbp\s*)(\d+(?:\.\d+)?)\s*(million|billion|bn|m|k)?\b/,
      (_, n, scale) => {
        minimum =
          Number(n) *
          ({ k: 1e3, m: 1e6, million: 1e6, bn: 1e9, billion: 1e9 }[
            String(scale)
          ] ?? 1);
        return " ";
      },
    )
    .replace(/\bsince (\d{4})\b/g, "$1 to " + now)
    .replace(
      /\b(20\d\d)\s*(?:-|–|to|through)\s*(20\d\d)\b/g,
      (_, start, end) => {
        if (+start > +end || +end > now) error = "Check the year range.";
        for (let i = +start; i <= +end; i++) years.push(i);
        return " ";
      },
    )
    .replace(/\b(20\d\d)\b/g, (_, y) => {
      years.push(+y);
      return " ";
    });
  if (years.some((y) => y > now)) error = "Choose a year up to " + now + ".";
  for (const r of regulators) if (take(r.code)) codes.push(r.code);
  for (const r of [...regulators].sort(
    (a, b) => b.country.length - a.country.length,
  ))
    if (take(r.country)) countries.push(r.countryCode);
  for (const [word, code] of Object.entries({
    UK: "GB",
    USA: "US",
    US: "US",
    UAE: "AE",
  }))
    if (take(word)) countries.push(code);
  s = s.replace(/\banti[- ]money laundering\b/g, "aml");
  for (const [word, code] of Object.entries(themes))
    if (take(word)) topics.push(code);
  for (const [word, code] of Object.entries(sectors))
    if (take(word)) industries.push(code);
  const residual = s
    .replace(
      /\b(how|many|much|often|times|were|was|have|has|been|being|are|is|did|does|do|which|who|what|compare|vs|versus|most|largest|by|value|amount|total|number|of|the|for|from|at|a|and|or|in|between|to|on|show|me|list|give|all|years|globally|worldwide|across|global|regulators?|financial|issued|issue|imposed|fines?|fined|penalties|penalty|enforcement|activity|actions?|notices?|failures?|breaches|sectors?|firms?|this|please|against|received|receive|paid|pay)\b/g,
      " ",
    )
    .replace(/[, ]+/g, " ")
    .trim();
  if (
    residual &&
    !firm &&
    !codes.length &&
    !countries.length &&
    !topics.length &&
    !industries.length &&
    !controlCodes.length &&
    !/[\d£$<>]|^(why|when|where|how|top|last|before|after)\b/.test(residual)
  )
    firm = residual;
  else if (residual)
    error =
      "I couldn’t match “" +
      residual +
      "”. Put the firm name in double quotes or try one of the examples.";
  if (
    /\b(before|after|excluding|except|without|not|less than|under|below|until|quarter|month)\b/i.test(
      input,
    )
  )
    error =
      "Use a specific year or range, e.g. 2023 to 2025, and amounts over a GBP threshold.";
  const tradingName = firm.toLowerCase().replace(/['’]s$/, "").replace(/\bltd\.$/, "ltd");
  if (bankNames.includes(tradingName)) firm = monzoName;
  if (group && !firm) error = "Name a firm to see related names.";
  if (
    !input.trim() ||
    input.length > 240 ||
    firm.length > 120 ||
    !Number.isFinite(minimum)
  )
    error = "Enter a short enforcement question.";
  return {
    controlCodes,
    firm,
    db,
    group,
    allActions,
    codes,
    countries: [...new Set(countries)],
    years: [...new Set(years)].sort(),
    topics,
    industries: [...new Set(industries)],
    minimum,
    error,
    byValue: /\b(value|amount|largest|how much)\b/i.test(input),
  };
}
export type Plan = ReturnType<typeof parseAsk>;
export type Bucket = { label: string; n: number; total: number };
export type Answer = {
  n: number;
  priced: number;
  total: number;
  held: number;
  regulators: Bucket[];
  years: Bucket[];
  themes: Bucket[];
  names: Bucket[];
  companyCount?: number | null;
  largest?: {
    day: string;
    regulator: string;
    firm: string;
    amount: number;
    url: string | null;
  } | null;
  records: {
    id: string;
    firm: string;
    day: string;
    regulator: string;
    amount: number | null;
    url: string | null;
    reason: string;
    warning: string | null;
  }[];
};

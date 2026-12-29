import { recognisedNames, relationship } from "./askRelationships.js";
import { ASK_REGULATORS as regulators } from "./askRegulators.js";
import type { AskContext } from "./askContext.js";
import { COUNTRIES } from "./countries.js";

export const examples = [
  "How many times has Deutsche Bank been fined?",
  "Compare FCA and BaFin since 2023",
  "Which regulator issued the most AML fines last year?",
  "What are the customer due diligence requirements in the UK?",
  "How risky is Panama for money laundering?",
  "Which sectors are fined most in the UK?",
];
export const isQuestion = (s: string) =>
  /^(?:how|which|what|whats|what's|who|whos|who's|when|why|has|have|did|does|do|is|was|were|are|any|can|could|show|tell|list|give|compare|find me)\s|\?$/i.test(s.trim()) && s.trim().split(/\s+/).length > 2;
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
  "enhanced due diligence": "AML_EDD",
  "beneficial ownership": "BENEFICIAL_OWNERSHIP_VERIFICATION",
  "source of funds": "SOURCE_OF_FUNDS_WEALTH",
  "transaction monitoring": "TRANSACTION_MONITORING",
  "suspicious activity reporting": "SAR_STR_REPORTING",
  "complaints handling": "COMPLAINTS_HANDLING",
  "unsuitable advice": "SUITABILITY_ADVICE",
  "transaction reporting": "REGULATORY_TRANSACTION_REPORTING",
  "operational resilience": "CYBER_OPERATIONAL_RESILIENCE",
};
export const themes: Record<string, string> = {
  AML: "AML",
  fraud: "FRAUD",
  sanctions: "SANCTIONS",
  disclosure: "DISCLOSURE",
  "market abuse": "MARKET_ABUSE",
  reporting: "REPORTING",
  "systems and controls": "SYSTEMS_AND_CONTROLS",
  "terrorist financing": "AML_CFT",
  "insider trading": "INSIDER_TRADING",
  "market manipulation": "MARKET_MANIPULATION",
  governance: "GOVERNANCE",
  "consumer protection": "CONSUMER_PROTECTION",
  "data protection": "DATA_PROTECTION",
  crypto: "CRYPTO",
  bribery: "BRIBERY",
  accounting: "ACCOUNTING",
  prudential: "PRUDENTIAL",
  misselling: "MIS_SELLING",
  licensing: "LICENSING",
  "unregistered activity": "UNREGISTERED_ACTIVITY",
  "books and records": "BOOKS_AND_RECORDS",
  competition: "COMPETITION",
  "short selling": "SHORT_SELLING",
  "financial promotions": "FINANCIAL_PROMOTIONS",
};
export const sectors: Record<string, string> = {
  banks: "Banking",
  banking: "Banking",
  fintech: "Fintech",
  fintechs: "Fintech",
  payments: "Payments",
  insurance: "Insurance",
  investments: "Investments",
  "credit firms": "Credit and lending",
  "pension schemes": "Pensions",
  "audit firms": "Accounting and audit",
  "currency exchanges": "Currency exchange",
  "law firms": "Legal services",
  "property firms": "Real estate",
  "trust companies": "Trust services",
  "technology firms": "Technology and telecoms",
  "healthcare firms": "Health and social care",
  "energy firms": "Energy and utilities",
  retailers: "Retail and manufacturing",
  schools: "Education",
  charities: "Charities and non-profits",
  "public bodies": "Public services",
};
/** Labels that different regulators' records use for the same topic. */
export const topicLabels = (topic: string) =>
  ({ INSIDER_TRADING: ["INSIDER_TRADING", "INSIDER_DEALING"], SYSTEMS_AND_CONTROLS: ["SYSTEMS_AND_CONTROLS", "SYSTEMS_CONTROLS"], PRUDENTIAL: ["PRUDENTIAL", "CAPITAL_LIQUIDITY", "CAPITAL"] } as Record<string, string[]>)[topic] ?? [topic];
/** Regions are kept as one word in a question and widened to countries when records are read. */
export const regions = [...new Set(regulators.map((r) => r.region as string))].filter((region) => region !== "UK");
export const regionCountries = (value: string) =>
  regions.includes(value) ? [...new Set(regulators.filter((r) => r.region === value || (value === "Europe" && r.region === "UK")).map((r) => r.countryCode))] : [value];
/** Countries with no regulator on our records. We still hold their risk facts. */
const ELSEWHERE = COUNTRIES.filter((country) => !regulators.some((r) => r.countryCode === country.iso2)).sort((a, b) => b.name.length - a.name.length);
/** The first year on our records. */
export const FIRST_YEAR = 1900;
export function parseAsk(input: string, now = new Date().getUTCFullYear()) {
  // Quoted names are kept as written, away from every rule below.
  let firm = "",
    error = "";
  const open = input.replace(/["“]([^"”]+)["”]/g, (_, name) => {
    if (firm) error = "Ask about one firm at a time.";
    firm = name.trim();
    return " ";
  });
  let s =
    " " +
    open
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
  let minimum = 0,
    maximum = 0,
    atLeast = false;
  const take = (word: string) => {
    const re = new RegExp(
      "\\b" + word.toLowerCase().replace(/[.*+?^$()|[\]\\]/g, "\\$&") + "\\b",
      "g",
    );
    if (!re.test(s)) return false;
    s = s.replace(re, " ");
    return true;
  };
  const group = take("wider group") || take("group");
  const controlCodes: string[] = [];
  for (const [phrase, code] of Object.entries(controls))
    if (take(phrase)) controlCodes.push(code);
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
      /\b(over|above|more than|at least|up to)\s*(?:£|gbp\s*)(\d+(?:\.\d+)?)\s*(million|billion|bn|m|k)?\b/g,
      (_, word, n, scale) => {
        const value =
          Number(n) *
          ({ k: 1e3, m: 1e6, million: 1e6, bn: 1e9, billion: 1e9 }[
            String(scale)
          ] ?? 1);
        if (word === "up to") maximum = value;
        else {
          minimum = value;
          atLeast = word === "at least";
        }
        return " ";
      },
    )
    .replace(/\bsince (\d{4})\b/g, "$1 to " + now)
    .replace(
      /\b((?:19|20)\d\d)\s*(?:-|–|to|through)\s*((?:19|20)\d\d)\b/g,
      (_, start, end) => {
        if (+start > +end || +end > now) error = "Check the year range.";
        for (let i = +start; i <= +end; i++) years.push(i);
        return " ";
      },
    )
    .replace(/\b((?:19|20)\d\d)\b/g, (_, y) => {
      years.push(+y);
      return " ";
    });
  if (years.some((y) => y > now)) error = "Choose a year up to " + now + ".";
  // Before the short codes, so "US Virgin Islands" is not read as the US.
  for (const country of ELSEWHERE) {
    const at = s.indexOf(" " + country.name.toLowerCase() + " ");
    if (at < 0) continue;
    countries.push(country.iso2);
    s = s.slice(0, at) + " " + s.slice(at + country.name.length + 1);
  }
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
  // After countries, so "South Africa" is not read as "Africa".
  for (const region of [...regions].sort((a, b) => b.length - a.length)) if (take(region)) countries.push(region);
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
      open,
    )
  )
    error =
      "Use a specific year or range, e.g. 2023 to 2025, and amounts over a GBP threshold.";
  if (group && !firm) error = "Name a firm to see related names.";
  if (
    !input.trim() ||
    input.length > 400 ||
    firm.length > 300 ||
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
    maximum,
    atLeast,
    error,
    byValue: /\b(value|amount|largest|how much)\b/i.test(open),
  };
}
export type Plan = ReturnType<typeof parseAsk>;
/** Years as people write them: "2019 to 2024", "up to 2019" or "2021, 2023". */
export function yearsLabel(years: number[], and = ", ") {
  const first = years[0], last = years[years.length - 1];
  if (years.length > 2 && last - first === years.length - 1) return first === FIRST_YEAR ? "up to " + last : first + " to " + last;
  return years.join(and);
}
/** Asks for records on which nothing states the subject. */
export const UNTHEMED = "none";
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
  /** What is held for the firm when nothing matched every filter. */
  wider?: { n: number; priced: number; total: number; q: string;
    /** Of those, how many are of the kind asked about, and how many use any wording to do with it. */
    same?: number | null; words?: number | null };
  /** Other records for the firm or regulator that do not clearly state a fine. */
  unclear?: number;
  /** Fines still before a court, which are left out of the total. */
  appealed?: number;
  largest?: (Pick<AskRecord, "day" | "regulator" | "firm" | "url"> & { amount: number } & Partial<Pick<AskRecord, "reason" | "headline" | "topics">>) | null;
  /** Date of the newest record, leaving out those with no date. */
  latest?: string | null;
  /** The biggest amount, including on a record that does not name one firm. */
  highest?: number | null;
  /** Records that share a regulator, date and amount with another. */
  sharing?: number;
  nameCount?: number;
  /** Records for a firm that share a regulator, date and amount with another. */
  repeats?: number;
  /** Records on which nothing states the subject. */
  unthemed?: number;
  /** Types of firm, with "Sector not recorded" among them. */
  sectors?: Bucket[];
  /** When a type of firm was asked for: matching records that do not say what type the firm is. */
  unsectored?: number;
  context?: AskContext;
  records: AskRecord[];
};
export type AskRecord = {
  id: string;
  firm: string;
  day: string;
  regulator: string;
  amount: number | null;
  url: string | null;
  reason: string;
  headline?: string | null;
  topics?: string[];
  warning: string | null;
};

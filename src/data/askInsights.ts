import { UNTHEMED, type Answer, type Plan } from "./ask.js";
import { saysWhy, themeWords } from "./askReason.js";

export const money = (n: number) =>
  n.toLocaleString("en-GB", { style: "currency", currency: "GBP", minimumFractionDigits: 0, maximumFractionDigits: Math.abs(n) < 1000 ? 2 : 0 });
/** £585m rather than £585,000,000, where the exact figure is shown elsewhere. */
export const shortMoney = (n: number) => {
  const [size, unit] = n >= 1e9 ? [1e9, "bn"] : n >= 1e6 ? [1e6, "m"] : n >= 1e3 ? [1e3, "k"] : [1, ""];
  return "£" + (n / size).toLocaleString("en-GB", { maximumFractionDigits: n / size < 100 && size > 1 ? 1 : 0 }) + unit;
};
export const count = (n: number, noun = "record") => n.toLocaleString("en-GB") + " " + noun + (n === 1 ? "" : "s");
/** Records with no date in the source are stored as 1900, which is never a real date. */
export const hasDate = (day: string | null | undefined) => !!day && Number(day.slice(0, 4)) > 1900;
export const fullDate = (day: string | null | undefined) =>
  hasDate(day) ? new Date(day!.slice(0, 10) + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : "Date not given";

/** Which records sit behind a bar, an insight or a filter. */
export interface Behind { regulator?: string; year?: string; theme?: string; sector?: string; name?: string; find?: string; sort?: "amount" | "date" }
export type InsightKind = "largest" | "regulator" | "theme" | "time" | "entity" | "unthemed";
export interface Insight { kind: InsightKind; title: string; detail: string; pick: Behind; link: string }

const share = (part: number, whole: number) => {
  const percent = (100 * part) / whole;
  return percent > 0 && percent < 1 ? "under 1%" : percent > 99 && part < whole ? "over 99%" : Math.round(percent) + "%";
};
const capital = (text: string) => text[0].toUpperCase() + text.slice(1);

/** The few findings worth knowing, each tied to the records that show it. */
export function keyInsights(a: Answer, p: Pick<Plan, "firm" | "topics">, year = ""): Insight[] {
  if (a.n < 2) return [];
  const found: Insight[] = [];
  const top = a.largest;
  const highest = Math.max(a.highest ?? 0, top?.amount ?? 0);
  if (highest > 0 && a.priced > 1 && a.total > 0)
    found.push({
      kind: "largest",
      title: `One record is ${share(highest, a.total)} of the disclosed total`,
      detail: `${top && top.amount >= highest ? "" : `${money(highest)}, on a record that does not name one firm. `}${top ? `${top.amount >= highest ? "" : "The largest against a named firm is "}${money(top.amount)}, ${top.firm}, ${top.regulator}, ${fullDate(top.day)}.` : ""}`.trim(),
      pick: { sort: "amount" }, link: "See the largest penalties",
    });
  const byCount = [...a.regulators].sort((x, y) => y.n - x.n);
  const [lead, next] = byCount;
  const level = byCount.filter((item) => item.n === lead?.n);
  if (lead && next)
    found.push({
      kind: "regulator",
      title: level.length > 3 ? `${level.length} regulators are level with ${count(lead.n)} each` : level.length > 1 ? `${new Intl.ListFormat("en-GB").format(level.map((item) => item.label))} have the most records, ${lead.n.toLocaleString("en-GB")} each` : `${lead.label} accounts for ${lead.n.toLocaleString("en-GB")} of the ${count(a.n)}`,
      detail: lead.n === next.n ? `${byCount.length} regulators have matching records.` : `${next.label} is next with ${next.n.toLocaleString("en-GB")}. ${byCount.length} regulators have matching records.`,
      pick: { regulator: lead.label }, link: `See ${lead.label} records`,
    });
  const theme = a.themes.filter((item) => saysWhy(item.label))[0];
  // With a topic in the question, that topic leading the list is not a finding.
  if (theme && theme.n > 1 && !p.topics.includes(theme.label))
    found.push({
      kind: "theme",
      title: `Most common subject: ${themeWords(theme.label)}`,
      detail: `On ${theme.n.toLocaleString("en-GB")} of ${count(a.n)}.${a.unthemed ? ` ${count(a.unthemed)} ${a.unthemed === 1 ? "has" : "have"} no subject recorded.` : ""}`,
      pick: { theme: theme.label }, link: "See these records",
    });
  else if (!theme && a.unthemed && a.unthemed === a.n)
    found.push({ kind: "unthemed", title: "The regulators did not state a subject", detail: "Open a record to read the official notice.", pick: { theme: UNTHEMED }, link: "See these records" });
  const years = a.years.filter((item) => Number(item.label) > 1900);
  const peak = [...years].sort((x, y) => y.n - x.n || Number(y.label) - Number(x.label))[0];
  if (peak && years.length > 1 && !year) {
    const tied = years.filter((item) => item.n === peak.n).length > 1;
    found.push({
      kind: "time",
      title: tied ? `No single year stands out: the most in any year is ${peak.n.toLocaleString("en-GB")}` : `${peak.label} was the busiest year, with ${count(peak.n)}`,
      detail: `The most recent is dated ${fullDate(a.latest)}.`,
      pick: tied ? { sort: "date" } : { year: peak.label }, link: tied ? "See the newest first" : `See ${peak.label} records`,
    });
  }
  const named = [...a.names].sort((x, y) => y.n - x.n)[0];
  if (p.firm && a.names.length > 1 && named.n > 1)
    found.push({
      kind: "entity",
      title: `${named.label} is on ${named.n.toLocaleString("en-GB")} of the ${count(a.n)}`,
      detail: `${(a.nameCount ?? a.names.length).toLocaleString("en-GB")} names appear in all.${a.total > 0 ? ` This one carries ${named.total ? share(named.total, a.total) : "none"} of the disclosed total.` : ""}`,
      pick: { name: named.label }, link: "See this name",
    });
  return found.slice(0, 5);
}

/** What to check in your own firm, for each subject that keeps coming up. General prompts, not advice. */
const CHECKS: Record<string, string> = {
  AML: "Can you show that customer checks, transaction monitoring and escalation work in practice, with evidence from recent cases?",
  AML_CFT: "Can you show that customer checks, transaction monitoring and escalation work in practice, with evidence from recent cases?",
  SANCTIONS: "Are customers and payments screened against current lists, and is every alert closed with a recorded reason?",
  FRAUD: "Do staff know how to raise a concern, and does someone independent review it?",
  BRIBERY: "Are agents, gifts and third-party payments checked before they are approved?",
  DISCLOSURE: "Who checks that market, investor and regulator disclosures are complete, accurate and on time?",
  REPORTING: "Are regulatory reports reconciled to source data, and are errors found, corrected and reported?",
  GOVERNANCE: "Does the board receive enough information to challenge, and do the minutes show that it did?",
  CONTROLS: "Are key controls tested, and are the weaknesses found tracked until they are fixed?",
  SYSTEMS_AND_CONTROLS: "Are key controls tested, and are the weaknesses found tracked until they are fixed?",
  SYSTEMS_CONTROLS: "Are key controls tested, and are the weaknesses found tracked until they are fixed?",
  CONSUMER_PROTECTION: "Do you measure customer outcomes, and act when a group of customers does worse?",
  CLIENT_PROTECTION: "Do you measure customer outcomes, and act when a group of customers does worse?",
  MIS_SELLING: "Can you show why each recommendation suited the customer at the time it was made?",
  CLIENT_MONEY: "Are client money and assets kept separate and reconciled, with breaks cleared promptly?",
  CLIENT_ASSETS: "Are client money and assets kept separate and reconciled, with breaks cleared promptly?",
  CONFLICTS: "Is the conflicts register current, and does it change how decisions are made?",
  MARKET_ABUSE: "Does surveillance cover every market and channel you use, and are suspicious orders reported quickly?",
  MARKET_MANIPULATION: "Does surveillance cover every market and channel you use, and are suspicious orders reported quickly?",
  INSIDER_TRADING: "Are insider lists, personal dealing rules and restricted lists kept up to date and tested?",
  INSIDER_DEALING: "Are insider lists, personal dealing rules and restricted lists kept up to date and tested?",
  SHORT_SELLING: "Are short positions calculated and disclosed automatically, with a check on the thresholds?",
  BOOKS_AND_RECORDS: "Are business messages on every device and app captured, and could you produce them on request?",
  ACCOUNTING: "Are judgements in the accounts documented and challenged by someone independent of the results?",
  AUDIT: "Do audit files show the evidence obtained and the challenge given to management?",
  PRUDENTIAL: "Are capital and liquidity calculations checked independently, and are breaches reported straight away?",
  CAPITAL_LIQUIDITY: "Are capital and liquidity calculations checked independently, and are breaches reported straight away?",
  LICENSING: "Does every activity you carry out match the permissions you hold in each country?",
  AUTHORIZATION: "Does every activity you carry out match the permissions you hold in each country?",
  UNREGISTERED_ACTIVITY: "Does every activity you carry out match the permissions you hold in each country?",
  DATA_PROTECTION: "Do you know where personal data is held, who can see it, and how a breach would be spotted?",
  FINANCIAL_PROMOTIONS: "Is every promotion and public statement approved, clear and kept on file?",
  COMPETITION: "Do staff who talk to competitors know what they must not discuss?",
  CRYPTO: "Are cryptoasset activities registered, monitored and described to customers with the risks made clear?",
};
export function lessons(a: Answer) {
  const seen = new Set<string>();
  return a.themes.flatMap((theme) => {
    const check = CHECKS[theme.label];
    if (!check || seen.has(check)) return [];
    seen.add(check);
    return [{ theme: theme.label, subject: capital(themeWords(theme.label)), n: theme.n, check }];
  }).slice(0, 4);
}

/** Questions that make sense for this answer. A `focus` is answered here; anything else is asked afresh. */
export function followUps(a: Answer, p: { firm: string; years: number[] }, options: { year: string; group: boolean; want?: string }): { label: string; focus?: string }[] {
  if (!a.n) return [];
  const why = a.themes.some((theme) => saysWhy(theme.label));
  const all: { label: string; focus?: string }[] = [
    ...(p.firm && a.n <= 3 ? [{ label: "Why?", want: "why" }, { label: "When was that?", want: "when" }].filter((item) => item.want !== options.want) : []),
    ...(a.regulators.length > 1 ? [{ label: "Which regulator has taken the most actions?", focus: "ask-comparison" }] : []),
    ...(why && a.n > 1 ? [{ label: "What are the recurring control failures?", focus: "ask-themes" }] : []),
    ...(a.priced > 1 ? [{ label: "Show the largest penalties", focus: "ask-largest" }] : []),
    ...(lessons(a).length ? [{ label: a.n === 1 ? "What could compliance teams learn from this case?" : "What could compliance teams learn from these cases?", focus: "ask-lessons" }] : []),
    ...(options.group ? [{ label: "How are these companies connected?", focus: "ask-ownership" }] : []),
    ...(!options.year && !p.years.length && a.n > 3 ? [{ label: "What about last year?" }] : []),
  ];
  return all.slice(0, 6);
}

import type { Answer } from "./ask.js";
import type { Want } from "./askUnderstanding.js";
import { fullDate, hasDate } from "./askInsights.js";
import { reasonFor, saysWhy, themeWords } from "./askReason.js";

const money = (n: number) => n.toLocaleString("en-GB", { style: "currency", currency: "GBP", minimumFractionDigits: 0, maximumFractionDigits: Math.abs(n) < 1000 ? 2 : 0 });
const dated = (value: string) => (hasDate(value) ? fullDate(value) : "date not given");
const list = (items: string[]) => new Intl.ListFormat("en-GB").format(items);
const plural = (n: number, noun: string) => n.toLocaleString("en-GB") + " " + noun + (n === 1 ? "" : "s");

/** One plain sentence that answers what was asked, from the records already loaded. */
export function directAnswer(want: Want, a: Answer, options: { firm: string; fines: boolean; byValue: boolean }): string {
  const { firm, fines, byValue } = options;
  const noun = fines ? "fine record" : "enforcement record";
  if (want === "whether" && firm)
    return a.n ? `Yes. We hold ${plural(a.n, noun)} for ${firm}${a.priced ? `, with ${money(a.total)} disclosed` : ""}.` : `We hold no matching ${noun}s for ${firm}. That does not prove there have been none.`;
  if (!a.n) return "";
  // A record can hold one total shared by several firms, which is not the largest fine on any firm.
  const shared = byValue ? a.records.find((record) => /^unnamed\b/i.test(record.firm) && (record.amount ?? 0) > (a.largest?.amount ?? 0)) : undefined;
  if (want === "largest") return a.largest ? `The largest ${shared ? "against a named firm " : ""}is ${money(a.largest.amount)}: ${a.largest.firm}, ${a.largest.regulator}, ${dated(a.largest.day)}.${shared ? ` A larger ${shared.regulator} record, ${money(shared.amount!)}, does not name one firm.` : ""}` : "None of these records has a confirmed amount, so I can’t say which is largest.";
  if (want === "latest" && hasDate(a.records[0]?.day) && !byValue) return `The most recent is ${a.records[0].firm}, ${a.records[0].regulator}, ${fullDate(a.records[0].day)}${a.records[0].amount ? `, ${money(a.records[0].amount)}` : ""}.`;
  if (want === "when") {
    // Sorted by value, the question is about the largest one, not the newest on this page.
    if (byValue && a.largest) return hasDate(a.largest.day) ? `The largest, ${money(a.largest.amount)} for ${a.largest.firm}, was on ${fullDate(a.largest.day)}.` : `The largest, ${money(a.largest.amount)} for ${a.largest.firm}, has no date in the source.`;
    const days = [...new Set(a.records.filter((record) => hasDate(record.day)).map((record) => record.day.slice(0, 10)))].sort().reverse();
    return days.length ? `${a.n > a.records.length || days.length > 5 ? "Most recently on" : "On"} ${list(days.slice(0, 5).map(fullDate))}.` : "The regulator’s record does not give a date.";
  }
  if (want === "why") {
    const [only] = a.records;
    if (a.n === 1 && only) {
      const reason = reasonFor(only);
      return reason ? `According to the ${only.regulator} record: ${reason}` : `The ${only.regulator} record gives the outcome but not the reason. The official notice has the detail.`;
    }
    // Several records: what comes up most, then what the largest was for.
    const themes = a.themes.filter((theme) => saysWhy(theme.label)).slice(0, 3);
    const often = themes.length ? `The subject that comes up most is ${themeWords(themes[0].label)} (${plural(themes[0].n, "record")})${themes.length > 1 ? `, then ${list(themes.slice(1).map((theme) => `${themeWords(theme.label)} (${theme.n.toLocaleString("en-GB")})`))}` : ""}.` : "";
    const reason = a.largest?.topics ? reasonFor({ ...a.largest, reason: a.largest.reason ?? "" }) : "";
    const largest = a.largest && reason ? `The largest${(a.highest ?? 0) > a.largest.amount ? " against a named firm" : ""}, ${money(a.largest.amount)} from the ${a.largest.regulator}${hasDate(a.largest.day) ? ` on ${fullDate(a.largest.day)}` : ""}: ${reason}` : "";
    return [often, largest].filter(Boolean).join(" ") || "The regulators’ records give the outcomes but not the reasons. The official notices have the detail.";
  }
  if (want === "firms" && a.names.length) {
    const top = a.names.filter((name) => (byValue ? name.total > 0 : name.n > 0)).slice(0, 5);
    return top.length ? `${byValue ? "Highest disclosed totals" : "Most records"}: ${list(top.map((name) => `${name.label} (${byValue ? money(name.total) : name.n.toLocaleString("en-GB")})`))}. Names are counted as written on each record.` : "";
  }
  return "";
}

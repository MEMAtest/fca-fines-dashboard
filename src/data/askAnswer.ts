import type { Answer } from "./ask.js";
import type { Want } from "./askUnderstanding.js";

const money = (n: number) => n.toLocaleString("en-GB", { style: "currency", currency: "GBP", minimumFractionDigits: 0, maximumFractionDigits: Math.abs(n) < 1000 ? 2 : 0 });
const day = (value: string) => new Date(value.slice(0, 10) + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const list = (items: string[]) => new Intl.ListFormat("en-GB").format(items);
const plural = (n: number, noun: string) => n.toLocaleString("en-GB") + " " + noun + (n === 1 ? "" : "s");

/** Whole sentences from a stored summary, which may stop mid-sentence. */
function sentences(text: string) {
  const clean = text.replace(/\s+/g, " ").trim();
  if (/[.!?]$/.test(clean)) return clean;
  const end = clean.search(/[.!?](?=[^.!?]*$)/);
  return end > 60 ? clean.slice(0, end + 1) : clean + "…";
}

/** One plain sentence that answers what was asked, from the records already loaded. */
export function directAnswer(want: Want, a: Answer, options: { firm: string; fines: boolean; byValue: boolean; theme: (code: string) => string }): string {
  const { firm, fines, byValue } = options;
  const noun = fines ? "fine record" : "enforcement record";
  if (want === "whether" && firm)
    return a.n ? `Yes. We hold ${plural(a.n, noun)} for ${firm}${a.priced ? `, with ${money(a.total)} disclosed` : ""}.` : `We hold no matching ${noun}s for ${firm}. That does not prove there have been none.`;
  if (!a.n) return "";
  // A record can hold one total shared by several firms, which is not the largest fine on any firm.
  const shared = byValue ? a.records.find((record) => /^unnamed\b/i.test(record.firm) && (record.amount ?? 0) > (a.largest?.amount ?? 0)) : undefined;
  if (want === "largest") return a.largest ? `The largest ${shared ? "against a named firm " : ""}is ${money(a.largest.amount)}: ${a.largest.firm}, ${a.largest.regulator}, ${day(a.largest.day)}.${shared ? ` A larger ${shared.regulator} record, ${money(shared.amount!)}, does not name one firm.` : ""}` : "None of these records has a confirmed amount, so I can’t say which is largest.";
  if (want === "latest" && a.records[0]?.day && !byValue) return `The most recent is ${a.records[0].firm}, ${a.records[0].regulator}, ${day(a.records[0].day)}${a.records[0].amount ? `, ${money(a.records[0].amount)}` : ""}.`;
  if (want === "when") {
    // Sorted by value, the question is about the largest one, not the newest on this page.
    if (byValue && a.largest) return `The largest, ${money(a.largest.amount)} for ${a.largest.firm}, was on ${day(a.largest.day)}.`;
    const days = [...new Set(a.records.filter((record) => record.day).map((record) => record.day.slice(0, 10)))].sort().reverse();
    return days.length ? `${a.n > a.records.length || days.length > 5 ? "Most recently on" : "On"} ${list(days.slice(0, 5).map(day))}.` : "";
  }
  // One record: say what the regulator said, not a count of themes.
  if (want === "why" && a.n === 1 && a.records[0]?.reason) return `${a.records[0].regulator} recorded: ${sentences(a.records[0].reason)}`;
  if (want === "why") return a.themes.length ? `The main reasons recorded: ${list(a.themes.slice(0, 3).map((theme) => options.theme(theme.label).toLowerCase()))}. The records below give the detail.` : "The regulators’ own summaries are in the records below.";
  if (want === "firms" && a.names.length) {
    const top = a.names.filter((name) => (byValue ? name.total > 0 : name.n > 0)).slice(0, 5);
    return top.length ? `${byValue ? "Highest disclosed totals" : "Most records"}: ${list(top.map((name) => `${name.label} (${byValue ? money(name.total) : name.n.toLocaleString("en-GB")})`))}. Names are counted as written on each record.` : "";
  }
  return "";
}

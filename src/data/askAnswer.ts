import type { Answer } from "./ask.js";
import { isOutcome, isReferred, KINDS, type Kind, type Outcome } from "./askOutcomes.js";
import type { Want } from "./askUnderstanding.js";
import { fullDate, hasDate } from "./askInsights.js";
import { UNCLASSIFIED, UNKNOWN_SECTOR } from "./sectorGroups.js";
import { BANK_OF_ENGLAND } from "./askRegulators.js";
import { reasonFor, saysWhy, sentencesOf, themeWords, tidy } from "./askReason.js";

const money = (n: number) => n.toLocaleString("en-GB", { style: "currency", currency: "GBP", minimumFractionDigits: 0, maximumFractionDigits: Math.abs(n) < 1000 ? 2 : 0 });
const dated = (value: string) => (hasDate(value) ? fullDate(value) : "date not given");
const list = (items: string[]) => new Intl.ListFormat("en-GB").format(items);
const plural = (n: number, noun: string) => n.toLocaleString("en-GB") + " " + noun + (n === 1 ? "" : "s");

const UNSAID = new Set([UNKNOWN_SECTOR, UNCLASSIFIED, "Financial services (unspecified)", "Other industries"]);
/** Our own lead-in on records that had no fine at all. */
const NO_FINE = /^.{2,200}? fined [€£$]?0 by [A-Za-z ]{2,12} for\s+/i;
/** Records from these are lines from a table that we put into a sentence, so quoting one adds nothing and could mislead. */
const TABLES = new Set(["FSS", "FDIC", "FRB", "BCB", "CMF", "GHSEC", "OCC", "UAF", "FIC", "SARBPA", "CNV", BANK_OF_ENGLAND]);

/** The sentence in a record that says someone was banned, suspended and so on, so a reader can see who it was. */
export function recordWords(kind: Outcome, a: Answer): { id: string; text: string; source: string }[] {
  if (a.n > 3) return [];
  return a.records.slice(0, 3).flatMap((record) => {
    if (TABLES.has(record.regulator)) return [];
    const { said } = KINDS[kind];
    // A fine that is suspended is not a suspension.
    const fits = (text: string) => said.test(text) && !(kind === "suspensions" && /suspended on|(?:penalty|fine|amount|which|\d\)?) (?:is |was )?(?:partly |wholly )?suspended/i.test(text));
    const found = sentencesOf(tidy(record.reason ?? "").replace(NO_FINE, "")).find((sentence) => fits(sentence) && sentence.split(" ").length > 3) ?? [record.headline ?? ""].find(fits);
    if (!found) return [];
    const at = Math.max(0, found.search(said) - 170), end = at + 300;
    const text = (at ? "…" + found.slice(at).replace(/^\S*\s/, "").slice(0, 300) : found.slice(0, end)).trim();
    return [{ id: record.id, text: at + 300 < found.length ? text.replace(/\s+\S*$/, "") + "…" : text, source: `${record.regulator}, ${dated(record.day)}` }];
  });
}

/** Never a bare "yes": a record can mention a ban on someone else, or one that is not yet final. */
function outcomeAnswer(kind: Outcome, a: Answer, firm: string, want: Want, byValue: boolean) {
  const { what, noun } = KINDS[kind];
  const others = a.wider?.n ?? 0;
  if (!a.n) {
    const same = a.wider?.same ?? 0, words = a.wider?.words;
    if (same) return `We found none for exactly that, but we hold ${plural(same, noun)} for ${firm} outside what you asked for.`;
    // Unsure is not the same as no.
    if (others && words !== 0) return `We hold no confirmed ${noun} for ${firm}, but ${words ? `${plural(words, "record")} ${words === 1 ? "uses" : "use"} similar wording` : "we could not check every record"}. Open the records to be sure.`;
    return (others === 1 ? `The one enforcement record we hold for ${firm} does not mention ${what}.` : others ? `None of the ${plural(others, "enforcement record")} we hold for ${firm} mentions ${what}.` : `We hold no ${noun}s for ${firm}.`) + " That does not prove there has been none.";
  }
  const listed = a.records.slice(0, 3).filter((record) => hasDate(record.day)).map((record) => `${record.regulator}, ${fullDate(record.day)}`);
  const referred = a.records.filter((record) => isReferred(record.reason ?? "")).length;
  const quoted = recordWords(kind, a).length === a.n;
  const status = (referred && referred === a.n
    ? ` ${a.n === 1 ? "The decision was" : "The decisions were"} referred to the Upper Tribunal, so ${a.n === 1 ? "it is" : "they are"} not final on ${a.n === 1 ? "this record" : "these records"}.`
    : quoted ? ` The wording on the record is below. Open the ${a.n === 1 ? "record" : "records"} to check whether ${a.n === 1 ? "it still stands" : "they still stand"}.`
    : ` Open ${a.n === 1 ? "the record" : "each one"} to see who it applies to and whether it still stands.`)
    + (kind === "licences" ? " Firms sometimes give up a licence themselves, so check the reason too." : "");
  const all = a.n <= 3 && listed.length === a.n;
  const held = `We hold ${plural(a.n, "record")} for ${firm} that ${a.n === 1 ? "mentions" : "mention"} ${what}${all ? ` (${listed.join("; ")})` : ""}.`;
  // "When was X banned?" takes a ban for granted, so the date comes with the same care as "has X been banned?".
  if (want === "when" && !all && !byValue && listed.length) return `${held} The most recent is ${listed[0].replace(", ", ", dated ")}.${status}`;
  const reason = want === "why" && a.n === 1 ? reasonFor(a.records[0]) : "";
  if (reason) return `${held} According to that record: ${reason}${/not final on this record/.test(reason) ? "" : status}`;
  return held + status;
}

/** Each year side by side, for "more than last year?" and "the trend". */
function byYear(a: Answer, asked: number[]) {
  const found = new Map(a.years.map((year) => [Number(year.label), year]));
  const span = asked.length && asked.length <= 6 ? asked : [...found.keys()].filter((year) => year > 1900);
  const years = [...span].sort((x, y) => x - y).slice(-6);
  if (!years.length) return "None of these records has a date.";
  const now = new Date().getUTCFullYear();
  return years.map((year) => {
    const row = found.get(year);
    return `${year}${year === now ? " so far" : ""}: ${plural(row?.n ?? 0, "record")}${row?.total ? `, ${money(row.total)}` : ""}.`;
  }).join(" ");
}

/** The rating, the lists and the sanctions position, each as the country's own page gives it. */
function aboutPlaces(a: Answer) {
  return (a.context?.places ?? []).map((place) => {
    const rated = place.score === null ? `We publish no risk score for ${place.name}.` : `${place.name} is rated ${place.rating.toLowerCase()} for financial crime risk, at ${place.score.toFixed(1)} out of 10.`;
    return `${rated} ${place.lists.length ? `It is on the ${list(place.lists.map((name) => name.replace(/ list$/, "")))} list${place.lists.length > 1 ? "s" : ""}.` : "It is not on the FATF or EU high-risk lists."} ${place.sanctions}`;
  }).join(" ");
}

/** The types of firm that come up most, and how many records do not say. */
function bySector(a: Answer, byValue: boolean) {
  const all = a.sectors ?? [];
  const unsaid = all.filter((sector) => UNSAID.has(sector.label)).reduce((sum, sector) => sum + sector.n, 0);
  const known = all.filter((sector) => !UNSAID.has(sector.label) && (byValue ? sector.total > 0 : true)).sort((x, y) => (byValue ? y.total - x.total : y.n - x.n)).slice(0, 4);
  if (!known.length) return a.n ? "These records do not say what type of firm was involved." : "";
  const said = `${byValue ? "Highest disclosed totals" : "Most records"}: ${list(known.map((sector) => `${sector.label} (${byValue ? money(sector.total) : sector.n.toLocaleString("en-GB")})`))}.`;
  return unsaid ? `${said} The type of firm is not clear on ${unsaid.toLocaleString("en-GB")} of the ${plural(a.n, "record")}.` : said;
}

/** One plain sentence that answers what was asked, from the records already loaded. */
export function directAnswer(want: Want, a: Answer, options: { firm: string; fines: boolean; byValue: boolean; kind?: Kind; years?: number[] }): string {
  const { firm, fines, byValue } = options;
  const noun = fines ? "fine record" : "enforcement record";
  if ((want === "whether" || want === "when" || want === "why") && firm && isOutcome(options.kind)) return outcomeAnswer(options.kind, a, firm, want, byValue);
  if (want === "country") return aboutPlaces(a);
  if (want === "sectors") return bySector(a, byValue);
  if (want === "years") return byYear(a, options.years ?? []);
  if (want === "whether" && firm)
    return a.n ? `Yes. We hold ${plural(a.n, noun)} for ${firm}${a.priced ? `, with ${money(a.total)} disclosed` : ""}.` : `We hold no matching ${noun}s for ${firm}. That does not prove there have been none.`;
  if (!a.n) return want === "when" && firm ? `We hold no matching ${noun}s for ${firm}, so there is no date to give.` : "";
  if (want === "firms" && !byValue && a.n > 5 && a.names.length > 5 && a.names[0].n === 1) return "Every name here has one record, so none stands out.";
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
    const richest = [...a.names].sort((x, y) => y.total - x.total).find((name) => name.total > 0);
    const top = a.names.filter((name) => (byValue ? name.total > 0 : name.n > 0)).slice(0, 5);
    return top.length ? `${byValue ? "Highest disclosed totals" : "Most records"}: ${list(top.map((name) => `${name.label} (${byValue ? money(name.total) : name.n.toLocaleString("en-GB")})`))}. ${!byValue && richest && richest.label !== top[0].label ? `The highest total is ${money(richest.total)}, ${richest.label}. ` : ""}Names are counted as written on each record.` : "";
  }
  return "";
}

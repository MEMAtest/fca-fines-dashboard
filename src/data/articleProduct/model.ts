/**
 * Everything a Research article page shows, worked out from the article, its brief and the record.
 * Used by the page and by the search-engine version, so both always say the same. NO React imports here.
 */
import { coveredMonth, describeVisual, formatValue, guideCode, monthLabel, visualFor, type VisualSpec } from "../../components/research/articleSeries.js";
import { analysisSeries } from "../analysisSeries.js";
import { articleEvidence as evidence } from "../articleEvidence.js";
import type { ArticleCase, ArticleCountry, ArticleMonth } from "../articleEvidenceTypes.js";
import { countryStudyFor, type ArticleTemplate } from "../articleTemplates.js";
import { getPublicBlogArticles, getPublicYearlyArticles, type BlogArticleMeta, type YearlyArticleMeta } from "../blogArticles.js";
import { getCountryByIso2, countrySlug } from "../countries.js";
import { LARGEST_FCA_FINES_SLUG } from "../topicClusters.js";
import { getFaqsForArticle, getFaqsForYearlyArticle } from "../faqData.js";
import { fcaChartData } from "../fcaChartData.js";
import { REGULATOR_COVERAGE } from "../regulatorCoverage.js";
import { CASE_COUNTS } from "./caseCounts.js";
import { heroArtFor, RESEARCH_ART, type ResearchArt } from "../researchArt.js";
import briefsRaw from "./briefs.json" with { type: "json" };
import caseStudiesRaw from "./caseStudies.json" with { type: "json" };
import { RELATED_ARTICLES } from "./related.js";
import { breakLongParagraphs, sectionsOf, type ArticlePart, type TextSection } from "./sections.js";
import type { ArticleBrief, CaseStudy } from "./types.js";
import { STOCK_HEADINGS, type StockSection } from "./types.js";

export type AnyArticle = BlogArticleMeta | YearlyArticleMeta;
export interface PageLink { label: string; note: string; href: string }
export interface Bar { label: string; value: number; text: string; strong?: boolean }
export interface BarChart { title: string; bars: Bar[]; reading: string; note?: string }

const briefs = briefsRaw as Record<string, ArticleBrief>;
const caseStudies = caseStudiesRaw as unknown as Record<string, CaseStudy>;
/** The day the takeaway, implications and checks were added to every article. */
export const UPDATED = "2026-12-28";

/** "{actions}" and "{years}" in a regulator guide come from the record, so they always match the chart beside them. */
export function briefFor(slug: string): ArticleBrief | null {
  const brief = briefs[slug];
  const count = evidence.counts[guideCode(slug) ?? ""];
  if (!brief || !count) return brief ?? null;
  const [actions, first, last] = count;
  const fill = (text: string) => text.replaceAll("{actions}", actions.toLocaleString("en-GB")).replaceAll("{years}", first === last ? String(first) : `${first}-${last}`);
  return { ...brief, takeaway: fill(brief.takeaway), points: brief.points.map(fill) };
}
export const caseStudyFor = (slug: string): CaseStudy | null => caseStudies[slug] ?? null;

export function formatDay(iso: string): string {
  const day = iso.slice(0, 10);
  const date = new Date(`${day}T12:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(date);
}
const shortDay = (iso: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${iso.slice(0, 10)}T12:00:00Z`));
export { shortDay };

const isYearly = (article: AnyArticle): article is YearlyArticleMeta => article.articleType === "yearly";

export function templateFor(article: AnyArticle): ArticleTemplate {
  if (isYearly(article)) return "yearly";
  if (caseStudies[article.slug]) return "case";
  if (countryStudyFor(article.slug)) return "country";
  if (article.structuredArticle || guideCode(article.slug)) return "guide";
  return coveredMonth(article.slug) ? "monthly" : "analysis";
}

const PILLS: Record<ArticleTemplate, string> = {
  monthly: "Monthly fines review", yearly: "Annual fines review", country: "Country risk analysis",
  case: "Enforcement case study", guide: "Regulator guide", analysis: "",
};

/* ── Charts ─────────────────────────────────────────────────────────────── */

const total = (values: number[]) => values.reduce((sum, value) => sum + value, 0);
const plural = (count: number, one: string, many = `${one}s`) => `${count.toLocaleString("en-GB")} ${count === 1 ? one : many}`;

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const fullMonth = (label: string) => MONTHS.find((month) => label.slice(0, 3) === month.slice(0, 3) && /^[A-Z][a-z]{2}( \d{4})?$/.test(label))?.concat(label.slice(3)) ?? label;
const listOf = (items: string[]) => items.length > 1 ? `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}` : items[0];

/** One or two sentences that say what the main chart shows. Only counts what is in the chart. */
export function readVisual(visual: VisualSpec): string {
  if (visual.form === "tile") return "";
  const say = (value: number) => visual.unit === "pounds" ? formatValue(value, "pounds") : plural(value, visual.unit === "fines" ? "fine" : "action");
  if (visual.form === "ranked") {
    const [a, b] = visual.series[0].values;
    return `${visual.labels[0]} comes first with ${say(a)}${visual.labels[1] ? `, followed by ${visual.labels[1]} with ${say(b)}` : ""}.`;
  }
  // A month that is still running would drag down every comparison, so it is left out of the sentence.
  const running = visual.partial ? visual.labels.length - 1 : -1;
  const span = running > 0 && !visual.highlight.includes(running) ? running : visual.labels.length;
  const labels = visual.labels.slice(0, span).map(fullMonth);
  const [first, second] = visual.series.map((item) => ({ name: item.name, values: item.values.slice(0, span) }));
  const peaks = (values: number[]) => labels.filter((_, index) => values[index] === Math.max(...values));
  if (second) return `${first.name} peaked in ${listOf(peaks(first.values))} at ${say(Math.max(...first.values))}; ${second.name} peaked in ${listOf(peaks(second.values))} at ${say(Math.max(...second.values))}.`;
  const { values } = first;
  const top = Math.max(...values);
  const highest = peaks(values);
  const complete = running > 0 ? "complete " : "";
  if (visual.highlight.length === 1) {
    const at = visual.highlight[0];
    const others = values.filter((_, index) => index !== at);
    if (!others.length) return `${labels[at]} had ${say(values[at])}.`;
    const average = total(others) / others.length;
    const usual = visual.unit === "pounds" ? formatValue(average, "pounds") : average.toFixed(average < 10 ? 1 : 0);
    const rank = values[at] < top ? ` The highest was ${say(top)}, in ${listOf(highest)}.`
      : highest.length > 1 ? ` That was the joint highest, level with ${listOf(highest.filter((label) => label !== labels[at]))}.`
      : " That was the highest shown.";
    return `${labels[at]} had ${say(values[at])}. The other ${others.length === 1 ? `${complete}month shown had` : `${others.length} ${complete}months shown averaged`} ${usual}.${rank}`;
  }
  const last = labels.length - 1;
  if (top === values[last] && highest.length === 1) return `${labels[last]} is the highest point shown, at ${say(top)}. The chart starts at ${say(values[0])} in ${labels[0]}.`;
  const latest = running > 0 ? `complete month, ${labels[last]},` : labels[last] === evidence.updated.slice(0, 4) ? `year, ${labels[last]} so far,` : `shown, ${labels[last]},`;
  return `The highest point is ${say(top)}, in ${listOf(highest)}. The latest ${latest} stands at ${say(values[last])}.`;
}

function chart(title: string, rows: Array<[string, number]>, unit: "action" | "fine" | "pounds", reading: string, note?: string, strong?: string): BarChart {
  return { title, reading, note, bars: rows.map(([label, value]) => ({ label, value, text: unit === "pounds" ? formatValue(value, "pounds") : value.toLocaleString("en-GB"), strong: label === strong })) };
}

const BANDS = ["Under £100k", "£100k to £1m", "£1m to £10m", "£10m and over"];

/** How the month looked across every regulator we cover. */
function monthCharts(key: string, month: ArticleMonth, focus: string | null): BarChart[] {
  const label = monthLabel(key);
  const soFar = key === evidence.updated.slice(0, 7) ? " so far" : "";
  const regulators = [...month.regulators];
  const fca = (analysisSeries.fcaMonths as Record<string, number[]>)[key.slice(0, 4)]?.[Number(key.slice(5)) - 1];
  if (focus === "FCA" && fca && !regulators.some(([code]) => code === "FCA")) regulators.push(["FCA", fca]);
  // On an FCA page these charts cover more than the FCA, so their titles say so.
  const everyone = focus ? ", all regulators" : "";
  const [[lead, leadCount]] = regulators;
  const name = REGULATOR_COVERAGE[lead]?.country;
  const small = month.priced ? Math.round((month.bands[0] / month.priced) * 100) : 0;
  const charts = [
    chart(`Most active regulators, ${label}${soFar}`, regulators, "action",
      `${lead}${name ? ` (${name})` : ""} published the most, with ${leadCount} of the ${month.actions} actions on our record${focus === "FCA" && fca !== undefined ? `. The FCA published ${fca || "none"}` : ""}.`,
      "Regulators publish in different ways. Some list every small penalty, so a high count is not the same as tougher enforcement.", focus ?? undefined),
  ];
  if (month.priced >= 10) charts.push(chart(`Penalties by size, ${label}${soFar}${everyone}`, BANDS.map((band, index) => [band, month.bands[index]]), "action",
    `${small}% of the ${month.priced} penalties with a published amount were under £100,000${month.bands[3] ? `. ${plural(month.bands[3], "penalty was", "penalties were")} £10 million or more` : ""}.`,
    month.priced < month.actions ? `The other ${plural(month.actions - month.priced, "action")} had no amount we could confirm, so they are left out of this chart.` : undefined));
  if (month.themes.length > 1) charts.push(chart(`Main subjects, ${label}${soFar}${everyone}`, month.themes, "action",
    `${month.themes[0][0]} was the most common subject, in ${plural(month.themes[0][1], "action")}.`,
    `${month.noTheme ? `${plural(month.noTheme, "action does", "actions do")} not name a subject. ` : ""}One action can cover more than one subject.`));
  return charts;
}

const SUBJECTS: Record<string, string> = {
  AML: "Money laundering controls", Principles: "Principles for Businesses", Investment: "Investment business", Reporting: "Reporting to regulators",
  "Systems & Controls": "Systems and controls", "Market Abuse": "Market abuse", "Client Money": "Client money", "Consumer Protection": "Consumer protection",
};
const subject = (code: string) => SUBJECTS[code] ?? code;

function yearCharts(year: number): BarChart[] {
  const data = (fcaChartData.yearly as Record<string, { totalAmount: number; totalFines: number; breachData: Array<{ category: string; amount: number; count: number }> }>)[String(year)];
  if (!data) return [];
  const { years, amounts } = analysisSeries.fcaFines;
  const at = years.indexOf(year);
  const rank = [...amounts].sort((a, b) => b - a).indexOf(amounts[at]) + 1;
  const themes = data.breachData.filter((row) => row.category !== "Not classified").slice(0, 6);
  const untagged = data.breachData.find((row) => row.category === "Not classified");
  const rest = untagged && untagged.count > 0
    ? ` A further ${formatValue(untagged.amount, "pounds")} across ${plural(untagged.count, "fine")} has no theme in our record and is not shown.` : "";
  return [
    chart("What the fines were for, by value", themes.map((row) => [subject(row.category), row.amount]), "pounds",
      themes[0] ? `${subject(themes[0].category)} made up the largest ${rest ? "tagged " : ""}share, at ${formatValue(themes[0].amount, "pounds")} across ${plural(themes[0].count, "fine")}.${rest}` : ""),
    chart("Total FCA fines, year by year", years.map((value, index) => [String(value), amounts[index]]), "pounds",
      `${year} ranks ${rank} of ${years.length} full years by value. The FCA fined ${formatValue(data.totalAmount, "pounds")} across ${plural(data.totalFines, "fine")}.`, undefined, String(year)),
  ].filter((item) => item.bars.length);
}

/* ── Cases ──────────────────────────────────────────────────────────────── */

export interface CaseTable { title: string; note: string; items: ArticleCase[]; amountLabel?: string }

/** Regulators whose record needs its own words: what the amounts are, what the dates mean, or what is missing. */
const GUIDE_TABLES: Record<string, { title?: string; note: string; amountLabel?: string }> = {
  ASIC: { title: "ASIC penalties on our record", note: "Our ASIC record is mostly infringement notices and undertakings. The larger court penalties described in this article are not in it." },
  TWFSC: { title: "Taiwan FSC penalties on our record", note: "Our record does not yet hold the NT$22 million Bank of Taiwan fine described in this article." },
  OSC: { title: "The largest unpaid OSC sanctions on our record", note: "These are amounts still owed under past orders, and can include money to be handed back and costs.", amountLabel: "Amount owed" },
  SESC: { title: "The largest penalties recommended by the SESC, on our record", note: "The SESC recommends a penalty and the Financial Services Agency decides. Dates are those of the recommendation. Cases where the notice names nobody are left out.", amountLabel: "Penalty recommended" },
  CNBV: { note: "Each row is one fine. The totals given in this article add together several fines on the same firm." },
  FSCA: { note: "Dates are those in the FSCA's register, which can differ by a few days from the date of the decision." },
  FMANZ: { note: "Most dates are when the FMA published its case page, which can be some time after the court's decision." },
};
const FROM_RECORD = "Taken from our enforcement record. Each name opens our page or search for the case, and each notice opens the regulator's own document or register.";
const { fca, themes } = evidence;

const CASES_BY_SLUG: Record<string, [string, ArticleCase[]]> = {
  "20-biggest-fca-fines-of-all-time": ["The 20 largest FCA fines", fca.largest],
  "fca-fines-2025-complete-list": ["The largest FCA fines of 2025", fca.years["2025"]],
  "fca-aml-fines-anti-money-laundering": ["The largest FCA anti-money laundering fines", fca.aml],
  "fca-fines-banks-complete-list": ["The largest FCA fines on banks", fca.banks],
  "fca-enforcement-trends-2013-2025": ["The largest FCA fines since 2013", fca.largest.slice(0, 8)],
  "fca-final-notices-explained": ["Large fines with a published notice", fca.largest.slice(0, 6)],
  "fca-fines-database-how-to-search": ["Cases to practise with", fca.largest.slice(0, 6)],
  "senior-managers-regime-fca-fines": ["The largest FCA fines on individuals", fca.people.slice(0, 8)],
  "fca-fines-individuals-personal-accountability": ["The largest FCA fines on individuals", fca.people],
  "fca-fines-insurance-sector": ["The largest FCA fines on insurance firms", fca.insurance],
  "fca-enforcement-outlook-february-2026": ["FCA fines of 2025, the year before this outlook", fca.years["2025"]],
  "consumer-duty-three-years-enforcement": ["Recent FCA fines on how customers were treated", fca.conduct],
  "wealth-managers-consumer-duty-enforcement": ["Recent FCA fines on how customers were treated", fca.conduct],
  "payments-firms-fca-aml-enforcement": ["Recent anti-money laundering cases", themes.AML],
  "global-aml-enforcement-comparison-2026": ["Recent anti-money laundering cases", themes.AML],
  "state-of-global-aml-enforcement-h1-2026": ["Large anti-money laundering cases since January 2025", themes.AML],
  "sanctions-enforcement-ofsi-ofac-eu": ["The largest OFAC and OFSI penalties on record", themes.SANCTIONS],
  "dora-enforcement-18-months": ["Penalties that involved cyber or operational resilience", themes.CYBER],
  "fca-fines-enforcement-guide": ["The largest FCA fines", fca.largest.slice(0, 8)],
};

const SOURCE_FACTS = /record date: (\d{4}-\d{2}-\d{2})\.(?: Verified penalty amount: ([A-Z]{3}) ([\d.]+)\.)?/;
const MARKS: Record<string, string> = { GBP: "£", EUR: "€", USD: "$" };

/** Source titles that carry page furniture, or a name our record has since changed. */
const GONE = /bafin\.de\/EN\/Aufsicht\/BoersenMaerkte\/Massnahmen/;
const RECORD_NAMES: Record<string, string> = { "Neil Sedgwick Dwane": "Neil Dwane", "Ytane Mamou and Elie Houri": "Ytane Mamou" };
const recordName = (name: string) => RECORD_NAMES[name] ?? name;

/** The cases an article was written from, when it kept a list of them. */
function citedCases(article: BlogArticleMeta): ArticleCase[] {
  if (article.revisionManifest) return article.revisionManifest.sources.flatMap(({ name, date, regulator, url, amount, currency, record }) => name && date ? [{
    name, regulator, date, gbp: 0, notice: url, penalty: amount && currency ? `${MARKS[currency] ?? `${currency} `}${amount.toLocaleString("en-GB")}` : "",
    href: `/search?${record ? `q=${encodeURIComponent(record)}&` : ""}regulator=${encodeURIComponent(regulator)}`,
  }] : []).sort((a, b) => b.date.localeCompare(a.date));
  return (article.editorialManifest?.sources ?? []).filter((source) => source.official).flatMap((source) => {
    const name = source.title.match(/ action concerning (.+)$/)?.[1].replace(/^Aktuelles & Presse - /, "");
    const facts = source.excerpt?.match(SOURCE_FACTS);
    if (!name || !facts) return [];
    const [, date, currency, amount] = facts;
    const value = Number(amount);
    return [{
      name, regulator: source.publisher, date, gbp: 0, notice: GONE.test(source.url) ? "" : source.url,
      penalty: currency && value > 0 ? `${MARKS[currency] ?? `${currency} `}${value.toLocaleString("en-GB")}` : "",
      href: /^Hearing adjourned/.test(name) ? `/search?regulator=${encodeURIComponent(source.publisher)}` : `/search?q=${encodeURIComponent(recordName(name))}&regulator=${encodeURIComponent(source.publisher)}`,
    }];
  }).sort((a, b) => b.date.localeCompare(a.date));
}

function casesFor(article: AnyArticle, template: ArticleTemplate): CaseTable | null {
  const table = (title: string, items: ArticleCase[] | undefined, note = FROM_RECORD) => items?.length ? { title, note, items } : null;
  if (isYearly(article)) return table(`The largest FCA fines of ${article.year}`, fca.years[String(article.year)]);
  const cited = citedCases(article);
  if (cited.length) return table("The cases behind this article", cited, "These are the official records the article was written from. Amounts are shown only where the regulator's notice confirms them.");
  const code = guideCode(article.slug);
  if (template === "guide" && code) {
    const own = GUIDE_TABLES[code];
    const found = table(own?.title ?? `The largest ${code} penalties on our record`, evidence.regulators[code], `${own ? `${own.note} ` : ""}${FROM_RECORD} Cases where we hold no confirmed amount are left out, so a larger penalty may be missing.`);
    return found && own?.amountLabel ? { ...found, amountLabel: own.amountLabel } : found;
  }
  const month = coveredMonth(article.slug);
  if (month && article.slug.startsWith("fca-fines")) return table(`FCA cases in ${monthLabel(month)}`, evidence.months[month]?.fca, `${FROM_RECORD} The list includes court outcomes and cancellations as well as fines.`);
  const own = CASES_BY_SLUG[article.slug];
  return own ? table(own[0], own[1]) : null;
}

/* ── Links ──────────────────────────────────────────────────────────────── */

/** People search for a regulator's fines, notices and actions in these words, so the links use them in turn. */
function profileLabel(code: string, slug: string): string {
  const hash = [...slug].reduce((value, letter) => (value * 31 + letter.charCodeAt(0)) % 1_000_003, 0);
  return [`${code} fines and enforcement actions`, `${code} enforcement notices and penalties`, `${code} fines database`][hash % 3];
}

function explore(article: AnyArticle, template: ArticleTemplate, study: CaseStudy | null, cases: ArticleCase[]): PageLink[] {
  const { slug } = article;
  const links = new Map<string, PageLink>();
  const add = (href: string, label: string, note: string) => { if (!links.has(href)) links.set(href, { href, label, note }); };
  const regulator = (code: string) => {
    const coverage = REGULATOR_COVERAGE[code];
    if (!coverage) return;
    add(`/regulators/${code.toLowerCase()}`, profileLabel(code, slug), "Regulator profile: every case, total and trend we hold");
    const country = coverage.countryCode ? getCountryByIso2(coverage.countryCode) : undefined;
    if (country) add(`/countries/${countrySlug(country)}`, `${country.name} country risk report`, "Rating, drivers and regulators");
  };
  if (study) regulator(study.regulator);
  const code = guideCode(slug);
  if (code) { regulator(code); add(`/fines?regulator=${code}`, `${code} fines`, "Filter and compare in the fines database"); }
  for (const [name, codes] of [["fca-vs-sec", ["FCA", "SEC"]], ["bafin-vs-fca", ["BaFin", "FCA"]], ["ofsi-ofac", ["OFAC", "OFSI"]]] as Array<[string, string[]]>) if (slug.includes(name)) codes.forEach(regulator);
  for (const country of countriesFor(slug)) add(`/countries/${country.slug}`, `${country.name} country risk report`, `Rated ${country.score.toFixed(1)} out of 10`);
  if (template === "country") {
    add("/countries/fatf-grey-list", "FATF grey list tracker", "Who is on the list and what changed");
    add("/countries/methodology", "How countries are scored", "Sources, weights and limits");
  }
  if (/law-vs-practice|thresholds-by-country|how-to-use-regactions/.test(slug)) {
    add("/countries", "Country risk ratings", "Every country, scored out of 10 with reasons");
    add("/countries/rules", "UK, EU, French and US rules", "What each law asks because of a country");
    add("/watchlist", "Country watchlist", "One email when a country changes");
    add("/countries/methodology", "How countries are scored", "Sources, weights and limits");
  }
  if (template === "yearly" || /^fca-|-fca-|monzo/.test(slug)) {
    regulator("FCA");
    const covered = coveredMonth(slug);
    if (isYearly(article)) add(`/years/${article.year}`, `All FCA fines in ${article.year}`, "Every fine, firm by firm");
    else if (covered?.startsWith("2026")) add("/topics/fca-fines-2026", "FCA fines in 2026", "Month by month");
    add(`/topics/${LARGEST_FCA_FINES_SLUG}`, "Largest FCA fines ranked", "Every large fine, with its notice");
  }
  if (/aml|money-laundering|kyc|monzo|payments/.test(slug)) add("/topics/aml-enforcement", "Anti-money laundering cases", "Cases and research in one place");
  if (/consumer|wealth/.test(slug)) add("/topics/consumer-duty-enforcement", "Consumer Duty cases", "Cases and research in one place");
  if (/market-abuse/.test(slug)) add("/topics/market-abuse-enforcement", "Market abuse cases", "Cases and research in one place");
  if (/cyber|dora/.test(slug)) add("/topics/cyber-operational-resilience", "Cyber and resilience cases", "Cases and research in one place");
  if (/sanctions/.test(slug)) add("/regulators/ofac", profileLabel("OFAC", slug), "Regulator profile: every case, total and trend we hold");
  // Roundups cover many regulators: point at the ones that appear most.
  const seen = cases.reduce((counts, item) => counts.set(item.regulator, (counts.get(item.regulator) ?? 0) + 1), new Map<string, number>());
  if (links.size < 4) for (const [code] of [...seen].sort((a, b) => b[1] - a[1]).slice(0, 3)) if (REGULATOR_COVERAGE[code]) add(`/regulators/${code.toLowerCase()}`, profileLabel(code, slug), "Regulator profile: every case, total and trend we hold");
  add("/fines", "Fines database", "Search every regulator we cover");
  add("/board-pack", "Board pack", "Turn cases like these into a paper for your board");
  add("/regulators", "Regulator profiles", "Records, trends and links for each regulator");
  return [...links.values()].slice(0, 6);
}

const published = [...getPublicBlogArticles(), ...getPublicYearlyArticles()] as AnyArticle[];

function relatedTo(article: AnyArticle): AnyArticle[] {
  const { slug } = article;
  const month = coveredMonth(slug);
  const near = (other: AnyArticle) => {
    if (isYearly(article)) return isYearly(other) ? Math.abs(other.year - article.year) : 50;
    const otherMonth = coveredMonth(other.slug);
    if (month && otherMonth && slug.split("-")[0] === other.slug.split("-")[0]) return Math.abs(Date.parse(`${month}-01`) - Date.parse(`${otherMonth}-01`)) / 2.6e9;
    if (guideCode(slug) && guideCode(other.slug)) {
      const [a, b] = [guideCode(slug)!, guideCode(other.slug)!].map((code) => getCountryByIso2(REGULATOR_COVERAGE[code]?.countryCode ?? "")?.region);
      return a && a === b ? 10 : 40;
    }
    return heroArtFor(other.slug) === heroArtFor(slug) ? 20 : other.category === article.category ? 30 : 60;
  };
  const chosen = (RELATED_ARTICLES[slug] ?? []).map((item) => published.find((other) => other.slug === item)).filter((item): item is AnyArticle => Boolean(item));
  const rest = published.filter((other) => other.slug !== slug && !chosen.includes(other))
    .map((other) => ({ other, score: near(other) }))
    .sort((a, b) => a.score - b.score || b.other.dateISO.localeCompare(a.other.dateISO) || a.other.slug.localeCompare(b.other.slug));
  return [...chosen, ...rest.map((item) => item.other)].slice(0, 3);
}

const countriesFor = (slug: string): Array<ArticleCountry & { iso2: string }> =>
  (countryStudyFor(slug)?.countries ?? []).flatMap((iso2) => evidence.countries[iso2] ? [{ iso2, ...evidence.countries[iso2] }] : []);

/* ── The page ───────────────────────────────────────────────────────────── */

function structuredSections(article: BlogArticleMeta): TextSection[] {
  const guide = article.structuredArticle!;
  const list = (items: string[]) => items.map((item) => `- ${item}`).join("\n");
  return [
    { part: "evidence", heading: null, text: [guide.introduction, ...guide.executiveSummary].join("\n\n") },
    ...guide.sections.map((section) => ({ part: "evidence" as ArticlePart, heading: section.heading, text: [section.intro, ...(section.paragraphs ?? []), section.bullets?.length ? list(section.bullets) : ""].filter(Boolean).join("\n\n") })),
    { part: "evidence", heading: "What to look for in the cases", text: list(guide.signals.map((signal) => `**${signal.title}.** ${signal.detail}`)) },
    { part: "why", heading: "What a compliance team should take from this", text: list(guide.takeaways) },
    { part: "consider", heading: "Questions for compliance leaders", text: list(guide.boardQuestions) },
  ];
}

const yearlySections = (article: YearlyArticleMeta): TextSection[] => [
  { part: "evidence", heading: null, text: article.executiveSummary },
  ...(article.extraSections ?? []).map((section) => ({ part: "evidence" as const, ...section })),
  { part: "evidence", heading: `Main themes of ${article.year}`, text: article.keyEnforcementThemes.map((theme) => `- ${theme}`).join("\n") },
  { part: "why", heading: "The regulatory background", text: article.regulatoryContext },
  { part: "why", heading: "Our reading of the year", text: article.professionalInsight },
  { part: "why", heading: article.lookingAheadHeading ?? "What followed", text: article.lookingAhead },
];

/** Known faults in a regulator's record that a reader needs beside its counts. Remove a note once the record is fixed. */
const COUNT_NOTES: Record<string, string> = {
};

/** The brief says what a stock section found; every other heading is the article's own. */
function ownHeading(slug: string, heading: string | null) {
  const stock = (Object.keys(STOCK_HEADINGS) as StockSection[]).find((key) => STOCK_HEADINGS[key] === heading);
  return (stock && briefFor(slug)?.sections?.[stock]) || heading;
}

export function buildArticleModel(article: AnyArticle) {
  const { slug } = article;
  const template = templateFor(article);
  const yearly = isYearly(article);
  const study = caseStudyFor(slug);
  const sections = yearly ? yearlySections(article) : article.structuredArticle ? structuredSections(article) : sectionsOf(article.content, article.title)
    .map((section) => ({ ...section, heading: ownHeading(slug, section.heading), text: breakLongParagraphs(section.text) }));
  const part = (name: ArticlePart) => sections.filter((section) => section.part === name && section.text);
  const month = coveredMonth(slug);
  const monthData = month ? evidence.months[month] : undefined;
  const visual = visualFor({ slug, category: article.category, dateISO: article.dateISO });
  const cases = casesFor(article, template);
  const brief = briefFor(slug);
  // Sources with a name are already listed as the cases behind the article.
  const revised = (article.revisionManifest?.sources ?? []).filter((source) => !source.name);
  const ownSources: PageLink[] = countryStudyFor(slug)?.sources ?? (study
    ? [{ label: `${study.regulator} Final Notice: ${study.firm}`, note: "The full decision", href: study.noticeUrl }, { label: `${study.regulator} press release`, note: "The announcement", href: study.pressUrl }]
    : article.structuredArticle ? article.structuredArticle.sourceLinks.map((link) => ({ label: link.label, note: link.description, href: link.url }))
      : revised.map((source) => ({ label: source.title || `${source.regulator} official notice`, note: `${source.regulator} official material`, href: source.url })));
  const seen = new Set<string>();
  const sources = [...ownSources, ...(brief?.sources ?? [])].filter((source) => !seen.has(source.href) && seen.add(source.href));
  const faqs = article.structuredArticle
    ? article.structuredArticle.faqs.map((faq, index) => ({ id: `faq-${index + 1}`, question: faq.question, answer: faq.answer }))
    : (yearly ? getFaqsForYearlyArticle(article.year) : getFaqsForArticle(slug)).map((faq) => ({ id: faq.slug, question: faq.question, answer: faq.answer }));
  const year = yearly ? (fcaChartData.yearly as Record<string, { totalAmount: number; totalFines: number; avgFine: number; largestFine: { amount: number; firm: string } }>)[String(article.year)] : null;
  const updated = [article.dateModified ?? "", brief ? UPDATED : "", article.dateISO].sort().reverse()[0];
  const art: ResearchArt = template === "country" ? RESEARCH_ART.payments : template === "case" ? RESEARCH_ART.controls : heroArtFor(slug);
  const words = [article.excerpt, ...sections.map((section) => section.text), brief ? JSON.stringify(brief) : ""].join(" ").split(/\s+/).length;
  return {
    slug, template, title: article.title, seoTitle: article.seoTitle, dek: article.excerpt, keywords: article.keywords, art,
    pill: PILLS[template] || article.category,
    published: article.dateISO, updated, reviewed: brief?.reviewed ?? null, readMinutes: Math.max(3, Math.round(words / 220)),
    brief: brief ?? { takeaway: article.excerpt, points: [], why: null, consider: [], headings: { evidence: "What the record shows", why: "Why it matters", consider: "What firms should consider" } },
    findings: part("findings"), evidence: part("evidence"), why: part("why"), consider: part("consider"), data: part("data"),
    faqText: part("faq"), sourceText: part("sources"),
    visual, visualReading: readVisual(visual), visualWords: describeVisual(visual),
    recordDate: analysisSeries.updated,
    countNote: COUNT_NOTES[slug] ?? null,
    charts: yearly ? yearCharts(article.year) : month && monthData ? monthCharts(month, monthData, slug.startsWith("fca-") ? "FCA" : null) : CASE_COUNTS[slug] ?? [],
    metrics: article.structuredArticle?.metrics.filter((metric) => !/currency/i.test(metric.label)).map((metric) => ({ label: metric.label, value: metric.value, note: metric.note ?? "" })) ?? (year ? [
      { label: "Total fines", value: formatValue(year.totalAmount, "pounds"), note: "" },
      { label: "Number of fines", value: String(year.totalFines), note: "" },
      { label: "Average fine", value: formatValue(year.avgFine, "pounds"), note: "" },
      { label: "Largest fine", value: formatValue(year.largestFine.amount, "pounds"), note: year.largestFine.firm },
    ] : []),
    cases, sources, faqs, study, countries: countriesFor(slug), countryAverage: evidence.countryAverage,
    explore: explore(article, template, study, cases?.items ?? []),
    related: relatedTo(article),
  };
}

export type ArticleModel = ReturnType<typeof buildArticleModel>;

const SITE = "https://regactions.com";

/** One Article record for search engines and AI assistants, from the same model as the page. */
export function articleSchema(model: ArticleModel, image: string) {
  const official = [...model.sources.map((source) => source.href), ...(model.cases?.items.map((item) => item.notice) ?? [])].filter((url) => /^https?:/.test(url));
  const organisation = { "@type": "Organization", name: "RegActions", url: SITE, description: "Regulatory enforcement intelligence platform" };
  return {
    "@context": "https://schema.org", "@type": "Article",
    headline: model.title, alternativeHeadline: model.seoTitle, description: model.dek, abstract: model.brief.takeaway,
    datePublished: model.published, dateModified: model.updated, inLanguage: "en-GB", isAccessibleForFree: true,
    articleSection: model.pill, keywords: model.keywords.join(", "),
    author: organisation,
    publisher: { "@type": "Organization", name: "RegActions", logo: { "@type": "ImageObject", url: `${SITE}/regactions-mark.png` } },
    mainEntityOfPage: { "@type": "WebPage", "@id": `${SITE}/blog/${model.slug}`, ...(model.reviewed ? { lastReviewed: model.reviewed } : {}) },
    speakable: { "@type": "SpeakableSpecification", cssSelector: [".ap-takeaway__lead", ".ap-points"] },
    ...(official.length ? { citation: [...new Set(official)].slice(0, 12).map((url) => ({ "@type": "CreativeWork", url })) } : {}),
    ...(model.study ? { about: [{ "@type": "Organization", name: model.study.firm }] } : {}),
    ...(model.countries.length ? { about: model.countries.map((country) => ({ "@type": "Country", name: country.name })) } : {}),
    image: { "@type": "ImageObject", url: image, width: 1200, height: 630, caption: model.title },
  };
}

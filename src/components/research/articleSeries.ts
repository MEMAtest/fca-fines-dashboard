/** Picks the real series that goes with each article. Never a made-up shape: no series means no chart. */
import { analysisSeries as data } from "../../data/analysisSeries.js";

export interface ArticleRef {
  slug: string;
  category: string;
  dateISO: string;
}

export type VisualForm = "columns" | "area" | "ranked" | "stacked" | "tile";
export type VisualUnit = "actions" | "fines" | "pounds";

export interface VisualSpec {
  form: VisualForm;
  /** Plain words for what the picture shows. */
  title: string;
  labels: string[];
  series: Array<{ name: string; values: number[] }>;
  highlight: number[];
  unit: VisualUnit;
  /** Said beside a chart whose last month is still running. */
  partial?: string;
}

export const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTH_NAMES = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
/** The year that general charts show. It stays on the old year until the new one has three months to draw. */
const NOW = data.thisYear;
const TILE: VisualSpec = { form: "tile", title: "", labels: [], series: [], highlight: [], unit: "actions" };

export const monthLabel = (month: string) => `${MONTH_SHORT[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;

function spec(form: VisualForm, title: string, labels: string[], series: VisualSpec["series"] | number[], unit: VisualUnit = "actions", highlight: number[] = []): VisualSpec {
  const list = typeof series[0] === "number" ? [{ name: "", values: series as number[] }] : series as VisualSpec["series"];
  if (!list.length || list.every((item) => item.values.every((value) => !value))) return TILE;
  return { form, title, labels, series: list, highlight, unit };
}

const yearLabels = data.years.map(String);
const fineYears = data.fcaFines.years.map(String);

/** Yearly actions, starting where the record starts: earlier blanks are missing data, not nil years. */
function perYear(form: VisualForm, title: string, values: number[]): VisualSpec {
  const first = Math.max(0, values.findIndex((value) => value > 0));
  return spec(form, title, yearLabels.slice(first), values.slice(first));
}

/** Months of one year: all twelve once it is over, or up to the month we have reached. */
function monthsOf(year: number, form: VisualForm, title: string, values: number[] = [], highlight: number[] = []): VisualSpec {
  if (year < Number(data.updated.slice(0, 4))) return spec(form, title, MONTH_SHORT, values, "actions", highlight);
  const length = Number(data.updated.slice(5, 7));
  const visual = spec(form, title, MONTH_SHORT.slice(0, length), values.slice(0, length), "actions", highlight);
  const day = Number(data.updated.slice(8, 10));
  const lastDay = new Date(Date.UTC(year, length, 0)).getUTCDate();
  return day < lastDay && visual.form !== "tile" ? { ...visual, partial: `${MONTH_SHORT[length - 1]} so far` } : visual;
}

function fcaMonths(year: number, highlight: number[] = [], form: VisualForm = "columns"): VisualSpec {
  const values = data.fcaMonths[String(year)];
  return values ? monthsOf(year, form, `FCA actions by month, ${year}`, values, highlight) : TILE;
}

function fineMonths(year: number): VisualSpec {
  const index = data.fcaFines.years.indexOf(year);
  if (index < 0) return TILE;
  return spec("columns", `Number of FCA fines by month, ${year}`, MONTH_SHORT, data.fcaFines.monthCounts[index], "fines");
}

/** The five busiest regulators in one month. */
function busiestIn(year: number, month: number): VisualSpec {
  const rows = data.topByMonth[String(year)]?.[month] ?? [];
  return spec("ranked", `Most active regulators, ${MONTH_SHORT[month]} ${year}`, rows.map(([code]) => code), rows.map(([, count]) => count));
}

function acrossRegulators(year: number, month: number, form: VisualForm): VisualSpec {
  const values = data.allMonths[String(year)];
  return values ? monthsOf(year, form, `Actions across all regulators, ${year}`, values, [month]) : TILE;
}

function compare(a: string, b: string): VisualSpec {
  const years = data.regulatorYears as Record<string, number[]>;
  if (!years[a] || !years[b]) return TILE;
  const first = Math.max(years[a].findIndex((value) => value > 0), years[b].findIndex((value) => value > 0), 0);
  return spec("columns", `${a} and ${b} actions by year`, yearLabels.slice(first), [
    { name: a, values: years[a].slice(first) },
    { name: b, values: years[b].slice(first) },
  ]);
}

function guide(code: string, form: VisualForm): VisualSpec {
  const values = (data.regulatorYears as Record<string, number[]>)[code];
  if (!values) return TILE;
  // With only a year or two on record, the months say more.
  if (values.filter((value) => value > 0).length < 3) {
    return monthsOf(NOW, "columns", `${code} actions by month, ${NOW}`, (data.regulatorMonths as Record<string, number[]>)[code]);
  }
  return perYear(form, `${code} actions by year`, values);
}

/** Thursday decides which month an ISO week belongs to. */
function monthOfWeek(year: number, week: number): number {
  const jan4 = Date.UTC(year, 0, 4);
  const monday = jan4 - ((new Date(jan4).getUTCDay() + 6) % 7) * 86_400_000;
  return new Date(monday + ((week - 1) * 7 + 3) * 86_400_000).getUTCMonth();
}

const pounds = (title: string, values: number[], form: VisualForm = "columns") => spec(form, title, fineYears, values, "pounds");
const subject = (code: string) => (data.subjectYears as Record<string, number[]>)[code] ?? [];

const BY_SLUG: Record<string, () => VisualSpec> = {
  "20-biggest-fca-fines-of-all-time": () => spec("ranked", "The five largest FCA fines", data.fcaFines.largest.map(([firm]) => firm), data.fcaFines.largest.map(([, amount]) => amount), "pounds"),
  "fca-fines-2025-complete-list": () => fineMonths(2025),
  "fca-fines-database-how-to-search": () => spec("columns", "Number of FCA fines by year", fineYears, data.fcaFines.counts, "fines"),
  "fca-aml-fines-anti-money-laundering": () => pounds("FCA anti-money laundering fines in pounds by year", data.fcaFines.aml),
  "fca-fines-banks-complete-list": () => spec("ranked", "Banking groups with the most FCA fines, in pounds", data.fcaFines.banks.map(([bank]) => bank), data.fcaFines.banks.map(([, amount]) => amount), "pounds"),
  "fca-enforcement-trends-2013-2025": () => {
    const end = data.fcaFines.years.indexOf(2025) + 1;
    return spec("area", "FCA fines in pounds by year", fineYears.slice(0, end), data.fcaFines.amounts.slice(0, end), "pounds");
  },
  "fca-final-notices-explained": () => spec("area", "Number of FCA fines by year", fineYears, data.fcaFines.counts, "fines"),
  "senior-managers-regime-fca-fines": () => spec("columns", "FCA fines on individuals by year", fineYears, data.fcaFines.people, "fines"),
  "fca-enforcement-outlook-february-2026": () => fcaMonths(2025, [], "area"),
  "fca-fines-individuals-personal-accountability": () => spec("stacked", "FCA fines on individuals and on firms", fineYears, [
    { name: "Individuals", values: data.fcaFines.people },
    { name: "Firms", values: data.fcaFines.firms },
  ], "fines"),
  "consumer-duty-three-years-enforcement": () => perYear("columns", "FCA actions on customers and conduct, by year", data.fcaCustomerYears),
  "wealth-managers-consumer-duty-enforcement": () => monthsOf(NOW, "area", `FCA actions on customers and conduct, ${NOW}`, data.fcaCustomerMonths),
  "fca-fines-insurance-sector": () => pounds("FCA fines on insurers in pounds by year", data.fcaFines.insurance),
  "payments-firms-fca-aml-enforcement": () => perYear("area", "Anti-money laundering actions by year, all regulators", subject("AML")),
  "payment-firm-fines": () => perYear("columns", "Anti-money laundering actions by year, all regulators", subject("AML")),
  "fca-vs-sec-enforcement-differences": () => compare("FCA", "SEC"),
  "bafin-vs-fca-uk-german-firms": () => compare("FCA", "BaFin"),
  "dora-enforcement-18-months": () => perYear("columns", "Cyber and resilience actions by year", subject("CYBER")),
  "cyber-operational-resilience-enforcement": () => perYear("area", "Cyber and resilience actions by year", subject("CYBER")),
  "sanctions-enforcement-ofsi-ofac-eu": () => monthsOf(NOW, "columns", `OFAC actions by month, ${NOW}`, data.regulatorMonths.OFAC ?? []),
  "sanctions-compliance-enforcement": () => monthsOf(NOW, "area", `OFAC actions by month, ${NOW}`, data.regulatorMonths.OFAC ?? []),
  "crypto-firms-global-enforcement-mica-fca-mas": () => perYear("columns", "Crypto actions by year, all regulators", subject("CRYPTO")),
  "market-abuse-insider-dealing-analysis": () => perYear("area", "Market abuse actions by year, all regulators", subject("MARKET_ABUSE")),
  "consumer-protection-conduct-risk": () => perYear("columns", "Conduct actions by year, all regulators", subject("CONDUCT")),
  "aml-kyc-enforcement-trends": () => monthsOf(NOW, "area", `Anti-money laundering actions by month, ${NOW}`, data.amlMonths[String(NOW)]),
  "board-guide-aml-controls": () => {
    const aml = data.movement.subjects.find((item) => item.code === "AML");
    if (!aml) return TILE;
    const [from] = data.movement.prior;
    const [year, month] = from.split("-").map(Number);
    const labels = aml.months.map((_, index) => monthLabel(new Date(Date.UTC(year, month - 1 + index, 1)).toISOString().slice(0, 7)));
    return spec("columns", "Anti-money laundering actions, last 12 full months", labels, aml.months);
  },
  "state-of-global-aml-enforcement-h1-2026": () => monthsOf(2026, "columns", "Anti-money laundering actions by month, 2026", data.amlMonths["2026"], [0, 1, 2, 3, 4, 5]),
  "state-of-global-enforcement-q3-2026": () => monthsOf(2026, "columns", "Actions across all regulators, 2026", data.allMonths["2026"], [6, 7, 8]),
};

const GUIDE_CODES = Object.keys(data.regulatorYears);

export function guideCode(slug: string): string | null {
  const prefix = slug.match(/^([a-z]+)-fines-enforcement-guide$/)?.[1];
  return prefix ? GUIDE_CODES.find((code) => code.toLowerCase() === prefix) ?? null : null;
}

/** The month a monthly article covers, as "2026-11", or null. */
export function coveredMonth(slug: string): string | null {
  const match = slug.match(/^(?:fca-fines|regulatory-roundup)-([a-z]+)-(\d{4})$/);
  const month = match ? MONTH_NAMES.indexOf(match[1]) : -1;
  return match && month >= 0 ? `${match[2]}-${String(month + 1).padStart(2, "0")}` : null;
}

export function visualFor(article: ArticleRef): VisualSpec {
  const { slug } = article;
  if (BY_SLUG[slug]) return BY_SLUG[slug]();

  const annual = slug.match(/^fca-fines-(\d{4})-annual-review$/);
  if (annual) return fineMonths(Number(annual[1]));

  const covered = coveredMonth(slug);
  if (covered) {
    const year = Number(covered.slice(0, 4));
    const month = Number(covered.slice(5)) - 1;
    if (slug.startsWith("fca-fines")) return fcaMonths(year, [month]);
    return acrossRegulators(year, month, "columns");
  }

  const weekly = slug.match(/^enforcement-(weekly|spotlight)-(\d{4})-w(\d+)$/);
  if (weekly) {
    const year = Number(weekly[2]);
    const month = monthOfWeek(year, Number(weekly[3]));
    // The spotlight and the weekly note of the same month should not look alike.
    return weekly[1] === "weekly" ? busiestIn(year, month) : acrossRegulators(year, month, "area");
  }

  const code = guideCode(slug);
  if (code) return guide(code, GUIDE_CODES.indexOf(code) % 2 ? "area" : "columns");

  if (/aml|money-laundering/.test(slug)) return perYear("columns", "Anti-money laundering actions by year, all regulators", subject("AML"));
  if (slug.startsWith("fca-")) return fcaMonths(NOW);
  return TILE;
}

export function formatValue(value: number, unit: VisualUnit): string {
  if (unit !== "pounds") return value.toLocaleString("en-GB");
  if (value >= 1e9) return `£${(value / 1e9).toFixed(2)}bn`;
  if (value >= 1e6) return `£${(value / 1e6).toFixed(value >= 1e7 ? 0 : 1)}m`;
  if (value >= 1e3) return `£${Math.round(value / 1e3)}k`;
  return `£${value}`;
}

/** The picture in words. */
export function describeVisual(visual: VisualSpec): string {
  if (visual.form === "tile") return "";
  const unit = visual.unit === "pounds" ? "" : ` ${visual.unit}`;
  const lines = visual.series.map((item) => `${item.name ? `${item.name}: ` : ""}${visual.labels.map((label, index) => `${label} ${formatValue(item.values[index] ?? 0, visual.unit)}`).join(", ")}${unit}`);
  return `${visual.title}. ${lines.join(". ")}.`;
}

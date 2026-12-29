/** The figures behind "Strong AML laws, weak practice", worked out from one dated copy of FATF's ratings. NO React imports here. */
import type { PracticeRow } from "../../../scripts/generate-paper-data.js";
import raw from "./practice.json" with { type: "json" };

export const PRACTICE_ROWS = raw as PracticeRow[];
export type Mark = "H" | "S" | "M" | "L";
export const MARK_NAMES: Record<Mark, string> = { H: "High", S: "Substantial", M: "Moderate", L: "Low" };

/** FATF's 11 outcomes in plain words, as defined for reviews under the 2013 method. */
export const OUTCOMES = [
  "Understanding risk", "Working with other countries", "Supervising firms", "Firms' own checks and reports", "Knowing who owns companies", "Using financial intelligence",
  "Prosecuting money laundering", "Taking criminal money", "Prosecuting terrorist financing", "Stopping terrorist funds", "Sanctions on weapons financing",
];
/** Reviews under the 2022 method split outcomes 3 and 4 by type of firm instead. */
const NEWER: Record<number, string> = { 2: "Financial firms and their supervisors", 3: "Other businesses and their supervisors" };
export const outcomeName = (index: number, method: string) => (method === "2022" && NEWER[index]) || OUTCOMES[index];

export const goodMarks = (row: PracticeRow) => [...row.marks].filter((mark) => mark === "H" || mark === "S").length;
export const isFullLaw = (row: PracticeRow) => row.law === row.rules;
export const OLDER = PRACTICE_ROWS.filter((row) => row.method === "2013");
export const NEWER_ROWS = PRACTICE_ROWS.filter((row) => row.method === "2022");

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
export const lawShare = (rows: PracticeRow[]) => sum(rows.map((row) => row.law)) / sum(rows.map((row) => row.rules));
export const practiceShare = (rows: PracticeRow[]) => sum(rows.map(goodMarks)) / (rows.length * 11);

/** How many countries were given each mark, outcome by outcome. Older method only: the two methods ask different things. */
export const OUTCOME_COUNTS = OUTCOMES.map((name, index) => {
  const count = (mark: Mark) => OLDER.filter((row) => row.marks[index] === mark).length;
  return { name, H: count("H"), S: count("S"), M: count("M"), L: count("L") };
}).sort((a, b) => (b.H + b.S) - (a.H + a.S));

/** How many countries have 0, 1, 2 ... 11 good marks. */
export const GOOD_MARK_SPREAD = Array.from({ length: 12 }, (_, good) => PRACTICE_ROWS.filter((row) => goodMarks(row) === good).length);

export const LAW_UPDATED_LATER = PRACTICE_ROWS.filter((row) => row.rated > row.assessed).length;
export const FULL_LAW_NO_PRACTICE = PRACTICE_ROWS.filter((row) => isFullLaw(row) && goodMarks(row) === 0);
const HUBS = ["US", "IT", "CA", "SG", "DE", "FR", "ZA", "JP", "AE", "HK", "KY", "GB", "CH", "AU", "ES"];
export const HUB_ROWS = HUBS.map((iso2) => PRACTICE_ROWS.find((row) => row.iso2 === iso2)!).sort((a, b) => b.assessed.localeCompare(a.assessed));

/** Months since the full report came out, on the day this paper was published. FATF's table gives report dates, not visit dates. */
export const PUBLISHED = "2026-12";
const months = (from: string) => (Number(PUBLISHED.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + Number(PUBLISHED.slice(5)) - Number(from.slice(5));
export const OVER_FIVE_YEARS = PRACTICE_ROWS.filter((row) => months(row.assessed) > 60).length;
export const monthYear = (iso: string) => new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${iso}-15T00:00:00Z`));

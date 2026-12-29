/**
 * Fetches FINRA's monthly "Disciplinary and Other FINRA Actions" PDF reports.
 *
 * Only the monthly-report index and the report PDFs it links to are read, both
 * allowed by finra.org/robots.txt. The disallowed paths (fda_documents and the
 * finra-disciplinary-actions search) are refused here. One request at a time,
 * more than a second apart. A refusal (403/429) stops the run: never retried.
 */
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export const FINRA_MONTHLY_INDEX_URL =
  "https://www.finra.org/rules-guidance/oversight-enforcement/disciplinary-actions";
export const FINRA_MONTHLY_USER_AGENT = "RegActionsMonitor/1.0";
// FINRA answered 429 after about 110 requests 1.2 seconds apart.
const DELAY_MS = 8_000;
const DISALLOWED = /\/fda_documents\/|\/aao_documents\/|\/non-indexed\/|\/finra-disciplinary-actions/i;
const MONTHS = [
  "january", "february", "march", "april", "may", "june",
  "july", "august", "september", "october", "november", "december",
];

export interface FinraMonthlyReport {
  /** Month the report is for, as YYYY-MM. */
  month: string;
  url: string;
}

export class FinraRefusedError extends Error {}

let lastRequest = 0;

async function politeGet(url: string): Promise<Buffer> {
  const { hostname, pathname } = new URL(url);
  if (hostname !== "www.finra.org" || DISALLOWED.test(pathname)) {
    throw new Error(`Not an allowed FINRA monthly report address: ${url}`);
  }
  const wait = lastRequest + DELAY_MS - Date.now();
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  try {
    const response = await fetch(url, {
      headers: { "User-Agent": FINRA_MONTHLY_USER_AGENT },
      signal: AbortSignal.timeout(90_000),
    });
    if (response.status === 403 || response.status === 429) {
      throw new FinraRefusedError(`FINRA refused ${url} with HTTP ${response.status}`);
    }
    if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
    return Buffer.from(await response.arrayBuffer());
  } finally {
    lastRequest = Date.now();
  }
}

/** Report links on one index page. The page lists a single year. */
export function parseMonthlyIndex(html: string): FinraMonthlyReport[] {
  const reports: FinraMonthlyReport[] = [];
  const link = /<a href="(\/sites\/default\/files\/[^"]+\.pdf)"[^>]*>\s*([A-Za-z]+)\s+(\d{4})\s*</g;
  for (const match of html.matchAll(link)) {
    const month = MONTHS.indexOf((match[2] || "").toLowerCase()) + 1;
    if (!month) continue;
    reports.push({
      month: `${match[3]}-${String(month).padStart(2, "0")}`,
      url: new URL(match[1] || "", FINRA_MONTHLY_INDEX_URL).toString(),
    });
  }
  return reports;
}

/** The year filter's option values, e.g. { "2025": "2" }. */
export function parseYearOptions(html: string): Map<number, string> {
  return new Map(
    [...html.matchAll(/<option value="(\d+)"[^>]*>(\d{4})<\/option>/g)]
      .map((match) => [Number(match[2]), match[1] || ""]),
  );
}

export async function listMonthlyReports(fromYear: number, toYear: number): Promise<FinraMonthlyReport[]> {
  const first = (await politeGet(FINRA_MONTHLY_INDEX_URL)).toString("utf8");
  const options = parseYearOptions(first);
  const onFirstPage = parseMonthlyIndex(first);
  const reports: FinraMonthlyReport[] = [];
  for (let year = fromYear; year <= toYear; year += 1) {
    const shown = onFirstPage.filter((report) => report.month.startsWith(`${year}-`));
    if (shown.length) reports.push(...shown);
    else if (options.has(year)) {
      const html = (await politeGet(`${FINRA_MONTHLY_INDEX_URL}?combine_1=${options.get(year)}`)).toString("utf8");
      reports.push(...parseMonthlyIndex(html).filter((report) => report.month.startsWith(`${year}-`)));
    }
  }
  return reports.sort((a, b) => a.month.localeCompare(b.month));
}

/** The newest reports on the index, for the nightly run: at most two index pages. */
export async function listRecentMonthlyReports(count: number): Promise<FinraMonthlyReport[]> {
  const year = new Date().getUTCFullYear();
  const first = (await politeGet(FINRA_MONTHLY_INDEX_URL)).toString("utf8");
  let reports = parseMonthlyIndex(first);
  const earlier = parseYearOptions(first).get(year - 1);
  if (reports.length < count && earlier) {
    const html = (await politeGet(`${FINRA_MONTHLY_INDEX_URL}?combine_1=${earlier}`)).toString("utf8");
    reports = [...reports, ...parseMonthlyIndex(html)];
  }
  return reports.sort((a, b) => b.month.localeCompare(a.month)).slice(0, count);
}

/** The report's text (plain pdftotext, which follows the columns of older reports). */
export async function reportText(report: FinraMonthlyReport, cacheDir: string): Promise<string> {
  const textFile = join(cacheDir, `${report.month}.txt`);
  if (existsSync(textFile)) return readFile(textFile, "utf8");
  await mkdir(cacheDir, { recursive: true });
  const pdfFile = join(cacheDir, `${report.month}.pdf`);
  if (!existsSync(pdfFile)) {
    const buffer = await politeGet(report.url);
    if (buffer.subarray(0, 4).toString("latin1") !== "%PDF") throw new Error(`Not a PDF: ${report.url}`);
    await writeFile(pdfFile, buffer);
  }
  const partial = `${textFile}.part`;
  await execFileAsync("pdftotext", ["-enc", "UTF-8", pdfFile, partial]);
  await rename(partial, textFile);
  return readFile(textFile, "utf8");
}

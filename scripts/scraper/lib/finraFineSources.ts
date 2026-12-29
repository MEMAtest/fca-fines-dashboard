/**
 * The fines the scraper works from: the committed file, plus the newest monthly
 * reports read at run time so new months fill themselves.
 */
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseFinraMonthlyReport } from "./finraMonthly.js";
import { listRecentMonthlyReports, reportText } from "./finraMonthlyReports.js";
import { buildFineIndex, storedFinraFineRows, type FinraFineRow } from "./finraMonthlyFines.js";

const RECENT_REPORTS = 3;

export function mergeFineRows(stored: FinraFineRow[], fresh: FinraFineRow[]) {
  const read = new Set(fresh.map((row) => row.report));
  // Lines tied by hand from press releases are not in a parsed report.
  return [...stored.filter((row) => !read.has(row.report) || row.reason === "press release"), ...fresh];
}

/** Never fails a run: an unread report leaves the committed and stored amounts in place. */
export async function loadFinraFineIndex(cacheDir = join(tmpdir(), "finra-monthly-reports")) {
  const fresh: FinraFineRow[] = [];
  try {
    for (const report of await listRecentMonthlyReports(RECENT_REPORTS)) {
      const entries = parseFinraMonthlyReport(await reportText(report, cacheDir));
      if (!entries.length) console.warn(`⚠️ FINRA monthly report ${report.month}: nothing read`);
      fresh.push(...entries.map((entry) => ({ ...entry, report: report.month })));
    }
  } catch (error) {
    console.warn(`⚠️ FINRA monthly reports not read (${error instanceof Error ? error.message : String(error)}); keeping committed and stored amounts.`);
  }
  return buildFineIndex(mergeFineRows(storedFinraFineRows(), fresh));
}

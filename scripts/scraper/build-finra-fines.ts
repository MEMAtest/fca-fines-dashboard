/**
 * Writes data/finraMonthlyFines.json from FINRA's monthly disciplinary reports.
 *
 *   npx tsx scripts/scraper/build-finra-fines.ts --from 2005 --to 2026 --cache <dir outside git>
 *   npx tsx scripts/scraper/build-finra-fines.ts --offline --cache <dir>   (cached reports only)
 *
 * Downloads are cached, so a run can be repeated. Months that are not in the
 * cache keep the rows already in the file. A 403 or 429 stops the run.
 */
import { existsSync } from "node:fs";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseFinraMonthlyReport } from "./lib/finraMonthly.js";
import { listMonthlyReports, reportText } from "./lib/finraMonthlyReports.js";
import {
  compactFineRows,
  FINRA_FINE_COLUMNS,
  REVIEWED_PRESS_FINES,
  type FinraFineRow,
} from "./lib/finraMonthlyFines.js";

const DATA_FILE = fileURLToPath(new URL("./data/finraMonthlyFines.json", import.meta.url));

function argument(name: string, fallback: string) {
  const at = process.argv.indexOf(`--${name}`);
  return at === -1 ? fallback : process.argv[at + 1] || fallback;
}

async function main() {
  const cache = argument("cache", join(tmpdir(), "finra-monthly-reports"));
  const from = Number(argument("from", "2005"));
  const to = Number(argument("to", String(new Date().getUTCFullYear())));
  if (!process.argv.includes("--offline")) {
    for (const report of await listMonthlyReports(from, to)) await reportText(report, cache);
  }

  const months = (await readdir(cache))
    .filter((name) => /^\d{4}-\d{2}\.txt$/.test(name))
    .map((name) => name.slice(0, 7))
    .sort();
  if (!months.length) throw new Error(`No report text in ${cache}`);

  const rows: FinraFineRow[] = [];
  for (const month of months) {
    const entries = parseFinraMonthlyReport(await readFile(join(cache, `${month}.txt`), "utf8"));
    if (!entries.length) throw new Error(`Nothing read from the ${month} report; has its layout changed?`);
    rows.push(...entries.map((entry) => ({ ...entry, report: month })));
  }

  const kept: FinraFineRow[] = existsSync(DATA_FILE)
    ? (JSON.parse(await readFile(DATA_FILE, "utf8")).rows as unknown[][])
      .map((row) => Object.fromEntries(FINRA_FINE_COLUMNS.map((column, index) => [column, row[index]])) as unknown as FinraFineRow)
      .filter((row) => !months.includes(row.report) && row.reason !== "press release")
    : [];
  const all = compactFineRows([...kept, ...rows, ...REVIEWED_PRESS_FINES]);
  const covered = [...new Set([...months, ...kept.map((row) => row.report)])].sort();

  const lines = all.map((row) => JSON.stringify(FINRA_FINE_COLUMNS.map((column) => row[column])));
  await writeFile(
    DATA_FILE,
    `{"columns":${JSON.stringify(FINRA_FINE_COLUMNS)},\n"reports":${JSON.stringify(covered)},\n"rows":[\n${lines.join(",\n")}\n]}\n`,
  );
  console.log(`${covered.length} reports, ${all.length} rows, ${all.filter((row) => row.fine !== null).length} with a fine`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});

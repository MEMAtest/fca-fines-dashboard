/**
 * Weekly: which end dates in the sanctions record have passed, or pass before the next weekly check, with no
 * renewal on file. Reads only the record in the repo, so it needs no network and no database.
 * Exit 1 when there is something to read; the workflow then opens an issue and carries on.
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { endDatesReport } from "./lib/endDates.js";

export const END_DATES_REPORT_PATH = "/tmp/country-risk-end-dates.md";

export function main(today = new Date(), path = END_DATES_REPORT_PATH): number {
  const report = endDatesReport(today);
  writeFileSync(path, report ?? "No end date in the sanctions record has passed or passes within a week without a renewal on file.\n");
  console.log(report ?? "No end date in the sanctions record has passed or passes within a week without a renewal on file.");
  return report ? 1 : 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) process.exitCode = main();

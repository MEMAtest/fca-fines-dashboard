/**
 * Owner review: supply the normal target-guarded database environment and run
 * node --import tsx/esm scripts/weekly-regulator-comparison.ts --review-dir=/absolute/private/directory
 * The directory must already exist outside this checkout and be owner-only.
 * Without the option only a date, counts and result are logged. Never publishes.
 */
import { readFileSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { isAbsolute, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { buildPgPoolConfig } from "../server/db.js";
import { PUBLIC_REGULATOR_CODES } from "../src/data/regulatorCoverage.js";
import { resolveConnectionString, describeDbTarget } from "./lib/dbTarget.js";
import { compareWeeks, completedWeeks, renderWeeklyDraft, type WeeklyRow } from "./lib/weeklyRegulatorComparison.js";

const root = realpathSync(fileURLToPath(new URL("../", import.meta.url)));
const maxRows = 5000;

function privateDirectory(args: string[]) {
  if (!args.length) return null;
  if (args.length !== 1 || !args[0].startsWith("--review-dir=") || process.env.GITHUB_ACTIONS) {
    throw new Error("Invalid review destination");
  }
  const path = args[0].slice("--review-dir=".length);
  const dir = realpathSync(path);
  const stat = statSync(dir);
  if (!isAbsolute(path) || resolve(path) !== dir || dir === root || dir.startsWith(root + sep) ||
      !stat.isDirectory() || stat.uid !== process.getuid?.() || (stat.mode & 0o077) !== 0) {
    throw new Error("Expected a private review directory outside this repository");
  }
  return dir;
}

export async function rehearseWeeklyComparison(now: Date) {
  const dates = completedWeeks(now);
  const url = resolveConnectionString();
  const target = describeDbTarget(url);
  if (!url || !target || target.host !== process.env.REGACTIONS_EXPECTED_DB_HOST?.trim().toLowerCase() ||
      target.database !== process.env.REGACTIONS_EXPECTED_DB_NAME?.trim()) throw new Error("Unexpected database target");
  const client = new pg.Client({ ...buildPgPoolConfig(url), connectionTimeoutMillis: 10_000 });
  await client.connect();
  try {
    await client.query("BEGIN READ ONLY");
    await client.query("SET LOCAL statement_timeout = '30s'");
    const { rows } = await client.query<WeeklyRow>(`
      SELECT id::text, public_case_id::text, regulator, country_name, firm_individual,
        amount_original::float8, currency, trusted_amount_gbp::float8 AS amount_gbp,
        to_char(date_issued, 'YYYY-MM-DD') AS date_issued, breach_type, breach_categories,
        summary, notice_url, source_url, amount_quality, requires_amount_review,
        source_link_status, source_review_status, source_official_domain_match,
        source_last_verified_at::text, source_resolved_url
      FROM public.all_regulatory_fines_trusted
      WHERE date_issued >= $1::date AND date_issued < $2::date AND regulator = ANY($3::text[])
      ORDER BY date_issued, public_case_id, id LIMIT $4`, [dates.earlier, dates.until, PUBLIC_REGULATOR_CODES, maxRows + 1]);
    if (rows.length > maxRows) throw new Error("Full result required; weekly review size exceeded");
    const { rejected } = JSON.parse(readFileSync(join(root, "docs/data-packs/attestations.json"), "utf8"));
    return compareWeeks(rows, now, rejected);
  } finally {
    try { await client.query("ROLLBACK"); } finally { await client.end(); }
  }
}

async function main() {
  const directory = privateDirectory(process.argv.slice(2));
  const report = await rehearseWeeklyComparison(new Date());
  const { current, dates } = report;
  if (current.sufficient) {
    const draft = renderWeeklyDraft(report);
    if (directory) writeFileSync(join(directory, `weekly-${dates.start}.md`), draft, { flag: "wx", mode: 0o600 });
  }
  console.log(JSON.stringify({ start: dates.start, end: dates.end, status: current.sufficient ? "pass" : "fail",
    records: current.evidence.length, regulators: current.regulators.length, fines: current.fines }));
  if (!current.sufficient) process.exitCode = 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch(() => {
    // This repository is public. Never print database errors or draft content.
    console.error(JSON.stringify({ date: new Date().toISOString().slice(0, 10), status: "fail" }));
    process.exitCode = 1;
  });
}

import { execFileSync } from "node:child_process";
import pg from "pg";
import { buildPgPoolConfig, resolveConnectionString } from "../../server/db.js";
import { requireExpectedDbTarget } from "../lib/dbTarget.js";
import { computeCountryRiskCurrent } from "../../src/data/countryRiskMethodology.js";
import { historyPayload, recordHistory, verifyHistory } from "./lib/publishedHistory.js";

async function main() {
  const [flag, sha, ...extra] = process.argv.slice(2);
  if (!["--verify", "--apply"].includes(flag) || extra.length || !/^[a-f0-9]{40}$/.test(sha ?? "")) {
    throw new Error("Expected --verify or --apply and the full deployed SHA");
  }
  const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" }).trim();
  if (git("rev-parse", "HEAD") !== sha || git("status", "--porcelain", "--untracked-files=normal")) {
    throw new Error("Expected a clean checkout of the deployed release");
  }
  const target = requireExpectedDbTarget("Published score history");
  const connection = resolveConnectionString();
  if (!connection || !target || target.host !== "89.167.95.173" || target.database !== "fcafines"
      || process.env.REGACTIONS_EXPECTED_DB_NAME !== target.database || !new URL(connection).searchParams.has("sslmode")) {
    throw new Error("Refusing an unrecognised site database");
  }
  const data = historyPayload();
  const now = new Date();
  for (const r of data.scores) {
    const current = computeCountryRiskCurrent(r.iso2, { asOf: now });
    if (r.score !== current.score || r.band !== current.band || current.status !== r.publication_status ||
        r.arithmetic !== current.arithmetic) throw new Error("Fresh publication needed for " + r.iso2);
  }
  if (data.evidence.length !== 654 || data.scores.length !== 218) throw new Error("Invalid publication size");
  const db = new pg.Client({ ...buildPgPoolConfig(connection), connectionTimeoutMillis: 12000, statement_timeout: 30000 });
  try {
    await db.connect();
    if (flag === "--apply") console.log(await recordHistory(db, sha, "apply"));
    await db.query("BEGIN READ ONLY");
    const report = await verifyHistory(db, data);
    await db.query("ROLLBACK");
    console.log(JSON.stringify({ ...report, version: data.version, publishedDate: data.date, verified: true }));
  } finally {
    await db.end();
  }
}

main().catch(error => {
  const code = error?.code;
  console.error("Published history check failed:", code ?? (error instanceof Error ? error.message.split("\n")[0] : "unknown"));
  process.exitCode = 1;
});

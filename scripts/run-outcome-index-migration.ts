import postgres, { type Sql } from "postgres";
import "dotenv/config";
import {
  CREATE_OUTCOME_FUNCTION,
  CREATE_OUTCOME_INDEX,
  OUTCOME_CALL,
  OUTCOME_FUNCTION,
  OUTCOME_INDEX,
  OUTCOME_RECORDS,
  forgetOutcomeCheck,
  outcomeIndexReady,
} from "../server/services/outcomeIndex.js";
import { outcomeWordingSql } from "../server/services/enforcementOutcomeSql.js";
import { assertExpectedDbTarget, requireExpectedDbTarget, resolveConnectionString } from "./lib/dbTarget.js";
import { withUnifiedViewRefreshLock } from "./scraper/lib/refreshViews.js";

/**
 * Builds the index behind the Outcome filter. Dry by default, `--apply` to build.
 * It works like run-ask-fine-index-migration.ts, whose notes explain the lock and
 * the single transaction. Records are never changed, and nothing is replaced:
 * a changed rule gets a new name, so run this again after changing it.
 *
 * To undo: release an app version that does not use the index, wait more than
 * five minutes, then remove the index and its function.
 */
const apply = process.argv.includes("--apply");
if (apply) requireExpectedDbTarget("outcome-index-migration");
else assertExpectedDbTarget("outcome-index-migration");
const url = resolveConnectionString();
if (!url) throw new Error("A supported database connection string is required");
const sql = postgres(url, { max: 1, onnotice: () => undefined, ssl: url.includes("sslmode=") && !url.includes("sslmode=disable") ? { rejectUnauthorized: false } : undefined });

const isReady = (conn: Sql<any>) => {
  forgetOutcomeCheck();
  return outcomeIndexReady((text, params) => conn.unsafe(text, params as string[]));
};

async function build(conn: Sql<any>) {
  if (await isReady(conn)) return console.log("already in place");
  await conn.unsafe("BEGIN");
  try {
    await conn.unsafe("SET LOCAL lock_timeout = '20s'");
    await conn.unsafe("SET LOCAL statement_timeout = '120s'");
    await conn.unsafe(CREATE_OUTCOME_FUNCTION);
    await conn.unsafe(CREATE_OUTCOME_INDEX);
    await conn.unsafe(`ANALYZE ${OUTCOME_RECORDS}`);
    // The index must give the same answer as reading the wording, for every record.
    const [row] = await conn.unsafe<{ records: number; answered: number; different: number }[]>(`
      SELECT count(*)::int records, count(answer)::int answered, count(*) FILTER (WHERE direct IS DISTINCT FROM answer)::int different
        FROM (SELECT ${outcomeWordingSql()} direct, ${OUTCOME_CALL} answer FROM ${OUTCOME_RECORDS}) checked`);
    console.log("against the rule:", JSON.stringify(row));
    if (row.different || !row.answered) throw new Error("The answers do not match the rule. Nothing was changed.");
    if (!(await isReady(conn))) throw new Error("The index is not usable. Nothing was changed.");
    await conn`INSERT INTO public.regactions_schema_migrations (migration_name) VALUES (${OUTCOME_INDEX}) ON CONFLICT DO NOTHING`;
    await conn.unsafe("COMMIT");
    console.log("built", OUTCOME_FUNCTION);
  } catch (error) {
    await conn.unsafe("ROLLBACK").catch(() => undefined);
    throw error;
  }
}

async function main() {
  console.log(`Mode: ${apply ? "APPLY" : "DRY RUN (no changes)"}; ${OUTCOME_INDEX}: ${(await isReady(sql)) ? "in place" : "not in place"}`);
  if (apply) await withUnifiedViewRefreshLock(sql, build);
}
main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => sql.end({ timeout: 5 }));

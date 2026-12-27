import postgres, { type Sql } from "postgres";
import "dotenv/config";
import {
  CREATE_FINE_WORDING_FUNCTION,
  CREATE_FINE_WORDING_INDEX,
  FINE_WORDING_FUNCTION,
  FINE_WORDING_IDS_SQL,
  FINE_WORDING_INDEX,
  FINE_WORDING_SQL,
  fineWordingReady,
  forgetFineWordingCheck,
} from "../server/services/fineWordingIndex.js";
import { assertExpectedDbTarget, requireExpectedDbTarget, resolveConnectionString } from "./lib/dbTarget.js";
import { withUnifiedViewRefreshLock } from "./scraper/lib/refreshViews.js";

/**
 * Builds the index Ask uses to answer broad questions quickly. Dry by default.
 *
 * The names carry a fingerprint of the wording rule, so run this again after
 * changing the rule in enforcementOutcomeSql.ts or fineWordingIndex.ts. Until
 * then Ask still answers correctly, only slowly. Records are never changed.
 *
 * Everything happens in one transaction under the lock scrapers use to refresh
 * the records. The site can still read, a scraper waits its turn, and any
 * problem undoes the lot. CREATE INDEX CONCURRENTLY is avoided on purpose: it
 * waits for every open transaction, so it can deadlock with a waiting refresh.
 *
 * To undo: release an app version that does not use the index, wait more than
 * five minutes, then DROP INDEX and DROP FUNCTION.
 */
const apply = process.argv.includes("--apply");
if (apply) requireExpectedDbTarget("ask-fine-index-migration");
else assertExpectedDbTarget("ask-fine-index-migration");
const url = resolveConnectionString();
if (!url) throw new Error("A supported database connection string is required");
const sql = postgres(url, { max: 1, onnotice: () => undefined, ssl: url.includes("sslmode=") && !url.includes("sslmode=disable") ? { rejectUnauthorized: false } : undefined });
const RECORDS = "public.all_regulatory_fines_canonical";

const isReady = (conn: Sql<any>) => {
  forgetFineWordingCheck();
  return fineWordingReady((text, params) => conn.unsafe(text, params));
};

async function mustMatch(conn: Sql<any>, name: string, answer: string) {
  // Only records the index is responsible for: not the FCA, and not already tagged as a penalty.
  const [row] = await conn.unsafe<{ records: number; fines: number; different: number }[]>(`
    SELECT count(*)::int records, count(*) FILTER (WHERE direct)::int fines, count(*) FILTER (WHERE direct IS DISTINCT FROM answer)::int different
      FROM (SELECT coalesce(${FINE_WORDING_SQL}, false) direct, ${answer} answer FROM ${RECORDS}
             WHERE regulator <> 'FCA' AND (breach_categories ? 'MONETARY_PENALTY') IS NOT TRUE) checked`);
  console.log(`${name} against the rule:`, JSON.stringify(row));
  if (row.different || !row.fines) throw new Error(`The ${name} does not match the rule. Nothing was changed.`);
}

async function build(conn: Sql<any>) {
  if (await isReady(conn)) return console.log("already in place");
  await conn.unsafe("BEGIN");
  try {
    await conn.unsafe("SET LOCAL lock_timeout = '20s'");
    await conn.unsafe("SET LOCAL statement_timeout = '120s'");
    // Anything here already is damaged, or it would have passed the check above.
    await conn.unsafe(`DROP INDEX IF EXISTS public.${FINE_WORDING_INDEX}`);
    await conn.unsafe(`DROP FUNCTION IF EXISTS public.${FINE_WORDING_FUNCTION}(text, text, jsonb, text)`);
    await conn.unsafe(CREATE_FINE_WORDING_FUNCTION);
    await mustMatch(conn, "function", `public.${FINE_WORDING_FUNCTION}(regulator, breach_type, breach_categories, summary)`);
    await conn.unsafe(CREATE_FINE_WORDING_INDEX);
    await conn.unsafe(`ANALYZE ${RECORDS}`);
    await mustMatch(conn, "index", FINE_WORDING_IDS_SQL);
    if (!(await isReady(conn))) throw new Error("The index is not usable. Nothing was changed.");
    await conn`INSERT INTO public.regactions_schema_migrations (migration_name) VALUES (${FINE_WORDING_INDEX}) ON CONFLICT DO NOTHING`;
    await conn.unsafe("COMMIT");
    console.log("built");
  } catch (error) {
    await conn.unsafe("ROLLBACK").catch(() => undefined);
    throw error;
  }
}

async function main() {
  console.log(`Mode: ${apply ? "APPLY" : "DRY RUN (no changes)"}; ${FINE_WORDING_INDEX}: ${(await isReady(sql)) ? "in place" : "not in place"}`);
  if (apply) await withUnifiedViewRefreshLock(sql, build);
}
main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => sql.end({ timeout: 5 }));

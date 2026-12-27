import postgres from "postgres";
import "dotenv/config";
import { resolveConnectionString } from "../server/db.js";
import {
  CREATE_FINE_WORDING_FUNCTION,
  CREATE_FINE_WORDING_INDEX,
  FINE_WORDING_FUNCTION,
  FINE_WORDING_IDS_SQL,
  FINE_WORDING_INDEX,
  FINE_WORDING_SQL,
  fineWordingReady,
} from "../server/services/fineWordingIndex.js";
import { assertExpectedDbTarget, requireExpectedDbTarget } from "./lib/dbTarget.js";

/**
 * Builds the index Ask uses to answer broad questions quickly. Dry by default.
 *
 * The names carry a fingerprint of the wording rule, so run this again after
 * changing the rule in enforcementOutcomeSql.ts or fineWordingIndex.ts. Until
 * then Ask still answers correctly, only slowly. Records are never changed.
 * CREATE INDEX CONCURRENTLY cannot run in a transaction, so each step stands alone.
 */
const apply = process.argv.includes("--apply");
if (apply) requireExpectedDbTarget("ask-fine-index-migration");
else assertExpectedDbTarget("ask-fine-index-migration");
const url = resolveConnectionString();
if (!url) throw new Error("A supported database connection string is required");
const sql = postgres(url, { max: 1, ssl: url.includes("sslmode=") && !url.includes("sslmode=disable") ? { rejectUnauthorized: false } : undefined });
const RECORDS = "public.all_regulatory_fines_canonical";

async function differences(asIndexed: string) {
  // Only records the index is responsible for: not the FCA, and not already tagged as a penalty.
  const [row] = await sql.unsafe<{ records: number; fines: number; different: number }[]>(`
    SELECT count(*)::int records, count(*) FILTER (WHERE direct)::int fines, count(*) FILTER (WHERE direct IS DISTINCT FROM indexed)::int different
      FROM (SELECT coalesce(${FINE_WORDING_SQL}, false) direct, ${asIndexed} indexed FROM ${RECORDS}
             WHERE regulator <> 'FCA' AND (breach_categories ? 'MONETARY_PENALTY') IS NOT TRUE) checked`);
  return row;
}

async function main() {
  await sql`SET lock_timeout = '15s'`;
  await sql`SET statement_timeout = '180s'`;
  const run = (text: string, params: string[]) => sql.unsafe(text, params);
  console.log(`Mode: ${apply ? "APPLY" : "DRY RUN (no changes)"}; index ${FINE_WORDING_INDEX}`);
  const [state] = await sql<{ fn: number; valid: boolean | null; refreshing: number }[]>`
    SELECT (SELECT count(*)::int FROM pg_proc WHERE proname = ${FINE_WORDING_FUNCTION} AND pronamespace = 'public'::regnamespace) fn,
           (SELECT i.indisvalid FROM pg_index i WHERE i.indexrelid = to_regclass(${"public." + FINE_WORDING_INDEX})) valid,
           (SELECT count(*)::int FROM pg_stat_activity WHERE query ILIKE '%REFRESH MATERIALIZED VIEW%' AND state = 'active' AND pid <> pg_backend_pid()) refreshing`;
  console.log(`function present: ${state.fn > 0}; index: ${state.valid === null ? "missing" : state.valid ? "valid" : "INVALID"}; refreshes running: ${state.refreshing}`);
  if (!apply) return;
  if (state.refreshing) throw new Error("The records are being refreshed. Try again when that finishes.");
  if (!state.fn) await sql.unsafe(CREATE_FINE_WORDING_FUNCTION);
  const agreed = await differences(`public.${FINE_WORDING_FUNCTION}(regulator, breach_type, breach_categories, summary)`);
  console.log("function against the rule:", JSON.stringify(agreed));
  if (agreed.different || !agreed.fines) throw new Error("The function does not match the rule. No index was built.");
  // A build that was interrupted leaves an index Postgres will not use.
  if (state.valid === false) await sql.unsafe(`DROP INDEX CONCURRENTLY IF EXISTS public.${FINE_WORDING_INDEX}`);
  if (!state.valid) await sql.unsafe(CREATE_FINE_WORDING_INDEX);
  await sql.unsafe(`ANALYZE ${RECORDS}`);
  const indexed = await differences(FINE_WORDING_IDS_SQL);
  console.log("index against the rule:", JSON.stringify(indexed));
  if (indexed.different || !(await fineWordingReady(run))) throw new Error("The index is not usable. Ask keeps reading the wording directly.");
  await sql`INSERT INTO public.regactions_schema_migrations (migration_name) VALUES (${FINE_WORDING_INDEX}) ON CONFLICT DO NOTHING`;
  console.log("ready");
}
main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => sql.end({ timeout: 5 }));

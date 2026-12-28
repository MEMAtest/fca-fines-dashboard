import { createHash } from "node:crypto";
import { enforcementOutcomePredicate, outcomeWordingSql } from "./enforcementOutcomeSql.js";

/**
 * The Outcome filter reads the wording of every record, which took so long that
 * the page never answered. Postgres keeps the answers in an index
 * instead. As in fineWordingIndex.ts, the names carry a fingerprint of the rule:
 * change the rule and the site reads the wording directly until
 * scripts/run-outcome-index-migration.ts has built the new one.
 */
const COLUMNS = "breach_type, breach_categories, summary, notice_url, source_url";
const body = `\nBEGIN\n RETURN ${outcomeWordingSql()};\nEND;\n`;
const fingerprint = createHash("sha256").update(body).digest("hex").slice(0, 10);
export const OUTCOME_RECORDS = "public.all_regulatory_fines_canonical";
export const OUTCOME_FUNCTION = `enforcement_wording_${fingerprint}`;
export const OUTCOME_CALL = `public.${OUTCOME_FUNCTION}(${COLUMNS})`;
export const OUTCOME_INDEX = `idx_canonical_wording_${fingerprint}`;

// Never replace this function: refreshing the records would leave old answers in the index.
export const CREATE_OUTCOME_FUNCTION = `CREATE FUNCTION public.${OUTCOME_FUNCTION}(breach_type text, breach_categories jsonb, summary text, notice_url text, source_url text)
RETURNS text LANGUAGE plpgsql IMMUTABLE PARALLEL SAFE COST 5000 AS $outcome$${body}$outcome$`;
export const CREATE_OUTCOME_INDEX = `CREATE INDEX ${OUTCOME_INDEX} ON ${OUTCOME_RECORDS} (${OUTCOME_CALL})`;

/** The same predicate, answered from the index. */
export const indexedOutcomePredicate = (outcome: string) =>
  enforcementOutcomePredicate(outcome, "", (wanted) => `id IN (SELECT id FROM ${OUTCOME_RECORDS} WHERE ${OUTCOME_CALL} = '${wanted}')`);

const READY_SQL = `SELECT count(*)::int n FROM pg_index i
 JOIN pg_class c ON c.oid = i.indexrelid JOIN pg_namespace s ON s.oid = c.relnamespace AND s.nspname = 'public'
 JOIN pg_proc p ON p.proname = $2 AND p.pronamespace = s.oid AND p.prosrc = $3
 WHERE c.relname = $1 AND i.indisvalid AND i.indisready AND i.indrelid = to_regclass('${OUTCOME_RECORDS}') AND strpos(pg_get_indexdef(i.indexrelid), $2) > 0`;

type Run = (text: string, params: unknown[]) => Promise<Iterable<unknown>>;
let checked: { ready: boolean; until: number } | undefined;

/** True when the index for this exact rule is in place. */
export async function outcomeIndexReady(run: Run, now = Date.now()): Promise<boolean> {
  if (checked && now < checked.until) return checked.ready;
  let ready = false;
  try {
    const [row] = [...(await run(READY_SQL, [OUTCOME_INDEX, OUTCOME_FUNCTION, body]))] as { n: number }[];
    ready = row?.n === 1;
  } catch {
    // Slower, but still correct.
  }
  checked = { ready, until: now + (ready ? 5 : 1) * 60_000 };
  return ready;
}
export const forgetOutcomeCheck = () => {
  checked = undefined;
};

/** The quickest correct predicate for this outcome right now. */
export async function outcomeCondition(outcome: string | undefined, run: Run): Promise<string | null> {
  if (!outcome || !enforcementOutcomePredicate(outcome)) return null;
  return (await outcomeIndexReady(run)) ? indexedOutcomePredicate(outcome) : enforcementOutcomePredicate(outcome);
}

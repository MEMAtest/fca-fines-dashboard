import { createHash } from "node:crypto";
import { enforcementFinesOnlyPredicate } from "./enforcementOutcomeSql.js";

/**
 * Whether a record's wording says a fine was imposed. Reading the wording of
 * every record takes seconds, so Postgres keeps the answers in a partial index.
 *
 * The index calls a database function made from this exact text, and both carry
 * a fingerprint of it. A changed rule therefore looks for a new index, and Ask
 * reads the wording directly until that index has been built.
 */
export const FINE_WORDING_SQL = `((regulator='BaFin' AND summary ~* 'Geldbuß(en|e).{0,120}(Euro|EUR)')
 OR (concat_ws(' ',breach_type,breach_categories::text,summary) ~* 'fine|penalt|monetary.sanction|penalis|penaliz' AND coalesce(summary,'') !~* 'any fine (is|are) not|fine (is|was) not confirmed' AND ${enforcementFinesOnlyPredicate()}))`;

const body = `\nBEGIN\n RETURN coalesce(${FINE_WORDING_SQL}, false);\nEND;\n`;
const fingerprint = createHash("sha256").update(body).digest("hex").slice(0, 10);
export const FINE_WORDING_FUNCTION = "ask_fine_wording_" + fingerprint;
export const FINE_WORDING_INDEX = "idx_canonical_ask_fine_" + fingerprint;
const RECORDS = "public.all_regulatory_fines_canonical";
// FCA fines go by amount, and tagged penalties need no reading, so neither is indexed.
const wanted = `regulator <> 'FCA' AND (breach_categories ? 'MONETARY_PENALTY') IS NOT TRUE AND public.${FINE_WORDING_FUNCTION}(regulator, breach_type, breach_categories, summary)`;

/** Records whose wording says a fine was imposed, read from the index. */
export const FINE_WORDING_IDS_SQL = `id IN (SELECT id FROM ${RECORDS} WHERE ${wanted})`;

// concat_ws is only marked STABLE because it accepts any type. With text alone
// its result never changes, so IMMUTABLE is safe. Never replace this function:
// refreshing the records would leave old answers in the index.
export const CREATE_FINE_WORDING_FUNCTION = `CREATE FUNCTION public.${FINE_WORDING_FUNCTION}(regulator text, breach_type text, breach_categories jsonb, summary text)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE PARALLEL SAFE COST 5000 AS $fine_wording$${body}$fine_wording$`;
export const CREATE_FINE_WORDING_INDEX = `CREATE INDEX CONCURRENTLY ${FINE_WORDING_INDEX} ON ${RECORDS} (id) WHERE ${wanted}`;

const READY_SQL = `SELECT count(*)::int n FROM pg_index i
 JOIN pg_class c ON c.oid = i.indexrelid JOIN pg_namespace s ON s.oid = c.relnamespace AND s.nspname = 'public'
 JOIN pg_proc p ON p.proname = $2 AND p.pronamespace = s.oid AND p.prosrc = $3
 WHERE c.relname = $1 AND i.indisvalid AND i.indisready AND i.indrelid = to_regclass('${RECORDS}') AND strpos(pg_get_indexdef(i.indexrelid), $2) > 0`;

type Run = (text: string, params: string[]) => Promise<Iterable<unknown>>;
let checked: { ready: boolean; until: number } | undefined;

/** True when the index for this exact rule is in place. Anything else means reading the wording directly. */
export async function fineWordingReady(run: Run, now = Date.now()): Promise<boolean> {
  if (checked && now < checked.until) return checked.ready;
  let ready = false;
  try {
    const [row] = [...(await run(READY_SQL, [FINE_WORDING_INDEX, FINE_WORDING_FUNCTION, body]))] as { n: number }[];
    ready = row?.n === 1;
  } catch {
    // Slower, but still correct.
  }
  checked = { ready, until: now + (ready ? 5 : 1) * 60_000 };
  return ready;
}
export const forgetFineWordingCheck = () => {
  checked = undefined;
};

import { NameIndex, type NameRow } from "../../src/data/askNames.js";
import { PUBLIC_REGULATOR_CODES } from "../../src/data/regulatorCoverage.js";

type Run = (text: string, params: string[][]) => Promise<Iterable<unknown>>;
const MAX_AGE_MS = 30 * 60_000;
let held: { index: NameIndex; at: number } | undefined;
let loading: Promise<NameIndex> | undefined;

/** Every name on the public records, held in memory and refreshed every half hour. */
export async function askNameIndex(run: Run, now = Date.now()): Promise<NameIndex> {
  if (held && now - held.at < MAX_AGE_MS) return held.index;
  loading ??= (async () => {
    try {
      const rows = await run(
        `SELECT lower(trim(firm_individual)) raw, min(trim(firm_individual)) AS name, count(*)::int n
 FROM public.all_regulatory_fines_trusted WHERE regulator = ANY($1::text[]) AND length(trim(firm_individual)) > 1 GROUP BY 1`,
        [[...PUBLIC_REGULATOR_CODES]],
      );
      held = { index: new NameIndex(rows as Iterable<NameRow>), at: now };
      return held.index;
    } catch (error) {
      // An index that is a little old still answers questions correctly.
      if (held) return held.index;
      throw error;
    } finally {
      loading = undefined;
    }
  })();
  return loading;
}

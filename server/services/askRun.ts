import type { Run } from "./askService.js";

interface Database {
  unsafe(text: string, params: never[]): PromiseLike<unknown>;
  begin<T>(work: (tx: { unsafe(text: string, params?: never[]): PromiseLike<unknown> }) => Promise<T>): Promise<unknown>;
}

/** Postgres: no space left (its shared memory counts as a disk), and out of memory. */
const NO_ROOM = new Set(["53100", "53200"]);

/**
 * Runs Ask's questions. When the database is busy it can run short of the memory
 * that parallel workers share, and the question fails. The same question without
 * them needs none, so it is asked once more that way.
 */
export const askRun = (sql: Database): Run => async (text, params) => {
  try {
    return (await sql.unsafe(text, params)) as never;
  } catch (error) {
    if (!NO_ROOM.has((error as { code?: string }).code ?? "")) throw error;
    return (await sql.begin(async (tx) => {
      await tx.unsafe("SET LOCAL max_parallel_workers_per_gather = 0");
      return tx.unsafe(text, params);
    })) as never;
  }
};

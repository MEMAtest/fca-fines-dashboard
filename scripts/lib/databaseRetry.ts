/**
 * The scheduled jobs reach the database from GitHub's machines, and now and then the first connection
 * never opens (14 and 21 December 2026). Trying again a little later is enough; any other fault is reported at once.
 */
const CONNECTION_FAULT = /ETIMEDOUT|ECONNRESET|ECONNREFUSED|EHOSTUNREACH|EAI_AGAIN|timeout exceeded when trying to connect|connection terminated/i;

export const isConnectionFault = (error: unknown) => {
  const { code = "", message = String(error) } = (error ?? {}) as { code?: string; message?: string };
  return CONNECTION_FAULT.test(`${code} ${message}`);
};

export async function withDatabaseRetry<T>(
  operation: () => Promise<T>,
  { waits = [5_000, 15_000, 30_000, 60_000], sleep = (ms: number) => new Promise<void>((resolve) => { setTimeout(resolve, ms); }) } = {},
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await operation();
    } catch (error) {
      if (attempt >= waits.length || !isConnectionFault(error)) throw error;
      console.warn(`  Database did not answer (attempt ${attempt + 1}); trying again in ${waits[attempt]! / 1000}s`);
      await sleep(waits[attempt]!);
    }
  }
}

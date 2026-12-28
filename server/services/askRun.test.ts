import { expect, it } from "vitest";
import { askRun } from "./askRun.js";

const failing = (code: string) => {
  const asked: string[] = [];
  return { asked, sql: {
    unsafe: async () => { throw Object.assign(new Error("busy"), { code }); },
    begin: async (work: (tx: never) => Promise<unknown>) => work({ unsafe: async (text: string) => { asked.push(text); return [{ answer: 1 }]; } } as never),
  } as never };
};
it("asks again without parallel workers when their shared memory runs out", async () => {
  const { sql, asked } = failing("53100");
  expect(await askRun(sql)("SELECT 1", [])).toEqual([{ answer: 1 }]);
  expect(asked).toEqual(["SET LOCAL max_parallel_workers_per_gather = 0", "SELECT 1"]);
});
it("reports any other failure", async () => {
  await expect(askRun(failing("57014").sql)("SELECT 1", [])).rejects.toThrow("busy");
});

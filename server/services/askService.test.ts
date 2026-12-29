import { beforeEach, expect, it } from "vitest";
import { forgetAnswers } from "./askAnswerCache.js";
import { answerAsk } from "./askService.js";
import { FINE_WORDING_FUNCTION, forgetFineWordingCheck } from "./fineWordingIndex.js";

beforeEach(() => { forgetAnswers(); forgetFineWordingCheck(); });

/** Answers as the database would, and keeps every question that reads the records. */
function database(n: number, ready = true) {
  const asked: string[] = [];
  const run = async (text: string) => {
    if (text.includes("pg_index")) return [{ n: ready ? 1 : 0 }];
    if (!text.startsWith("WITH base AS")) return [];
    asked.push(text);
    return [{ answer: { n, priced: n, total: 0, regulators: [], years: [], names: [], themes: [], sectors: [], records: [] } }];
  };
  return { asked, run: run as never };
}

it.each([["payments fines", 5], ["payments fines 1999", 0]])("reads the index for every count behind “%s”, not only the first", async (ask, n) => {
  const { asked, run } = database(n);
  expect((await answerAsk(run, { ask, askKind: "fines" })).status).toBe(200);
  expect(asked.length).toBeGreaterThan(1);
  for (const text of asked) expect(text).toContain(FINE_WORDING_FUNCTION);
});

it("reads the wording itself until the index is built", async () => {
  const { asked, run } = database(5, false);
  await answerAsk(run, { ask: "payments fines", askKind: "fines" });
  for (const text of asked) expect(text).not.toContain(FINE_WORDING_FUNCTION);
});

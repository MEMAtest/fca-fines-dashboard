import { beforeEach, expect, it, vi } from "vitest";
import type { Answer } from "../../src/data/ask.js";
import { answerKey, forgetAnswers, keptAnswer } from "./askAnswerCache.js";
import { requestFor } from "./askService.js";

const answer = (n: number) => ({ n, records: [] }) as unknown as Answer;
beforeEach(forgetAnswers);

it("keeps a broad answer for half an hour, then looks again", async () => {
  const fresh = vi.fn().mockResolvedValueOnce(answer(1)).mockResolvedValueOnce(answer(2));
  const none = async () => undefined;
  expect((await keptAnswer("k", fresh, 0, none)).n).toBe(1);
  expect((await keptAnswer("k", fresh, 29 * 60_000, none)).n).toBe(1);
  expect((await keptAnswer("k", fresh, 31 * 60_000, none)).n).toBe(2);
});
it("shares answers between servers, and still answers when the store is down", async () => {
  const store = new Map<string, unknown>();
  const shared = async () => ({ get: async (key: string) => store.get(key), set: async (key: string, value: unknown) => void store.set(key, value) });
  await keptAnswer("k", async () => answer(1), 0, shared);
  forgetAnswers();
  expect((await keptAnswer("k", async () => answer(9), 1000, shared)).n).toBe(1);
  expect((await keptAnswer("other", async () => answer(3), 0, async () => { throw new Error("down"); })).n).toBe(3);
});
it("does not keep a failed answer", async () => {
  const none = async () => undefined;
  await expect(keptAnswer("k", async () => { throw new Error("busy"); }, 0, none)).rejects.toThrow("busy");
  expect((await keptAnswer("k", async () => answer(4), 0, none)).n).toBe(4);
});
it("uses a key that changes with the rule and never shows what was typed", () => {
  const key = answerKey({ text: "SELECT 1", params: ["Alex Example"] });
  expect(key).toMatch(/^[0-9a-f]{64}$/);
  expect(answerKey({ text: "SELECT 2", params: ["Alex Example"] })).not.toBe(key);
});
it("asks for exactly what the page asks for", () => {
  expect(requestFor('ask=1&q="Barclays PLC" actions&scope=group&kind=bans&want=when')).toEqual({ ask: '"Barclays PLC" actions', askScope: "group", askKind: "bans", askYear: "" });
  expect(requestFor("ask=1&q=FCA fines 2025")).toEqual({ ask: "FCA fines 2025", askScope: "company", askKind: "fines", askYear: "" });
});

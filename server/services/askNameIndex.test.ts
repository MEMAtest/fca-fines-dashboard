import { beforeEach, expect, it, vi } from "vitest";

const row = { raw: "monzo bank limited", name: "Monzo Bank Limited", n: 1 };
beforeEach(() => vi.resetModules());
const load = async () => (await import("./askNameIndex.js")).askNameIndex;

it("loads the names once for several visitors, then refreshes them", async () => {
  const askNameIndex = await load();
  const run = vi.fn(async () => [row]);
  const [a, b] = await Promise.all([askNameIndex(run, 0), askNameIndex(run, 0)]);
  expect(a).toBe(b);
  expect(run).toHaveBeenCalledTimes(1);
  await askNameIndex(run, 60_000);
  expect(run).toHaveBeenCalledTimes(1);
  await askNameIndex(run, 31 * 60_000);
  expect(run).toHaveBeenCalledTimes(2);
});
it("keeps answering from the last list if the database is briefly away", async () => {
  const askNameIndex = await load();
  const first = await askNameIndex(async () => [row], 0);
  expect(await askNameIndex(async () => { throw Error("away"); }, 31 * 60_000)).toBe(first);
});
it("reports the failure when there is no list yet, and tries again next time", async () => {
  const askNameIndex = await load();
  await expect(askNameIndex(async () => { throw Error("away"); }, 0)).rejects.toThrow("away");
  expect((await askNameIndex(async () => [row], 0)).size).toBe(1);
});

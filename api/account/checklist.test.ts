import { beforeEach, describe, expect, it, vi } from "vitest";
import type { VercelRequest, VercelResponse } from "@vercel/node";

const db = vi.hoisted(() => ({ rows: new Map<string, { work: unknown; saved_at: string }>(), members: new Set([7]), member: 7 as number | null, down: false, saves: 0 }));
vi.mock("../../server/db.js", () => ({
  getSqlClient: () => async (text: string, params: unknown[]) => {
    if (db.down) throw new Error("database down");
    const key = `${params[0]}/${params[1]}`;
    if (text.startsWith("SELECT work")) return db.rows.has(key) ? [db.rows.get(key)] : [];
    if (text.startsWith("SELECT email")) return db.members.has(Number(params[0])) ? [{ email: "reader@example.com" }] : [];
    const same = (base: unknown) => db.rows.get(key)?.saved_at === base;
    if (text.startsWith("DELETE")) { if (same(params[2])) db.rows.delete(key); return []; }
    if (db.rows.has(key) && !same(params[3])) return [];
    const row = { work: JSON.parse(String(params[2])), saved_at: `2026-12-28T10:00:00.${100 + (db.saves += 1)}Z` };
    db.rows.set(key, row);
    return [row];
  },
}));
vi.mock("../../server/services/exportAccount.js", async (original) => ({
  ...(await original<typeof import("../../server/services/exportAccount.js")>()),
  readSession: () => db.member,
}));
import handler from "./checklist.js";

const work = { onboarding: { answers: { customer: "company" }, done: ["verify-company"], points: { "verify-company": [0, 2] }, notes: { "verify-company": "Seen the register entry" } } };

async function call(method: string, { query = {}, body }: { query?: object; body?: unknown } = {}) {
  const seen = { status: 0, body: undefined as any };
  const res = { setHeader: () => res, status: (code: number) => { seen.status = code; return res; }, json: (value: unknown) => { seen.body = value; return res; }, end: () => res };
  await handler({ method, query, body, headers: { "content-type": "application/json", host: "regactions.com", origin: "https://regactions.com" } } as unknown as VercelRequest, res as unknown as VercelResponse);
  return seen;
}

describe("a saved checklist", () => {
  beforeEach(() => { db.rows.clear(); db.member = 7; db.down = false; db.saves = 0; vi.spyOn(console, "error").mockImplementation(() => undefined); });

  it("comes back as it was saved, for that country only", async () => {
    expect((await call("POST", { body: { country: "IR", work } })).status).toBe(200);
    expect((await call("GET", { query: { country: "IR" } })).body.saved).toEqual({ work, savedAt: "2026-12-28T10:00:00.101Z" });
    expect((await call("GET", { query: { country: "GB" } })).body.saved).toBeNull();
  });

  it("belongs to one reader", async () => {
    await call("POST", { body: { country: "IR", work } });
    db.member = 8;
    expect((await call("GET", { query: { country: "IR" } })).body.saved).toBeNull();
  });

  it("asks a signed-out or deleted reader to sign in, and keeps nothing", async () => {
    for (const member of [null, 99]) {
      db.member = member;
      expect((await call("POST", { body: { country: "IR", work } })).status).toBe(401);
    }
    expect(db.rows.size).toBe(0);
  });

  it("removes the record once it is empty", async () => {
    const { savedAt: base } = (await call("POST", { body: { country: "IR", work } })).body;
    expect((await call("POST", { body: { country: "IR", work: {}, base } })).body).toEqual({ ok: true, savedAt: null });
    expect(db.rows.size).toBe(0);
  });

  it("never writes over, or removes, a copy the reader has not seen", async () => {
    const first = (await call("POST", { body: { country: "IR", work } })).body.savedAt;
    const second = (await call("POST", { body: { country: "IR", work, base: first } })).body.savedAt;
    expect(second).not.toBe(first);
    for (const body of [{ country: "IR", work }, { country: "IR", work, base: first }, { country: "IR", work: {}, base: first }]) {
      expect(await call("POST", { body })).toEqual({ status: 409, body: { error: "newer_copy", saved: { work, savedAt: second } } });
    }
  });

  it("refuses anything that is not a checklist", async () => {
    const notes = Object.fromEntries(Array.from({ length: 200 }, (_, i) => [`n${i}`, "x".repeat(500)]));
    for (const body of [undefined, { country: "Iran", work }, { country: "IR", work: { other: work.onboarding } }, { country: "IR", work: { onboarding: { ...work.onboarding, extra: 1 } } }, { country: "IR", work: { onboarding: { ...work.onboarding, notes } } }]) {
      expect((await call("POST", { body })).status).toBe(400);
    }
    expect((await call("GET", { query: { country: "iran" } })).status).toBe(400);
    expect(db.rows.size).toBe(0);
  });

  it("says so when the database is down", async () => {
    db.down = true;
    expect((await call("GET", { query: { country: "IR" } })).status).toBeGreaterThanOrEqual(500);
  });
});

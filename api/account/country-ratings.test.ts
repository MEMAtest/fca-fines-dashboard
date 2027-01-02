import { beforeEach, describe, expect, it, vi } from "vitest";
import type { VercelRequest, VercelResponse } from "@vercel/node";

type Row = Record<string, unknown>;
const db = vi.hoisted(() => ({ rows: [] as Array<Record<string, unknown>>, members: new Set([7, 8]), member: 7 as number | null, down: false }));
vi.mock("../../server/db.js", () => ({
  getSqlClient: () => async (text: string, params: unknown[]): Promise<Row[]> => {
    if (db.down) throw new Error("database down");
    if (text.startsWith("SELECT email")) return db.members.has(Number(params[0])) ? [{ email: "reader@example.com" }] : [];
    if (text.startsWith("SELECT id")) return db.rows.filter((row) => row.member === params[0]).reverse();
    if (!text.startsWith("INSERT")) throw new Error(`unexpected: ${text}`);
    const [member, country, level, reason, review_on, seen] = params;
    const row = { id: String(db.rows.length + 1), member, country, level, reason, review_on, seen: JSON.parse(String(seen)), created_at: "2026-12-29T10:00:00.000Z" };
    db.rows.push(row);
    return [row];
  },
}));
vi.mock("../../server/services/exportAccount.js", async (original) => ({
  ...(await original<typeof import("../../server/services/exportAccount.js")>()),
  readSession: () => db.member,
}));
import handler from "./country-ratings.js";

async function call(method: string, body?: unknown) {
  const seen = { status: 0, body: undefined as any };
  const res = { setHeader: () => res, status: (code: number) => { seen.status = code; return res; }, json: (value: unknown) => { seen.body = value; return res; }, end: () => res };
  await handler({ method, query: {}, body, headers: { "content-type": "application/json", host: "regactions.com", origin: "https://regactions.com" } } as unknown as VercelRequest, res as unknown as VercelResponse);
  return seen;
}
// A review date must be ahead of today: a fixed one started refusing these decisions once it passed.
const reviewOn = new Date(Date.now() + 180 * 86_400_000).toISOString().slice(0, 10);
const good = { country: "PA", level: "high", reason: "No local staff to check papers", reviewOn, account: "reader@example.com" };

describe("a firm's own country ratings", () => {
  beforeEach(() => { db.rows.length = 0; db.member = 7; db.down = false; vi.spyOn(console, "error").mockImplementation(() => undefined); });

  it("keeps every decision, with what our rating was that day", async () => {
    await call("POST", good);
    await call("POST", { ...good, level: null, reason: "We opened an office there", reviewOn: null });
    const { decisions } = (await call("GET")).body;
    expect(decisions.map((item: { id: number; level: string | null }) => [item.id, item.level])).toEqual([[2, null], [1, "high"]]);
    expect(decisions[1]).toMatchObject({ reason: good.reason, reviewOn, seen: { score: expect.any(Number), lists: expect.arrayContaining(["US drug list"]) } });
  });

  it("belongs to one reader", async () => {
    await call("POST", good);
    db.member = 8;
    expect((await call("GET")).body.decisions).toEqual([]);
  });

  it("asks a signed-out or deleted reader to sign in, and keeps nothing", async () => {
    for (const member of [null, 99]) {
      db.member = member;
      expect((await call("POST", good)).status).toBe(401);
      expect((await call("GET")).status).toBe(401);
    }
    expect(db.rows).toHaveLength(0);
  });

  it("refuses a rating without a real country, level, reason or date, or with our side filled in by the page", async () => {
    for (const change of [{ country: "ZZ" }, { country: "pa" }, { level: "fine" }, { reason: "   x  " }, { reason: "x".repeat(601) }, { reviewOn: "2027-02-31" }, { reviewOn: "0026-05-03" }, { reviewOn: "2026-01-01" }, { reviewOn: "2999-01-01" }, { seen: { score: 0 } }]) {
      expect((await call("POST", { ...good, ...change })).status).toBe(400);
    }
    expect(db.rows).toHaveLength(0);
  });

  it("saves nothing when another tab has changed who is signed in", async () => {
    expect(await call("POST", { ...good, account: "other@example.com" })).toMatchObject({ status: 409, body: { error: "other_account" } });
    expect(db.rows).toHaveLength(0);
    expect((await call("GET")).body.email).toBe("reader@example.com");
  });

  it("says so when the database is down", async () => {
    db.down = true;
    expect((await call("GET")).status).toBe(503);
    expect((await call("POST", good)).status).toBe(503);
  });
});

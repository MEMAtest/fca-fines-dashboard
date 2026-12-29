import { describe, expect, it } from "vitest";
import type { Sql } from "postgres";
import { applyAmfSplits, type AmfSplit } from "../../corrections/amfSplits.js";
import { amfPartySummary } from "../lib/amfFines.js";
import { loadVerifiedNameIds } from "../lib/protectVerifiedAmounts.js";

interface Stored { i: number; firm: string; category: string; amount: number; summary: string }
interface Start { stored?: Stored[]; amount: number | null; totals?: number[]; byHand?: number; suppressed?: boolean; insertFails?: boolean }

/** Just enough of the database to follow one notice: its rows, its totals and what is suppressed. */
function fakeDb(start: Start) {
  const state = { stored: start.stored ?? [], rows: [] as string[], byHand: start.byHand, totals: start.totals ?? [], suppressed: Boolean(start.suppressed) };
  const run = (db: typeof state) => (text: string, args: unknown[] = []) => {
    const reply = (rows: unknown[], count = rows.length) => Promise.resolve(Object.assign(rows, { count }));
    if (/^SELECT amount::float/.test(text)) return reply([{ amount: start.amount }]);
    if (/regulatory_case_suppressions WHERE/.test(text)) return reply(db.suppressed ? [{}] : []);
    if (/^SELECT amount_original.*<> 'verified_override'/.test(text)) return reply(db.totals.map((amount) => ({ amount })));
    if (/^SELECT \(raw_payload/.test(text)) return reply(db.stored);
    if (/^SELECT amount_original.*= 'verified_override'/.test(text)) return reply(db.byHand === undefined ? [] : [{ amount: db.byHand }]);
    if (/^INSERT INTO eu_fines/.test(text)) {
      if (start.insertFails && db.rows.length === 1) return reply([]);
      db.rows.push(`${args[1]}=${args[3]}`);
      return reply([{ id: `part-${db.rows.length}` }]);
    }
    if (/^INSERT INTO public\.regulatory_case_suppressions/.test(text)) { db.suppressed = true; return reply([], 1); }
    if (/^UPDATE eu_fines SET firm_individual/.test(text)) {
      const row = db.stored.find((r) => r.i === args[1]);
      if (row) Object.assign(row, { firm: args[2], category: args[3], amount: args[4], summary: args[6] });
      return reply([], row ? 1 : 0);
    }
    if (/^DELETE FROM public\.regulatory_amount_overrides/.test(text)) { const n = db.totals.length + (db.byHand !== undefined && db.byHand === args[1] ? 1 : 0); db.totals = []; if (db.byHand === args[1]) db.byHand = undefined; return reply([], n); }
    throw new Error(`unexpected query: ${text.slice(0, 80)}`);
  };
  const sql = {
    unsafe: run(state),
    begin: async (work: (tx: unknown) => Promise<void>) => {
      const draft = structuredClone(state);
      await work({ unsafe: run(draft) });
      Object.assign(state, draft);
    },
  };
  return { sql: sql as unknown as Sql, state };
}

const split: AmfSplit = {
  originalId: "o1", expectedAmount: 380000, decisionDate: "2026-12-10", noticeUrl: "https://example.org/n", lead: "The Committee fined Alpha and its director.",
  parts: [{ firm: "Alpha", category: "Company", amount: 300000 }, { firm: "B. Person", category: "Individual", amount: 80000 }],
};
const storedParts = (first: Partial<Stored> = {}): Stored[] => split.parts.map((p, i) => ({ i, ...p, summary: amfPartySummary({ name: p.firm, amount: p.amount }, split.lead), ...(i === 0 ? first : {}) }));
const go = (db: ReturnType<typeof fakeDb>, apply = true, sp = split) => applyAmfSplits(db.sql, [sp], apply, () => {});

describe("one row per party fined in an AMF decision", () => {
  it("writes each party's own fine and removes the machine-made total that would hide it", async () => {
    const db = fakeDb({ amount: 380000, totals: [380000] });
    expect(await go(db)).toEqual({ changed: 1, failures: [] });
    expect(db.state).toMatchObject({ rows: ["Alpha=300000", "B. Person=80000"], totals: [], suppressed: true });
  });

  it("changes nothing in a dry run", async () => {
    const db = fakeDb({ amount: 380000, totals: [380000] });
    expect(await go(db, false)).toEqual({ changed: 1, failures: [] });
    expect(db.state).toMatchObject({ rows: [], totals: [380000], suppressed: false });
  });

  it("repairs a notice split earlier that still shows its total, then has nothing left to do", async () => {
    const db = fakeDb({ amount: 380000, totals: [380000], suppressed: true, stored: storedParts() });
    expect(await go(db)).toEqual({ changed: 1, failures: [] });
    expect(db.state).toMatchObject({ rows: [], totals: [], suppressed: true });
    expect(await go(db)).toEqual({ changed: 0, failures: [] });
  });

  it("stops when a person set the amount, or the stored amount is not the expected one", async () => {
    const byHand = fakeDb({ amount: 380000, byHand: 380000 });
    expect((await go(byHand)).failures[0]).toMatch(/set by hand/);
    const moved = fakeDb({ amount: 999, totals: [380000] });
    expect((await go(moved)).failures[0]).toMatch(/not the expected/);
    expect([byHand.state.rows, moved.state.rows, moved.state.totals]).toEqual([[], [], [380000]]);
  });

  it("replaces an amount set by hand only when the split says which one", async () => {
    const db = fakeDb({ amount: 380000, byHand: 380000 });
    expect(await go(db, true, { ...split, replacesAmountSetByHand: 380000 })).toEqual({ changed: 1, failures: [] });
    expect(db.state.byHand).toBeUndefined();
    const other = fakeDb({ amount: 380000, byHand: 999 });
    expect((await go(other, true, { ...split, replacesAmountSetByHand: 380000 })).failures[0]).toMatch(/set by hand/);
    expect(other.state).toMatchObject({ byHand: 999, rows: [] });
  });

  it("brings a stored party into line when its fine or name is corrected later", async () => {
    const db = fakeDb({ amount: 380000, suppressed: true, stored: storedParts({ firm: "Old name", amount: 250000 }) });
    expect(await go(db)).toEqual({ changed: 1, failures: [] });
    expect(JSON.parse(JSON.stringify(db.state.stored))).toEqual(storedParts());
    expect(await go(db)).toEqual({ changed: 0, failures: [] });
    const lost = fakeDb({ amount: 380000, suppressed: true, stored: storedParts().slice(0, 1) });
    expect((await go(lost)).failures[0]).toMatch(/1 rows stored for 2 parties/);
  });

  it("leaves everything as it was if one party cannot be written", async () => {
    const db = fakeDb({ amount: 380000, totals: [380000], insertFails: true });
    expect((await go(db)).failures[0]).toMatch(/rolled back/);
    expect(db.state).toMatchObject({ rows: [], totals: [380000], suppressed: false });
  });
});

it("knows which stored names a person corrected, so the nightly run keeps them", () => {
  expect(loadVerifiedNameIds("eu_fines")).toContain("9cb1b991-2361-4b36-8be5-a4b5f481c4b6");
  expect(loadVerifiedNameIds("fca_fines")).not.toContain("9cb1b991-2361-4b36-8be5-a4b5f481c4b6");
});

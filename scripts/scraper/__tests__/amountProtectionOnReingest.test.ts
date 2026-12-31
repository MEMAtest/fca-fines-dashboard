import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { upsertEuFines, type DbReadyRecord } from "../lib/euFineHelpers.js";

// Zenco (DNB) is a verified amount correction in verifiedAmountCorrections.json.
const CORRECTED_ID = "f3456dbe-4a79-4407-970e-204a94e1630e";

function record(amount: number): DbReadyRecord {
  return {
    contentHash: "hash-1", regulator: "DNB", regulatorFullName: "DNB", countryCode: "NL", countryName: "Netherlands",
    firmIndividual: "Zenco", firmCategory: null, amount, currency: "EUR", amountEur: amount, amountGbp: amount,
    dateIssued: "2024-08-08", yearIssued: 2024, monthIssued: 8, breachType: "OTHER", breachCategories: [],
    summary: "s", finalNoticeUrl: "u", sourceUrl: "u", rawPayload: "{}",
  } as unknown as DbReadyRecord;
}

function fakeSql(existing: { id: string; amount: number | null; reviewed: boolean } | null) {
  const upserts: Array<{ text: string; values: unknown[] }> = [];
  const sql = ((strings: TemplateStringsArray, ...values: unknown[]) => {
    const text = strings.join("?");
    if (text.includes("FROM eu_fines e WHERE e.content_hash")) return Promise.resolve(existing ? [existing] : []);
    upserts.push({ text, values });
    return Promise.resolve([{ inserted: false }]);
  }) as unknown as Parameters<typeof upsertEuFines>[0];
  (sql as unknown as { json: (v: unknown) => unknown }).json = (v) => v;
  (sql as unknown as { unsafe: () => Promise<unknown[]> }).unsafe = async () => [];
  return { sql, upserts };
}

/** Evaluate the CASE guards the way Postgres would: the first `WHEN ?` whose bound value is true wins. */
function protectedFlagUsed(upsert: { text: string; values: unknown[] }) {
  const idx = upsert.text.indexOf("amount = CASE");
  const before = upsert.text.slice(0, idx);
  const placeholderNo = (before.match(/\?/g) ?? []).length;
  return upsert.values[placeholderNo] === true;
}

describe("re-ingest keeps verified amounts", () => {
  it("keeps the amount of a row with a verified correction and logs the skip", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const { sql, upserts } = fakeSql({ id: CORRECTED_ID, amount: 75_000, reviewed: false });
    await upsertEuFines(sql, [record(75_000_000)]);
    expect(upserts).toHaveLength(1);
    expect(upserts[0].text).toContain("WHEN ? THEN eu_fines.amount");
    expect(upserts[0].text).toContain("WHEN ? THEN eu_fines.amount_eur");
    expect(upserts[0].text).toContain("WHEN ? THEN eu_fines.amount_gbp");
    expect(protectedFlagUsed(upserts[0])).toBe(true);
    expect(log.mock.calls.flat().join("\n")).toMatch(/Kept stored amount.*verified correction.*skipped incoming 75000000 vs stored 75000/);
    log.mockRestore();
  });

  it("keeps the amount of a row with an open or closed amount review", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const { sql, upserts } = fakeSql({ id: "11111111-1111-1111-1111-111111111111", amount: null, reviewed: true });
    await upsertEuFines(sql, [record(500_000_000)]);
    expect(protectedFlagUsed(upserts[0])).toBe(true);
    log.mockRestore();
  });

  it("still updates the amount of an unprotected row", async () => {
    const { sql, upserts } = fakeSql({ id: "22222222-2222-2222-2222-222222222222", amount: 10, reviewed: false });
    await upsertEuFines(sql, [record(20)]);
    expect(protectedFlagUsed(upserts[0])).toBe(false);
  });

  it("keeps a stored fine, and the text it was read from, when a run finds none", async () => {
    const stored = { id: "22222222-2222-2222-2222-222222222222", amount: 10, reviewed: false };
    const keep = (upsert: { text: string; values: unknown[] }) => {
      const before = upsert.text.slice(0, upsert.text.indexOf("AND EXCLUDED.amount IS NULL"));
      return upsert.values[(before.match(/\?/g) ?? []).length - 1];
    };
    const byDefault = fakeSql(stored);
    await upsertEuFines(byDefault.sql, [{ ...record(0), amount: null }]);
    expect(keep(byDefault.upserts[0])).toBe(true);
    const off = fakeSql(stored);
    await upsertEuFines(off.sql, [{ ...record(0), amount: null }], { preserveExistingEnrichmentWhenIncomingAmountNull: false });
    expect(keep(off.upserts[0])).toBe(false);
  });

  it("leaves a stored case alone when its notice would not open, and still adds a new one", async () => {
    const run = async (held: boolean) => {
      const written: string[] = [];
      const sql = ((strings: TemplateStringsArray) => {
        const text = strings.join("?");
        if (text.includes("SELECT 1 FROM eu_fines e")) return Promise.resolve(held ? [{ one: 1 }] : []);
        if (text.includes("INSERT INTO eu_fines")) { written.push(text); return Promise.resolve([{ inserted: true }]); }
        return Promise.resolve([]);
      }) as unknown as Parameters<typeof upsertEuFines>[0];
      Object.assign(sql, { json: (v: unknown) => v, unsafe: async () => [] });
      return { result: await upsertEuFines(sql, [{ ...record(0), amount: null, noticeUnread: true }]), written: written.length };
    };
    expect(await run(true)).toEqual({ result: { inserted: 0, updated: 1, errors: 0 }, written: 0 });
    expect(await run(false)).toEqual({ result: { inserted: 1, updated: 0, errors: 0 }, written: 1 });
  });

  it("never lets a UK run without a figure take a stored fine off", () => {
    for (const file of ["scrapeUkEnforcement.ts", "scrapeFcaEnforcement.ts"]) {
      const source = readFileSync(resolve(process.cwd(), "scripts/scraper", file), "utf8");
      expect(source).toContain("amount_original = COALESCE(EXCLUDED.amount_original, uk_enforcement_actions.amount_original)");
      expect(source).not.toMatch(/amount_(?:original|gbp|eur) = EXCLUDED\./);
    }
  });
});

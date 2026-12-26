import { beforeEach, describe, expect, it, vi } from "vitest";

const sql = vi.fn(async (_query: string, _params?: unknown[]) => [] as unknown[]);
vi.mock("../db.js", () => ({ getSqlClient: () => sql }));

const { getUKEnforcementStats, listUKEnforcementActions, UK_ACTIONS_CTE } = await import("./ukEnforcement.js");

describe("UK enforcement figures", () => {
  beforeEach(() => sql.mockClear());

  it("counts and adds up the checked record, never the raw FCA rows", async () => {
    await getUKEnforcementStats();
    await listUKEnforcementActions({ regulator: "FCA" });
    expect(sql.mock.calls.length).toBeGreaterThan(4);
    for (const [query] of sql.mock.calls) {
      expect(query).toContain("FROM public.all_regulatory_fines_trusted AS record");
      expect(query).not.toMatch(/\bfca_fines\b/);
    }
  });

  it("uses verified amounts and says when one is still being checked", () => {
    expect(UK_ACTIONS_CTE).toContain("record.trusted_amount_gbp AS amount_gbp");
    expect(UK_ACTIONS_CTE).toContain("record.trusted_amount_eur AS amount_eur");
    expect(UK_ACTIONS_CTE).toContain("record.requires_amount_review");
    expect(UK_ACTIONS_CTE).not.toMatch(/record\.amount_(gbp|eur)/);
  });
});

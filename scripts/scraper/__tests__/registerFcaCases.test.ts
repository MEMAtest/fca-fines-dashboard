import { describe, expect, it, vi } from "vitest";
import { registerFcaCases } from "../lib/registerFcaCases.js";

describe("page ids for new FCA cases", () => {
  it("registers what is missing and points the case at its id", async () => {
    const calls: Array<{ text: string; values: unknown[] }> = [];
    const sql = vi.fn(async (parts: TemplateStringsArray, ...values: unknown[]) => {
      calls.push({ text: parts.join("?"), values });
      return calls.length === 1 ? [{ current_fingerprint: "abc", public_case_id: "id-1" }] : [];
    });
    expect(await registerFcaCases(sql as never)).toBe(1);
    expect(calls[0]!.text).toContain("canonical.regulator = 'FCA'");
    expect(calls[1]!.text).toContain("regulatory_case_aliases");
    expect(calls[1]!.values).toEqual(["abc", "id-1"]);
  });

  it("does nothing more when every case has one", async () => {
    const sql = vi.fn(async () => []);
    expect(await registerFcaCases(sql as never)).toBe(0);
    expect(sql).toHaveBeenCalledTimes(1);
  });
});

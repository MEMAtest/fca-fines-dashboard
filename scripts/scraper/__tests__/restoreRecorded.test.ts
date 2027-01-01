import { describe, expect, it } from "vitest";
import { restoreRecorded } from "../lib/outcomeNotes.js";

describe("names a person corrected", () => {
  it("stop being filed as unnamed, so pages show the name and not the headline", async () => {
    const calls: Array<{ text: string; values: string[][] }> = [];
    const sql = {
      unsafe: async (text: string, values: string[][]) => {
        calls.push({ text, values });
        return Object.assign([], { count: 0 });
      },
    } as unknown as Parameters<typeof restoreRecorded>[0];
    await restoreRecorded(sql);
    const typed = calls.find(({ text }) => text.includes("eu_fines") && text.includes("firm_category"))!;
    expect(typed.text).toContain("t.firm_category = 'Unnamed party'");
    const [, names, categories] = typed.values;
    expect(categories[names.indexOf("The Nasdaq Stock Market LLC")]).toBe("Firm");
    expect(categories[names.indexOf("Reliantco")]).toBe("Firm or Individual");
    expect(names.some((name) => /^unnamed/i.test(name))).toBe(false);
  });
});

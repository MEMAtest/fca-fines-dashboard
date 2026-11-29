import { describe, expect, it } from "vitest";
import { getCountryByIso2 } from "./countries.js";
import { NARRATIVES } from "./countryNarratives.js";
import {
  FATF_CHANGE_LOG,
  FATF_RECENT_CHANGES,
  FATF_LAST_PLENARY,
  FATF_NEXT_PLENARY_START,
  FATF_UPDATED_THIS_CYCLE,
  fatfChangesByCycle,
  isFatfListed,
} from "./fatfStatus.js";

describe("FATF plenary change-log (tracker Item 8)", () => {
  it("keeps FATF_RECENT_CHANGES scoped to the single latest cycle", () => {
    const dates = new Set(FATF_RECENT_CHANGES.map((c) => c.date));
    expect(dates.size).toBe(1);
  });

  it("includes the current cycle plus prior verified cycles in the full log", () => {
    const dates = new Set(FATF_CHANGE_LOG.map((c) => c.date));
    // Oct 2026 (current) + June 2026 + Feb 2026 + Oct 2025.
    expect(dates.size).toBeGreaterThanOrEqual(4);
    expect(dates.has("2026-10-30")).toBe(true);
    expect(dates.has("2026-06-19")).toBe(true);
    expect(dates.has("2026-02-13")).toBe(true);
    expect(dates.has("2025-10-24")).toBe(true);
  });

  it("resolves every change-log ISO2 against countries.ts", () => {
    for (const change of FATF_CHANGE_LOG) {
      expect(getCountryByIso2(change.iso2), change.iso2).toBeTruthy();
    }
  });

  it("groups cycles newest-first with human labels and split add/remove", () => {
    const cycles = fatfChangesByCycle();
    expect(cycles.length).toBeGreaterThanOrEqual(4);
    // Newest-first ordering.
    for (let i = 1; i < cycles.length; i += 1) {
      expect(cycles[i - 1].date >= cycles[i].date).toBe(true);
    }
    const oct = cycles.find((c) => c.date === "2026-10-30");
    expect(oct?.label).toBe("October 2026 plenary");
    expect(oct?.added).toEqual([]);
    expect(oct?.removed.map((c) => c.iso2).sort()).toEqual(["BG", "CD", "CI", "MC"]);
    const june = cycles.find((c) => c.date === "2026-06-19");
    expect(june?.label).toBe("June 2026 plenary");
    expect(june?.added.map((c) => c.iso2).sort()).toEqual(["BA", "IQ"]);
    expect(june?.removed.map((c) => c.iso2).sort()).toEqual(["DZ", "NA"]);
  });

  it("carries a concrete next-plenary start date for the countdown", () => {
    expect(FATF_NEXT_PLENARY_START).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    // Month precision until FATF publishes dates, and always after the last recorded plenary.
    expect(FATF_NEXT_PLENARY_START > FATF_LAST_PLENARY).toBe(true);
  });

  it("only flags jurisdictions that are still listed as updated at the latest plenary", () => {
    for (const iso2 of FATF_UPDATED_THIS_CYCLE) expect(isFatfListed(iso2), iso2).toBe(true);
  });

  describe("narratives are consistent with the latest recorded plenary", () => {
    const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    const latest = new Date(`${FATF_LAST_PLENARY}T00:00:00Z`);
    const latestKey = latest.getUTCFullYear() * 12 + latest.getUTCMonth();
    const sentences: Array<{ iso: string; text: string }> = [];
    const collect = (iso: string, value: unknown) => {
      if (typeof value === "string") for (const t of value.split(/(?<=[.!?])\s+/)) sentences.push({ iso, text: t });
      else if (Array.isArray(value)) value.forEach((v) => collect(iso, v));
    };
    for (const [iso, n] of Object.entries(NARRATIVES)) Object.values(n).forEach((v) => collect(iso, v));

    const monthYear = /(January|February|March|April|May|June|July|August|September|October|November|December) (\d{4})/g;
    const forward = /\b(next|upcoming|forthcoming|scheduled|ahead of|should be monitored|should be watched|monitor|watch|track|will be|is a key|checkpoint|milestone|expected)\b/i;
    const past = /\b(removed|removal|delist|delisting|added|placed|placement|was|were|reviewed|confirmed|as at|as of|concluded|expressed|said|kept)\b/i;

    it("never presents a plenary at or before the latest recorded one as upcoming", () => {
      const offenders = sentences.filter(({ text }) => {
        if (!/plenar/i.test(text) || /Annex I|MONEYVAL|on-site/i.test(text)) return false;
        if (!forward.test(text) || past.test(text)) return false;
        return [...text.matchAll(monthYear)].some((m) => Number(m[2]) * 12 + MONTHS.indexOf(m[1]) <= latestKey);
      });
      expect(offenders.map((o) => `${o.iso}: ${o.text}`)).toEqual([]);
    });

    it("never quotes a pre-latest plenary as the last/current FATF review date", () => {
      const offenders = sentences.filter(({ text }) =>
        /(last reviewed|reviewed as recently as|as at|as of|current as of|last review|review of)\b[^.]*\bJune 2026/i.test(text));
      expect(offenders.map((o) => `${o.iso}: ${o.text}`)).toEqual([]);
    });
  });
});

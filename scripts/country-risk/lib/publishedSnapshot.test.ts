import { afterEach, describe, expect, it, vi } from "vitest";
import history from "../../../src/data/scoreSnapshots.json" with { type: "json" };
import recordedParts from "../../data/scoreParts.json" with { type: "json" };
import * as methodology from "../../../src/data/countryRiskMethodology.js";
import { scoreParts } from "../../../src/data/scoreCauses.js";
import { publishedSnapshot } from "./publishedSnapshot.js";

const latest: { date: string; methodologyVersion?: string; scores: Record<string, number | undefined> } = history[history.length - 1];
const original = methodology.computeCountryRiskCurrent;
afterEach(() => vi.restoreAllMocks());

describe("published country snapshot", () => {
  it("reproduces all 218 countries at UTC noon in ISO order, including genuine provisional ratings", () => {
    const { date, version, rows } = publishedSnapshot();
    expect(date).toBe(latest.date);
    expect(version).toBe("4.3.0");
    expect(rows).toHaveLength(218);
    expect(rows.map(r => r.iso2)).toEqual(Object.keys(latest.scores).sort());
    expect(rows.every(r => r.asOf === `${date}T12:00:00.000Z` && r.methodologyVersion === version)).toBe(true);
    expect(Object.fromEntries(rows.map(r => [r.iso2, r.score]))).toEqual(latest.scores);
    expect(Object.fromEntries(rows.map(r => [r.iso2, scoreParts(r)]))).toEqual(recordedParts.parts);
    expect(rows.find(r => r.iso2 === "AS")).toMatchObject({
      status: "provisional", resultKind: "indicative-governance-proxy", band: "moderate",
    });
    expect(rows.find(r => r.iso2 === "IR")).toMatchObject({
      status: "provisional", resultKind: "provisional", pillars: { icrg: { score: 9.5 } },
    });
    expect(rows.find(r => r.iso2 === "GG")).toMatchObject({
      status: "provisional", resultKind: "provisional", pillars: { governance: { score: 2.9, coverageStatus: "estimated" } },
    });
    expect(rows.find(r => r.iso2 === "BY")).toMatchObject({
      status: "complete", minimumScore: { value: 7, applied: true },
    });
  });

  // Replace imported values only in this isolated test process; never edit either data file.
  function replace<T extends object, K extends keyof T>(object: T, key: K, value: T[K], error: RegExp) {
    const before = object[key];
    try {
      object[key] = value;
      expect(publishedSnapshot).toThrow(error);
    } finally {
      object[key] = before;
    }
  }

  it("rejects a malformed, duplicate, future, wrong-version or split-date release instead of falling back", () => {
    replace(latest, "date", "2026-02-30", /Invalid or unordered/);
    replace(latest, "date", history[history.length - 2].date, /Invalid or unordered/);
    replace(latest, "date", "9999-12-31", /Future/);
    replace(latest, "methodologyVersion", "4.0.0", /methodology mismatch/);
    replace(recordedParts, "date", "2020-01-01", /dates differ/);
  });

  it("rejects missing, added and substituted country codes", () => {
    const scores = { ...latest.scores };
    delete scores.BY;
    replace(latest, "scores", scores, /score country set/);
    replace(latest, "scores", { ...scores, ZZ: 7 }, /score country set/);
    const parts = { ...recordedParts.parts, ZZ: recordedParts.parts.BY };
    replace(recordedParts, "parts", parts, /parts country set/);
  });

  it("rejects altered headlines and component-only mismatches", () => {
    replace(history[history.length - 1].bands!, "GG", "low", /GG: published band mismatch/);
    replace(latest.scores, "BY", -1, /BY: published score mismatch/);
    replace(recordedParts.parts, "BY", recordedParts.parts.BY.slice(0, -1), /BY: published parts mismatch/);
  });

  it.each([
    ["status", "insufficient-data", /publication status/],
    ["band", null, /band mismatch/],
    ["resultKind", "indicative-governance-proxy", /result kind/],
    ["asOf", "2026-01-01", /calculation date/],
    ["iso2", "ZZ", /wrong country/],
  ] as const)("rejects an inconsistent computed %s", (key, value, error) => {
    vi.spyOn(methodology, "computeCountryRiskCurrent").mockImplementationOnce((iso, supplied) =>
      ({ ...original(iso, supplied), [key]: value }));
    expect(publishedSnapshot).toThrow(error);
  });
});

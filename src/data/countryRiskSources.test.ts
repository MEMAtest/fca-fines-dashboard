import { describe, expect, it } from "vitest";
import { CPI_YEAR } from "./cpiData.js";
import { COUNTRY_RISK_SOURCES, FATF_PLENARY_GRACE_WEEKS, countryRiskSourcesAsOf, countryRiskSourcesForMethodology, fatfListsCurrentBetweenPlenaries } from "./countryRiskSources.js";
import { FATF_NEXT_PLENARY_START, FATF_VERIFIED_AT } from "./fatfStatus.js";

describe("country-risk source registry", () => {
  it("keeps Transparency International CPI outside the scored core", () => {
    const cpi = COUNTRY_RISK_SOURCES.find((source) => source.id === "transparency-cpi");
    expect(CPI_YEAR).toBe("2025");
    expect(cpi).toMatchObject({ scored: false, state: "current" });
  });

  it("recognises deterministic sanctions evidence at its snapshot date", () => {
    const snapshot = COUNTRY_RISK_SOURCES.find((source) => source.id === "sanctions-regimes")!;
    const scored = countryRiskSourcesAsOf(new Date(snapshot.retrievedAt!)).filter((source) => source.scored);
    expect(scored.find((source) => source.id === "sanctions-regimes")?.state).toBe("current");
    expect(scored.find((source) => source.id === "sanctions-regimes")?.note)
      .toContain("not-independently-validated");
  });

  it("automatically marks feeds stale when their operational cadence is missed", () => {
    // Two years after the newest evidence here was gathered. A fixed day stops being the future: this test gates
    // the weekly update, and "1 January 2028" would have refused every update from late 2027.
    const newest = Math.max(...COUNTRY_RISK_SOURCES.map((source) => Date.parse(source.retrievedAt ?? "")).filter(Number.isFinite));
    const future = countryRiskSourcesAsOf(new Date(newest + 730 * 86_400_000));
    expect(future.find((source) => source.id === "fatf-lists")?.state).toBe("stale");
    expect(future.find((source) => source.id === "fatf-assessments")?.state).toBe("stale");
    for (const methodology of ["v2", "v3"] as const) {
      const wgi = countryRiskSourcesForMethodology(methodology).find(source => source.id === "world-bank-wgi")!;
      const wgiAfter = (days: number) =>
        countryRiskSourcesForMethodology(methodology, new Date(Date.parse(wgi.retrievedAt!) + days * 86_400_000))
          .find(source => source.id === "world-bank-wgi")?.state;
      expect(wgiAfter(400)).toBe("current");
      expect(wgiAfter(401)).toBe("stale");
    }
    expect(future.find((source) => source.id === "sanctions-regimes")?.state).toBe("stale");
  });

  it("keeps the FATF lists current between plenaries and stale once a plenary passes unchecked", () => {
    const state = (d: string) => countryRiskSourcesAsOf(new Date(d)).find((source) => source.id === "fatf-lists")?.state;
    const nextStart = new Date(FATF_NEXT_PLENARY_START).getTime();
    const day = (offset: number) => new Date(nextStart + offset * 86_400_000).toISOString();
    expect(state(FATF_VERIFIED_AT)).toBe("current");
    expect(state(day(-1))).toBe("current"); // weeks after the last check, still before the next plenary
    expect(state(day(FATF_PLENARY_GRACE_WEEKS * 7 - 1))).toBe("current"); // next plenary passed, FinCEN not yet published
    expect(state(day(FATF_PLENARY_GRACE_WEEKS * 7 + 2))).toBe("stale"); // nothing verified within the grace
    expect(fatfListsCurrentBetweenPlenaries("2020-01-01", new Date(FATF_VERIFIED_AT))).toBe(false); // checked before our plenary
  });

  it("distinguishes weighted pillars from minimums and provisional listing evidence", () => {
    const current = countryRiskSourcesForMethodology("v3", new Date("2026-08-20T00:00:00.000Z"));
    expect(current.find((source) => source.id === "fatf-lists")).toMatchObject({ scored: false });
    expect(current.find((source) => source.id === "sanctions-regimes")).toMatchObject({ scored: false });
    expect(current.find((source) => source.id === "sanctions-regimes")!.note).toContain("minimum rating");
    expect(current.find((source) => source.id === "fatf-assessments")).toMatchObject({ scored: true });
    expect(current.find((source) => source.id === "world-bank-wgi")).toMatchObject({ scored: true });
    const historical = countryRiskSourcesForMethodology("v2", new Date("2026-08-20T00:00:00.000Z"));
    expect(historical.find((source) => source.id === "fatf-lists")).toMatchObject({ scored: true });
    expect(historical.find((source) => source.id === "sanctions-regimes")).toMatchObject({ scored: true });
  });

  it("distinguishes the reviewed vintage, the provisional input and missing evidence", () => {
    const wgi = (iso2: string, m: "v2" | "v3" = "v3") =>
      countryRiskSourcesForMethodology(m, new Date("2026-12-29T00:00:00Z"), iso2)
        .find(source => source.id === "world-bank-wgi")!;
    expect(wgi("NG")).toMatchObject({
      effectiveAt: "2025", retrievedAt: "2026-12-28", state: "current", scored: true,
      sha256: "8e4754bda8b2be0b36d172c18a4caa634cb36fddd54145d16ab7316d22b3542c",
    });
    const supplement = countryRiskSourcesForMethodology("v3", new Date("2027-01-02T00:00:00Z"), "SO")
      .find(source => source.id === "world-bank-wgi")!;
    expect(supplement).toMatchObject({ effectiveAt: "2025", retrievedAt: "2027-01-01", state: "current", scored: true, sha256: null });
    expect(wgi("VA")).toMatchObject({
      effectiveAt: null, retrievedAt: null, state: "unavailable", scored: false, sha256: null,
    });
    expect(wgi("NG", "v2").sha256).not.toBe(wgi("NG").sha256);
    expect(COUNTRY_RISK_SOURCES.find(s => s.id === "world-bank-wgi")!.sha256).toBe(wgi("NG", "v2").sha256);
    expect(countryRiskSourcesAsOf(new Date(), "NG").find(s => s.id === "world-bank-wgi")!.sha256).toBe(wgi("NG").sha256);
  });
});

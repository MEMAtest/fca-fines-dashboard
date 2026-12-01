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
    const future = countryRiskSourcesAsOf(new Date("2028-01-01T00:00:00.000Z"));
    expect(future.find((source) => source.id === "fatf-lists")?.state).toBe("stale");
    expect(future.find((source) => source.id === "fatf-assessments")?.state).toBe("stale");
    expect(future.find((source) => source.id === "world-bank-wgi")?.state).toBe("stale");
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

  it("marks FATF listing and sanctions as overlays only in v3 metadata", () => {
    const current = countryRiskSourcesForMethodology("v3", new Date("2026-08-20T00:00:00.000Z"));
    expect(current.find((source) => source.id === "fatf-lists")).toMatchObject({ scored: false });
    expect(current.find((source) => source.id === "sanctions-regimes")).toMatchObject({ scored: false });
    expect(current.find((source) => source.id === "fatf-assessments")).toMatchObject({ scored: true });
    expect(current.find((source) => source.id === "world-bank-wgi")).toMatchObject({ scored: true });
    const historical = countryRiskSourcesForMethodology("v2", new Date("2026-08-20T00:00:00.000Z"));
    expect(historical.find((source) => source.id === "fatf-lists")).toMatchObject({ scored: true });
    expect(historical.find((source) => source.id === "sanctions-regimes")).toMatchObject({ scored: true });
  });
});

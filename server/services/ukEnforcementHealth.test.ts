import { describe, expect, it } from "vitest";
import { getUKEnforcementRegulator } from "../../src/data/ukEnforcement.js";
import {
  buildUKEnforcementHealthReport,
  evaluateUKEnforcementSourceHealth,
  isFailingUKEnforcementHealth,
} from "./ukEnforcementHealth.js";

const referenceDate = new Date("2026-04-24T00:00:00Z");

function regulator(code: string) {
  const result = getUKEnforcementRegulator(code);
  expect(result).toBeTruthy();
  return result!;
}

describe("ukEnforcementHealth", () => {
  it("marks adjacent sources missing when no records exist", () => {
    const result = evaluateUKEnforcementSourceHealth({
      regulator: regulator("OFSI"),
      stats: undefined,
      referenceDate,
    });

    expect(result.status).toBe("missing");
    expect(result.sourceLayer).toBe("uk_enforcement_actions");
    expect(isFailingUKEnforcementHealth(result)).toBe(true);
  });

  it("treats stale adjacent sources as warn-first non-failing health", () => {
    const result = evaluateUKEnforcementSourceHealth({
      regulator: regulator("PSR"),
      stats: {
        regulator: "PSR",
        recordCount: 9,
        earliestRecordDate: "2022-01-01",
        latestRecordDate: "2025-01-01",
      },
      run: {
        regulator: "PSR",
        lastRunAt: "2026-04-24T00:00:00.000Z",
        lastStatus: "success",
        lastErrorMessage: null,
        lastSuccessfulRunAt: "2026-04-24T00:00:00.000Z",
      },
      referenceDate,
    });

    expect(result.status).toBe("stale");
    expect(result.ageDays).toBeGreaterThan(400);
    expect(isFailingUKEnforcementHealth(result)).toBe(false);
  });

  it("allows sparse TPR enforcement publications a longer freshness window", () => {
    const result = evaluateUKEnforcementSourceHealth({
      regulator: regulator("TPR"),
      stats: {
        regulator: "TPR",
        recordCount: 131,
        earliestRecordDate: "2023-12-31",
        latestRecordDate: "2025-07-18",
      },
      run: {
        regulator: "TPR",
        lastRunAt: "2026-05-14T00:00:00.000Z",
        lastStatus: "success",
        lastErrorMessage: null,
        lastSuccessfulRunAt: "2026-05-14T00:00:00.000Z",
      },
      referenceDate: new Date("2026-05-14T00:00:00Z"),
    });

    expect(result.status).toBe("ok");
    expect(result.freshnessWindowDays).toBe(900);
    expect(result.ageDays).toBe(300);
  });

  it("fails when the latest scraper run errored", () => {
    const result = evaluateUKEnforcementSourceHealth({
      regulator: regulator("PRA"),
      stats: {
        regulator: "PRA",
        recordCount: 20,
        earliestRecordDate: "2013-01-01",
        latestRecordDate: "2025-01-01",
      },
      run: {
        regulator: "PRA",
        lastRunAt: "2026-04-24T00:00:00.000Z",
        lastStatus: "error",
        lastErrorMessage: "PRA news API failed with 503",
        lastSuccessfulRunAt: "2026-04-20T00:00:00.000Z",
      },
      referenceDate,
    });

    expect(result.status).toBe("error");
    expect(result.message).toContain("503");
    expect(isFailingUKEnforcementHealth(result)).toBe(true);
  });

  it("fails a daily FCA source when a scraper run errored even if stored records remain fresh", () => {
    const result = evaluateUKEnforcementSourceHealth({
      regulator: regulator("FCA"),
      stats: {
        regulator: "FCA",
        recordCount: 393,
        earliestRecordDate: "2021-05-25",
        latestRecordDate: "2026-05-12",
      },
      run: {
        regulator: "FCA",
        lastRunAt: "2026-05-14T00:00:00.000Z",
        lastStatus: "error",
        lastErrorMessage: "Request failed with status code 403",
        lastSuccessfulRunAt: "2026-05-14T00:00:00.000Z",
      },
      referenceDate: new Date("2026-05-14T00:00:00Z"),
    });

    expect(result.status).toBe("error");
    expect(result.message).toContain("403");
    expect(isFailingUKEnforcementHealth(result)).toBe(true);
  });

  it("fails a stuck daily FCA run instead of treating old records as healthy", () => {
    const result = evaluateUKEnforcementSourceHealth({
      regulator: regulator("FCA"),
      stats: {
        regulator: "FCA",
        recordCount: 393,
        earliestRecordDate: "2021-05-25",
        latestRecordDate: "2026-05-12",
      },
      run: {
        regulator: "FCA",
        lastRunAt: "2026-05-12T00:00:00.000Z",
        lastStatus: "running",
        lastErrorMessage: null,
        lastSuccessfulRunAt: "2026-05-12T00:00:00.000Z",
      },
      referenceDate: new Date("2026-05-14T00:00:00Z"),
    });

    expect(result.status).toBe("error");
    expect(result.message).toContain("still marked running");
  });

  it("fails when the separate monetary-fines run is missing", () => {
    const result = evaluateUKEnforcementSourceHealth({
      regulator: regulator("FCA"),
      stats: {
        regulator: "FCA",
        recordCount: 393,
        earliestRecordDate: "2021-05-25",
        latestRecordDate: "2026-05-12",
      },
      run: {
        regulator: "FCA",
        lastRunAt: "2026-05-14T00:00:00.000Z",
        lastStatus: "success",
        lastErrorMessage: null,
        lastSuccessfulRunAt: "2026-05-14T00:00:00.000Z",
      },
      referenceDate: new Date("2026-05-14T00:00:00Z"),
    });

    expect(result.status).toBe("error");
    expect(result.message).toContain("FCA_FINES");
    expect(isFailingUKEnforcementHealth(result)).toBe(true);
  });

  it("fails when either required FCA run has gone stale", () => {
    const result = evaluateUKEnforcementSourceHealth({
      regulator: regulator("FCA"),
      stats: {
        regulator: "FCA",
        recordCount: 393,
        earliestRecordDate: "2021-05-25",
        latestRecordDate: "2026-05-12",
      },
      run: {
        regulator: "FCA",
        lastRunAt: "2026-05-14T00:00:00.000Z",
        lastStatus: "success",
        lastErrorMessage: null,
        lastSuccessfulRunAt: "2026-05-14T00:00:00.000Z",
      },
      primaryFinesRun: {
        regulator: "FCA_FINES",
        lastRunAt: "2026-05-01T00:00:00.000Z",
        lastStatus: "success",
        lastErrorMessage: null,
        lastSuccessfulRunAt: "2026-05-01T00:00:00.000Z",
      },
      referenceDate: new Date("2026-05-14T00:00:00Z"),
    });

    expect(result.status).toBe("error");
    expect(result.message).toContain("FCA_FINES");
    expect(isFailingUKEnforcementHealth(result)).toBe(true);
  });

  it("keeps a low-frequency regulator's missing run as a non-failing watch", () => {
    const result = evaluateUKEnforcementSourceHealth({
      regulator: regulator("TPR"),
      stats: {
        regulator: "TPR",
        recordCount: 50,
        earliestRecordDate: "2024-12-31",
        latestRecordDate: "2026-05-12",
      },
      referenceDate: new Date("2026-05-14T00:00:00Z"),
    });

    expect(result.status).toBe("warning");
    expect(isFailingUKEnforcementHealth(result)).toBe(false);
  });

  it("builds a warn-first report across all UK enforcement sources", () => {
    const statsRows = [
      {
        regulator: "FCA",
        recordCount: 318,
        earliestRecordDate: "2013-01-01",
        latestRecordDate: "2026-04-23",
      },
      {
        regulator: "PRA",
        recordCount: 20,
        earliestRecordDate: "2013-01-01",
        latestRecordDate: "2026-04-20",
      },
      {
        regulator: "PSR",
        recordCount: 9,
        earliestRecordDate: "2022-01-01",
        latestRecordDate: "2025-01-01",
      },
      {
        regulator: "OFSI",
        recordCount: 18,
        earliestRecordDate: "2022-01-01",
        latestRecordDate: "2026-04-20",
      },
      {
        regulator: "ICO",
        recordCount: 58,
        earliestRecordDate: "2022-01-01",
        latestRecordDate: "2026-04-20",
      },
      {
        regulator: "CMA",
        recordCount: 74,
        earliestRecordDate: "2022-01-01",
        latestRecordDate: "2026-04-20",
      },
      {
        regulator: "FRC",
        recordCount: 133,
        earliestRecordDate: "2022-01-01",
        latestRecordDate: "2026-04-20",
      },
      {
        regulator: "TPR",
        recordCount: 131,
        earliestRecordDate: "2022-01-01",
        latestRecordDate: "2026-04-20",
      },
      {
        regulator: "SRA",
        recordCount: 300,
        earliestRecordDate: "2023-09-25",
        latestRecordDate: "2026-04-20",
      },
    ];
    const runRows = ["FCA", "FCA_FINES", "PRA", "PSR", "OFSI", "ICO", "CMA", "FRC", "TPR", "SRA"].map(
      (code) => ({
        regulator: code,
        lastRunAt: "2026-04-24T00:00:00.000Z",
        lastStatus: "success",
        lastErrorMessage: null,
        lastSuccessfulRunAt: "2026-04-24T00:00:00.000Z",
      }),
    );

    const report = buildUKEnforcementHealthReport({
      statsRows,
      runRows,
      referenceDate,
    });

    expect(report.totals.sources).toBe(9);
    expect(report.totals.failing).toBe(0);
    expect(report.success).toBe(true);
    expect(report.sources.find((source) => source.regulator === "PSR")?.status)
      .toBe("stale");
  });
});

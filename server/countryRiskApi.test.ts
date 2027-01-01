import { siteTestCookie } from "./siteLaneTestHelper.js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import countryHandler from "../api/country-risk/[iso2].js";
import listHandler from "../api/country-risk/list.js";
import sourcesHandler from "../api/country-risk/sources/status.js";
import { allowWebsiteDataRequest } from "./services/developerApiAccess.js";

const unavailable = () => { throw new Error("test database unavailable"); };
const getSqlClient = vi.hoisted(() => vi.fn());
vi.mock("./db.js", () => ({ getSqlClient }));

async function invoke(handler: (req: VercelRequest, res: VercelResponse) => unknown, query: Record<string, string> = {}) {
  let code = 200;
  let payload: unknown;
  const req = { method: "GET", query, headers: { host: "regactions.com", cookie: siteTestCookie() } } as unknown as VercelRequest;
  allowWebsiteDataRequest(req);
  const res = {
    setHeader: () => undefined,
    status(value: number) { code = value; return this; },
    json(value: unknown) { payload = value; return this; },
  } as unknown as VercelResponse;
  await handler(req, res);
  return { code, payload: payload as any };
}

describe("country-risk public API contract", () => {
  beforeEach(() => { getSqlClient.mockReset().mockImplementation(unavailable); });

  it("only reads completed, successful runs for the resolved version and country", async () => {
    const history = [{ score_run_id: 12, completed_at: "2027-01-01T12:00:00Z", published_date: "2027-01-01", score: "6.6", band: "high" }];
    const sql = vi.fn(async (query: string, _params: unknown[]) =>
      query.includes("FROM country_risk_scores") ? history : []);
    getSqlClient.mockReturnValue(sql);
    const response = await invoke(countryHandler, { iso2: "sz", methodology: "4.0.0" });
    expect(response.code).toBe(200);
    const call = sql.mock.calls.find(([query]) => query.includes("FROM country_risk_scores"));
    expect(call?.[1]).toEqual(["SZ", "4.3.0"]);
    expect(call?.[0]).toContain("sr.input_source_runs->>'publishedDate' AS published_date");
    expect(call?.[0].replace(/\s+/g, " ")).toContain(
      "WHERE s.iso2 = $1 AND sr.methodology_version = $2 AND sr.status = 'succeeded' AND sr.completed_at IS NOT NULL ORDER BY sr.completed_at DESC, sr.id DESC LIMIT 12",
    );
    expect(response.payload).toMatchObject({ history, methodologyVersion: "4.3.0", result: { iso2: "SZ", score: 6.6 } });
    expect(response.payload.evidence).not.toHaveProperty("fatfAssessment");
    expect(response.payload.evidence).not.toHaveProperty("governance");
  });

  it("requires registration for an external request", async () => {
    let code = 200;
    let payload: unknown;
    const req = { method: "GET", query: { iso2: "GB" }, headers: { host: "regactions.com" } } as unknown as VercelRequest;
    const res = {
      setHeader: () => undefined,
      status(value: number) { code = value; return this; },
      json(value: unknown) { payload = value; return this; },
    } as unknown as VercelResponse;
    await countryHandler(req, res);
    expect(code).toBe(401);
    expect(payload).toMatchObject({ error: "registration_required" });
  });

  it("returns complete country evidence and non-binding floor explanations for Iraq", async () => {
    const response = await invoke(countryHandler, { iso2: "IQ", methodology: "v2" });
    expect(response.code).toBe(200);
    expect(response.payload.result).toMatchObject({ score: 6, status: "complete" });
    expect(response.payload.result.floors).toContainEqual({
      reason: "fatf-grey",
      minimum: 6,
      applied: false,
      status: "non-binding",
    });
    expect(response.payload.change.explanation).toContain("No regulatory floor raised");
    expect(response.payload.evidence.aml.assessment.effectiveness).toHaveProperty("IO1");
    expect(response.payload.evidence.aml.assessment.technicalCompliance).toHaveProperty("R1");
    expect(response.payload.evidence.governance.dimensions).toEqual(expect.objectContaining({ cc: expect.any(Number), rl: expect.any(Number) }));
    expect(response.payload.evidence.governance.source.sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(response.payload.evidence.sanctions.coverageStatus).toBe("available");
    expect(response.payload.evidence.sanctions.pendingCandidates).toEqual([]);
    expect(response.payload.calculationContext.persistedScoreRunId).toBeNull();
    expect(response.payload.sources).toContainEqual(expect.objectContaining({ id: "fatf-lists", scored: true }));
    expect(response.payload.sources).toContainEqual(expect.objectContaining({ id: "sanctions-regimes", scored: true }));
  });

  it("publishes the BVI provisionally and applies the FATF floor instead of treating missing governance as low risk", async () => {
    const response = await invoke(countryHandler, { iso2: "VG", methodology: "2.0.0" });
    expect(response.code).toBe(200);
    expect(response.payload.result).toMatchObject({ score: 6, band: "high", status: "provisional" });
    expect(response.payload.result.floors[0].status).toBe("applied");
    expect(response.payload.previous).toEqual({
      methodologyVersion: "1.0.0",
      score: null,
      band: null,
      status: "insufficient-data",
    });
    expect(response.payload.change).toBeNull();
  });

  it("defaults to the active V4 methodology without exposing the registered evidence feed on the site", async () => {
    const response = await invoke(countryHandler, { iso2: "GB" });
    expect(response.code).toBe(200);
    expect(response.payload.methodologyVersion).toBe("4.3.0");
    expect(response.payload.history).toEqual([]);
    expect(response.payload.evidence).not.toHaveProperty("fatfAssessment");
    expect(response.payload.evidence).not.toHaveProperty("governance");
    expect(response.payload.result).toEqual(expect.objectContaining({
      methodologyVersion: "4.3.0",
      status: expect.stringMatching(/complete|provisional|insufficient-data/),
      pillars: expect.objectContaining({
        effectiveness: expect.any(Object),
        safeguards: expect.any(Object),
        governance: expect.any(Object),
        stability: expect.objectContaining({ appliedWeight: 0.1, score: 2.9 }),
      }),
      beneficialOwnership: expect.any(Object),
      overlays: expect.any(Object),
    }));
    expect(response.payload.result).not.toHaveProperty("floors");
    expect(response.payload.sources).toContainEqual(expect.objectContaining({ id: "fatf-lists", scored: false }));
    expect(response.payload.sources).toContainEqual(expect.objectContaining({ id: "sanctions-regimes", scored: false }));
    expect(response.payload.sources).toContainEqual(expect.objectContaining({ id: "fatf-assessments", scored: true }));
    expect(response.payload.sources).toContainEqual(expect.objectContaining({ id: "world-bank-wgi", scored: true }));
  });

  it.each(["v3", "3.2.0", "v4", "4.0.0", "v4.1", "4.1.0", "v4.2", "4.2.0", "v4.3", "4.3.0", "current", "latest"])("returns one active rating with selector %s", async (methodology) => {
    const response = await invoke(countryHandler, { iso2: "NG", methodology });
    expect(response.code).toBe(200);
    expect(response.payload).toMatchObject({
      methodologyVersion: "4.3.0",
      result: {
        methodologyVersion: "4.3.0", score: 6.2, band: "high",
        pillars: {
          effectiveness: { appliedWeight: 0.35, score: 9.4 },
          safeguards: { appliedWeight: 0.3, score: 2.6 },
          governance: { appliedWeight: 0.25, score: 6.1 },
          stability: { appliedWeight: 0.1, score: 6.5 },
        },
      },
    });
  });

  it("keeps the same rating contract for all 218 countries without implying a change in local conditions", async () => {
    const { code, payload } = await invoke(listHandler);
    expect(code).toBe(200);
    expect(payload.methodologyVersion).toBe("4.3.0");
    expect(payload.count).toBe(218);
    expect(new Set(payload.results.map((item: any) => item.country.iso2)).size).toBe(218);
    expect(payload.coverage).toMatchObject({ complete: 191, provisional: 27, insufficientData: 0 });
    for (const item of payload.results) {
      expect(item).toMatchObject({
        result: { iso2: item.country.iso2, methodologyVersion: "4.3.0", score: expect.any(Number) },
        previous: null, change: null,
      });
    }
    const entry = (iso: string) => payload.results.find((item: any) => item.country.iso2 === iso);
    const rating = (iso: string) => entry(iso).result;
    expect(entry("DE")).toMatchObject({
      result: { score: 3.3, band: "low" },
      recommendedChecks: { enhancedScope: "triggers", guidance: expect.stringContaining("Keep the existing checks") },
    });
    expect(entry("LA").recommendedChecks.enhancedScopeOutsideEu).toBe("every");
    expect(payload.results.every((row: any) => row.recommendedChecks?.checklist?.length > 0)).toBe(true);
    expect(entry("NG").governanceSource.vintage).toBe("2025");
    expect(entry("IR").governanceSource.vintage).toBe("2025");
    expect(entry("GG").governanceSource).toMatchObject({ vintage: "2025" });
    expect(entry("VA").governanceSource).toBeNull();
    expect(rating("CU")).toMatchObject({ score: 5, underlyingScore: 4.3, minimumScore: { applied: true } });
    expect(rating("BY")).toMatchObject({ score: 7, underlyingScore: 4.7, minimumScore: { applied: true } });
    expect(rating("RU")).toMatchObject({ score: 8, underlyingScore: 4.5 });
    expect(rating("SZ")).toMatchObject({ score: 6.6, band: "high", minimumScore: null });
    expect(rating("IR")).toMatchObject({ score: 8.6, status: "provisional" });
    expect(rating("VG")).toMatchObject({ score: 5, status: "provisional" });
  });

  it("exposes the FATF required-action distinction", async () => {
    const iran = (await invoke(countryHandler, { iso2: "IR", methodology: "v2" })).payload;
    const myanmar = (await invoke(countryHandler, { iso2: "MM", methodology: "v2" })).payload;
    expect(iran.evidence.aml.listing.requiredAction).toBe("countermeasures");
    expect(iran.surface.fatfAction.action).toBe("countermeasures");
    expect(myanmar.evidence.aml.listing.requiredAction).toBe("enhanced-due-diligence");
    expect(myanmar.surface.fatfAction.action).toBe("enhanced-due-diligence");
    expect(myanmar.surface.freshness.find((item: any) => item.id === "fatf-assessment"))
      .toMatchObject({ assessmentDate: expect.any(String), ratingsDate: expect.any(String) });
  });

  it("adds Russia suspension context without changing the compatibility-critical result", async () => {
    const response = await invoke(countryHandler, { iso2: "ru", methodology: "v2" });
    expect(response.code).toBe(200);
    expect(response.payload.result).toMatchObject({ score: 6, band: "high" });
    expect(response.payload.surface.contextualSignals).toContainEqual(expect.objectContaining({
      id: "fatf-membership",
      state: "suspended",
    }));
    expect(response.payload.surface.note).toContain("do not change");
  });

  it("reports the complete sanctions snapshot but fails closed when operational history is unavailable", async () => {
    const response = await invoke(sourcesHandler);
    expect(response.code).toBe(200);
    expect(response.payload.readyForDefault).toBe(false);
    expect(response.payload.sourceHealth).toMatchObject({
      status: "critical",
      readyForScoring: false,
    });
    expect(response.payload.sourceHealth.issues).toContainEqual(expect.objectContaining({
      code: "database-unavailable",
    }));
    expect(response.payload.sanctionsReview).toMatchObject({
      scoringReady: true,
      pending: 0,
      expectedCoverageCells: 872,
      approvedSnapshot: { coverageComplete: true, approvedCount: 106, rejectedCount: 10 },
    });
  });

  it("uses the same explicit snapshot and operational readiness semantics on list and source-status APIs", async () => {
    const [list, status] = await Promise.all([invoke(listHandler), invoke(sourcesHandler)]);
    expect(list.code).toBe(200);
    expect(status.payload.methodologyVersion).toBe("4.3.0");
    expect(list.payload.readyForDefault).toBe(list.payload.snapshotReady && list.payload.sourcesCurrent);
    expect(status.payload.readyForDefault).toBe(status.payload.snapshotReady && status.payload.sourcesCurrent);
    expect(list.payload.sourcesCurrent).toBe(status.payload.sourcesCurrent);
    expect(list.payload.sourcesCurrent).toBe(false);
    expect(status.payload.sourceHealth).toMatchObject({ readyForScoring: false });
    expect(list.payload.sources).toContainEqual(expect.objectContaining({ id: "fatf-lists", scored: false }));
    expect(list.payload.sources).toContainEqual(expect.objectContaining({ id: "sanctions-regimes", scored: false }));
    expect(status.payload.sources).toContainEqual(expect.objectContaining({ id: "fatf-lists", scored: false }));
    expect(status.payload.sources).toContainEqual(expect.objectContaining({ id: "sanctions-regimes", scored: false }));
    const historical = await invoke(listHandler, { methodology: "v2" });
    expect(historical.code).toBe(200);
    expect(historical.payload.sources).toContainEqual(expect.objectContaining({ id: "fatf-lists", scored: true }));
    expect(historical.payload.sources).toContainEqual(expect.objectContaining({ id: "sanctions-regimes", scored: true }));
  });
});

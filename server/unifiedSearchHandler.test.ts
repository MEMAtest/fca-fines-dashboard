import { siteTestCookie } from "./siteLaneTestHelper.js";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { unsafe } = vi.hoisted(() => ({ unsafe: vi.fn() }));

vi.mock("postgres", () => ({
  default: vi.fn(() => ({ unsafe })),
}));
vi.mock("./db.js", () => ({
  resolveConnectionString: () => "postgres://test.invalid/regactions",
  buildServerlessPostgresOptions: () => ({ max: 1 }),
}));

import handler from "../api/site/unified/search.js";
import { enforcementFinesOnlyPredicate, hasIdentifiedFineWording } from "./services/enforcementOutcomeSql.js";
import { CONTROL_DISCOVERY_REGULATOR_CODES } from "../src/data/controlDiscoveryScope.js";
import { CONTROL_TAXONOMY_VERSION } from "../src/data/controlTaxonomy.js";

const readyControlIndex = [{
  taxonomy_version: CONTROL_TAXONOMY_VERSION,
  scan_as_of: "2026-10-25T00:00:00.000Z",
  indexed_at: "2026-10-25T00:05:00.000Z",
  public_case_count: 100,
  public_max_case_id: "case-100",
  complete: true,
}];

function response() {
  const res: any = {
    setHeader: vi.fn(),
    status: vi.fn(),
    json: vi.fn(),
    end: vi.fn(),
  };
  res.status.mockReturnValue(res);
  res.json.mockImplementation((body: unknown) => body);
  return res;
}

describe("unified search theme filtering", () => {
  beforeEach(() => {
    unsafe.mockReset();
  });

  it("passes breach categories as a JSON array rather than a JSON-encoded string", async () => {
    unsafe.mockResolvedValueOnce([]).mockResolvedValueOnce([{ count: "0" }]);
    const req = { method: "GET", query: { breachCategory: "FRAUD" }, headers: { host: "regactions.com", cookie: siteTestCookie() } } as any;
    const res = response();

    await handler(req, res);

    const searchParams = unsafe.mock.calls[0][1];
    expect(searchParams[1]).toEqual(["FRAUD"]);
    expect(searchParams[1]).not.toBe(JSON.stringify(["FRAUD"]));
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it("covers every UK regulator once an industry is picked, so the table matches its own total", async () => {
    const regulatorsFor = async (query: Record<string, string>) => {
      unsafe.mockReset();
      unsafe.mockResolvedValueOnce([]).mockResolvedValueOnce([{ count: "0" }]);
      await handler({ method: "GET", query, headers: { host: "regactions.com", cookie: siteTestCookie() } } as any, response());
      return [unsafe.mock.calls[0][1][0], unsafe.mock.calls[1][1][0]];
    };
    for (const codes of await regulatorsFor({ sector: "Legal services", country: "GB" })) {
      expect(codes).toEqual(expect.arrayContaining(["SRA", "FRC", "CMA", "ICO"]));
    }
    for (const codes of await regulatorsFor({ country: "GB" })) expect(codes).not.toContain("SRA");
  });

  it("requires firm and AML-topic evidence while expanding AML to its official-text synonym", async () => {
    unsafe.mockResolvedValueOnce([]).mockResolvedValueOnce([{ count: "0" }]);
    const req = { method: "GET", query: { q: "China CITIC Bank AML" }, headers: { host: "regactions.com", cookie: siteTestCookie() } } as any;
    const res = response();

    await handler(req, res);

    const [recordsSql, recordParams] = unsafe.mock.calls[0];
    const [countSql, countParams] = unsafe.mock.calls[1];
    expect(recordsSql).toContain("firm_individual ~* ANY");
    expect(recordsSql).toContain("COALESCE(summary, '') ILIKE ANY");
    expect(recordsSql).toContain("COALESCE(breach_categories::text, '') ILIKE ANY");
    expect(recordsSql).toContain("OR summary ILIKE $7");
    expect(recordsSql).not.toContain("OR firm_individual ILIKE $7");
    expect(recordsSql).not.toContain("OR regulator ILIKE $7");
    expect(recordParams).toContain("(^|[^[:alnum:]])citic([^[:alnum:]]|$)");
    expect(recordParams).toContain("(^|[^[:alnum:]])bank([^[:alnum:]]|$)");
    expect(recordParams).toContainEqual(expect.arrayContaining(["%aml%", "%anti%money%laundering%"]));
    expect(recordParams).toContain("%China CITIC Bank AML%");
    expect(recordParams.slice(0, -2)).toEqual(countParams);
    expect(recordParams.slice(-2)).toEqual([100, 0]);
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it("does not add AML-topic synonyms to a firm-only search", async () => {
    unsafe.mockResolvedValueOnce([]).mockResolvedValueOnce([{ count: "0" }]);
    const req = { method: "GET", query: { q: "Coinbase Europe" }, headers: { host: "regactions.com", cookie: siteTestCookie() } } as any;
    const res = response();

    await handler(req, res);

    const [recordsSql, recordParams] = unsafe.mock.calls[0];
    expect(recordsSql).toContain("firm_individual ILIKE $2");
    expect(recordsSql).not.toContain("anti%money%laundering");
    expect(recordParams.flat(Infinity)).not.toContain("%anti%money%laundering%");
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it("removes trailing enforcement boilerplate from clear firm lookups without widening to text", async () => {
    for (const [query, requiredTerms] of [
      ["Barclays Bank plc enforcement", ["barclays", "bank"]],
      ["Coinbase Europe Limited enforcement", ["coinbase", "europe"]],
      ["etoro enforcement", ["etoro"]],
      ["wise enforcement", ["wise"]],
    ] as const) {
      unsafe.mockReset().mockResolvedValueOnce([]).mockResolvedValueOnce([{ count: "0" }]);
      const req = { method: "GET", query: { q: query }, headers: { host: "regactions.com", cookie: siteTestCookie() } } as any;
      const res = response();

      await handler(req, res);

      const [recordsSql, params] = unsafe.mock.calls[0];
      expect(recordsSql).toContain("firm_individual ~* ANY");
      expect(recordsSql).not.toContain("summary ILIKE $2");
      for (const term of requiredTerms) expect(params).toContain(`(^|[^[:alnum:]])${term}([^[:alnum:]]|$)`);
      expect(res.status).toHaveBeenCalledWith(200);
    }
  });

  it("keeps a firm whose name begins with Enforcement on the literal whole-phrase path", async () => {
    unsafe.mockResolvedValueOnce([]).mockResolvedValueOnce([{ count: "0" }]);
    const req = { method: "GET", query: { q: "Enforcement Consultants Ltd" }, headers: { host: "regactions.com", cookie: siteTestCookie() } } as any;
    const res = response();

    await handler(req, res);

    const [recordsSql, params] = unsafe.mock.calls[0];
    expect(recordsSql).toContain("firm_individual ILIKE $2");
    expect(recordsSql).toContain("summary ILIKE $2");
    expect(params).toContain("%Enforcement Consultants Ltd%");
    expect(recordsSql).not.toContain("firm_individual ~* ANY");
  });

  it("does not interpret topic-only AML plus enforcement as a firm lookup", async () => {
    unsafe.mockResolvedValueOnce([]).mockResolvedValueOnce([{ count: "0" }]);
    const req = { method: "GET", query: { q: "AML enforcement" }, headers: { host: "regactions.com", cookie: siteTestCookie() } } as any;
    const res = response();

    await handler(req, res);

    const [recordsSql] = unsafe.mock.calls[0];
    expect(recordsSql).toContain("firm_individual ILIKE $2");
    expect(recordsSql).not.toContain("firm_individual ~* ANY");
    expect(recordsSql).toContain("summary ILIKE $2");
  });

  it("preserves a literal topic phrase search even when it has multiple meaningful words", async () => {
    unsafe.mockResolvedValueOnce([]).mockResolvedValueOnce([{ count: "0" }]);
    const req = { method: "GET", query: { q: "serious fraud cases" }, headers: { host: "regactions.com", cookie: siteTestCookie() } } as any;
    const res = response();

    await handler(req, res);

    const [recordsSql, params] = unsafe.mock.calls[0];
    expect(recordsSql).toContain("OR summary ILIKE $5");
    expect(recordsSql).toContain("OR breach_type ILIKE $5");
    expect(params).toContain("%serious fraud cases%");
  });

  it("does not let AML in a firm name satisfy the AML topic side of a mixed search", async () => {
    unsafe.mockResolvedValueOnce([]).mockResolvedValueOnce([{ count: "0" }]);
    const req = { method: "GET", query: { q: "Example AML" }, headers: { host: "regactions.com", cookie: siteTestCookie() } } as any;
    const res = response();

    await handler(req, res);

    const [recordsSql, params] = unsafe.mock.calls[0];
    expect(recordsSql).toMatch(/firm_individual ~\* ANY\([\s\S]*AND \(\s*COALESCE\(summary, ''\) ILIKE ANY/);
    expect(recordsSql).not.toContain("OR firm_individual ILIKE $4");
    expect(recordsSql).not.toContain("OR regulator ILIKE $4");
    expect(params).toContainEqual(expect.arrayContaining(["%aml%", "%anti%money%laundering%"]));
  });

  it("does not promote a company name containing cyber to concept evidence", async () => {
    unsafe.mockResolvedValueOnce([]).mockResolvedValueOnce([{ count: "0" }]);
    const req = { method: "GET", query: { q: "Cyberstar" }, headers: { host: "regactions.com", cookie: siteTestCookie() } } as any;
    const res = response();

    await handler(req, res);

    const [recordsSql, params] = unsafe.mock.calls[0];
    expect(recordsSql).toContain("summary ILIKE $2");
    expect(recordsSql).not.toContain("summary ILIKE ANY");
    expect(params).not.toContainEqual(expect.arrayContaining(["%data breach%", "%ransomware%"]));
  });

  it("keeps explicit country and regulator filters conjunctive with mixed firm-topic intent", async () => {
    unsafe.mockResolvedValueOnce([]).mockResolvedValueOnce([{ count: "0" }]);
    const req = { method: "GET", query: { q: "China CITIC Bank AML", country: "HK", regulator: "HKMA" }, headers: { host: "regactions.com", cookie: siteTestCookie() } } as any;
    const res = response();

    await handler(req, res);

    const [recordsSql, params] = unsafe.mock.calls[0];
    expect(recordsSql).toContain("regulator = $1");
    expect(recordsSql).toContain("country_code = $2");
    expect(recordsSql).toMatch(/firm_individual ~\* ANY\([\s\S]*AND \(\s*COALESCE\(summary, ''\) ILIKE ANY/);
    expect(params.slice(0, 2)).toEqual(["HKMA", "HK"]);
    expect(params).toContainEqual(expect.arrayContaining(["%anti%money%laundering%"]));
  });

  it("does not turn a company name containing cyber into a cyber concept search", async () => {
    unsafe.mockResolvedValueOnce([]).mockResolvedValueOnce([{ count: "0" }]);
    const req = { method: "GET", query: { q: "Cyberstar" }, headers: { host: "regactions.com", cookie: siteTestCookie() } } as any;
    const res = response();

    await handler(req, res);

    const [recordsSql, params] = unsafe.mock.calls[0];
    expect(recordsSql).toContain("summary ILIKE $2");
    expect(recordsSql).not.toContain("summary ILIKE ANY");
    expect(params).not.toContainEqual(expect.arrayContaining(["%data breach%", "%ransomware%"]));
  });

  it.each([["asc", true], ["desc", false]])("keeps undated cases at the end when dates run %s", async (order, guarded) => {
    unsafe.mockResolvedValueOnce([]).mockResolvedValueOnce([{ count: "0" }]);
    const req = { method: "GET", query: { sortBy: "date_issued", order }, headers: { host: "regactions.com", cookie: siteTestCookie() } } as any;
    await handler(req, response());
    expect(String(unsafe.mock.calls[0][0]).includes("(date_issued <= DATE '1900-12-31') ASC, date_issued ASC")).toBe(guarded);
  });

  it("constrains monthly chart drill-downs to the selected year and month", async () => {
    unsafe.mockResolvedValueOnce([]).mockResolvedValueOnce([{ count: "0" }]);
    const req = { method: "GET", query: { year: "2025", month: "8" }, headers: { host: "regactions.com", cookie: siteTestCookie() } } as any;
    const res = response();

    await handler(req, res);

    const [query, searchParams] = unsafe.mock.calls[0];
    expect(query).not.toContain("enforcement_control_summary_matches");
    expect(query).not.toContain("enforcement_control_evidence");
    expect(query).toContain("month_issued");
    expect(searchParams.slice(1, 3)).toEqual([2025, 8]);
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it("uses the same outcome scope for page records and the exact filtered total", async () => {
    unsafe.mockResolvedValueOnce([{ n: 0 }]).mockResolvedValueOnce([]).mockResolvedValueOnce([{ count: "247" }]);
    const req = { method: "GET", query: { outcome: "Monetary", regulator: "FCA", year: "2025", limit: "100", offset: "200" }, headers: { host: "regactions.com", cookie: siteTestCookie() } } as any;
    const res = response();

    await handler(req, res);

    const [recordsSql, recordParams] = unsafe.mock.calls[1];
    const [countSql, countParams] = unsafe.mock.calls[2];
    expect(recordsSql).toContain("requires_amount_review");
    expect(recordsSql).toContain("financial penalty");
    expect(countSql).toContain("requires_amount_review");
    expect(recordParams.slice(0, -2)).toEqual(countParams);
    expect(recordParams.slice(-2)).toEqual([100, 200]);
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it("keeps amount-band drilldowns inside the same bounded, counted query scope", async () => {
    unsafe.mockResolvedValueOnce([]).mockResolvedValueOnce([{ count: "14" }]);
    const req = { method: "GET", query: { amountBand: "100k_1m", regulator: "FCA", limit: "100", offset: "100" }, headers: { host: "regactions.com", cookie: siteTestCookie() } } as any;
    const res = response();

    await handler(req, res);

    const [recordsSql, recordParams] = unsafe.mock.calls[0];
    const [countSql, countParams] = unsafe.mock.calls[1];
    expect(recordsSql).toContain("trusted_amount_gbp > 100000 AND trusted_amount_gbp <= 1000000");
    expect(countSql).toContain("trusted_amount_gbp > 100000 AND trusted_amount_gbp <= 1000000");
    expect(recordParams.slice(0, -2)).toEqual(countParams);
    expect(recordParams.slice(-2)).toEqual([100, 100]);
  });

  it("uses one fingerprint-current indexed control scope for results and exact filtered totals", async () => {
    unsafe.mockResolvedValueOnce(readyControlIndex).mockResolvedValueOnce([{
      id: "row-1",
      regulator: "FCA",
      firm_individual: "NatWest",
      date_issued: "2025-01-01",
      amount_gbp: 0,
      amount_eur: 0,
      amount_original: 0,
      control_matches: [{ code: "AML_CASH_CONTROLS", basis: "official_passage", passage: "Cash monitoring controls were inadequate.", sourceUrl: "https://www.fca.org.uk/example", contentHash: "sha256:abc", locator: "paragraph 4", respondent: "NatWest", attributionMethod: "same_document_defined_alias:NatWest", date: "2025-04-05T00:00:00.000Z" }],
    }]).mockResolvedValueOnce([{ count: "1" }]);
    const req = { method: "GET", query: { control: "AML_CASH_CONTROLS", limit: "1", offset: "0" }, headers: { host: "regactions.com", cookie: siteTestCookie() } } as any;
    const res = response();

    await handler(req, res);

    expect(unsafe.mock.calls[0][0]).toContain("enforcement_control_summary_index_state_versions");
    expect(unsafe.mock.calls[0][0]).not.toContain("FROM public.enforcement_control_summary_index_state\n");
    expect(unsafe.mock.calls[0][1]).toEqual(["public", CONTROL_TAXONOMY_VERSION]);
    const [recordsSql, recordParams] = unsafe.mock.calls[1];
    const [countSql, countParams] = unsafe.mock.calls[2];
    expect(recordsSql).toContain("enforcement_control_summary_matches");
    expect(recordsSql).toContain("source_field_fingerprints = jsonb_build_object");
    expect(recordsSql).toContain("UPPER(regulator) = ANY");
    expect(recordParams).toContainEqual(CONTROL_DISCOVERY_REGULATOR_CODES);
    expect(recordsSql).toContain("enforcement_control_evidence");
    expect(recordsSql).toContain("review_status = 'approved'");
    expect(recordsSql).toContain("candidate_case.created_at DESC NULLS LAST");
    expect(recordsSql).toContain("approved_evidence.respondent = canonical_case.firm_individual");
    expect(recordsSql).toContain("approved_evidence.source_url = COALESCE(");
    expect(countSql).toContain("enforcement_control_summary_matches");
    expect(countSql).toContain("enforcement_control_evidence");
    expect(countSql).toContain("approved_evidence.respondent = canonical_case.firm_individual");
    expect(recordParams.slice(0, -4)).toEqual(countParams);
    expect(recordParams.slice(-4, -2)).toEqual([["AML_CASH_CONTROLS"], expect.any(String)]);
    expect(recordParams.slice(-2)).toEqual([1, 0]);
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json.mock.calls[0][0].results[0].control_matches[0]).toMatchObject({ basis: "official_passage", sourceUrl: "https://www.fca.org.uk/example", contentHash: "sha256:abc", locator: "paragraph 4", respondent: "NatWest", attributionMethod: "same_document_defined_alias:NatWest", date: "2025-04-05T00:00:00.000Z" });
    expect(res.json.mock.calls[0][0].indexing).toMatchObject({ coveragePending: true, publicCaseCount: 100 });
  });

  it("extracts natural control intent and applies monetary filtering only when fines are requested", async () => {
    unsafe.mockResolvedValueOnce(readyControlIndex).mockResolvedValueOnce([]).mockResolvedValueOnce([{ count: "0" }]);
    const req = { method: "GET", query: { q: "AML cash fines for NatWest", limit: "10" }, headers: { host: "regactions.com", cookie: siteTestCookie() } } as any;
    const res = response();

    await handler(req, res);

    const [recordsSql, params] = unsafe.mock.calls[1];
    expect(recordsSql).toContain("enforcement_control_evidence");
    expect(recordsSql).toContain("court fine");
    expect(enforcementFinesOnlyPredicate()).not.toContain("requires_amount_review");
    expect(params).toContainEqual(["AML_CASH_CONTROLS"]);
    expect(params).toContain("%natwest%");
    expect(params.some((value: unknown) => Array.isArray(value) && value.includes("%National Westminster Bank Plc%"))).toBe(true);
    expect(res.json.mock.calls[0][0].filters.outcome).toBe("Fines only");
  });

  it("does not reintroduce a fully-consumed natural control query as literal residual text", async () => {
    unsafe.mockResolvedValueOnce(readyControlIndex).mockResolvedValueOnce([]).mockResolvedValueOnce([{ count: "0" }]);
    const req = { method: "GET", query: { q: "AML cash failures" }, headers: { host: "regactions.com", cookie: siteTestCookie() } } as any;
    const res = response();

    await handler(req, res);

    const [recordsSql, params] = unsafe.mock.calls[1];
    expect(params.some((value: unknown) => typeof value === "string" && /%cash%|%AML%/i.test(value))).toBe(false);
    expect(res.json.mock.calls[0][0].filters.control).toEqual(["AML_CASH_CONTROLS"]);
  });

  it("normalizes control regulator filters and includes BaFin and live UK regulators only", async () => {
    expect(CONTROL_DISCOVERY_REGULATOR_CODES).toContain("BAFIN");
    expect(CONTROL_DISCOVERY_REGULATOR_CODES).toContain("ICO");
    expect(CONTROL_DISCOVERY_REGULATOR_CODES).toContain("PRA");
    expect(CONTROL_DISCOVERY_REGULATOR_CODES).not.toContain("FCA_FINES");

    for (const [inputCode, normalizedCode] of [["BaFin", "BAFIN"], ["ICO", "ICO"], ["PRA", "PRA"]]) {
      unsafe.mockReset().mockResolvedValueOnce(readyControlIndex).mockResolvedValueOnce([]).mockResolvedValueOnce([{ count: "0" }]);
      const req = { method: "GET", query: { regulator: inputCode, control: "AML_CASH_CONTROLS" }, headers: { host: "regactions.com", cookie: siteTestCookie() } } as any;
      const res = response();

      await handler(req, res);

      const [recordsSql, params] = unsafe.mock.calls[1];
      expect(recordsSql).toContain("UPPER(regulator) = ANY");
      expect(params).toContainEqual([normalizedCode]);
      expect(params).toContainEqual(CONTROL_DISCOVERY_REGULATOR_CODES);
      expect(res.status).toHaveBeenCalledWith(200);
    }
  });

  it("uses UK as a country facet instead of requiring a literal UK text hit", async () => {
    unsafe.mockResolvedValueOnce(readyControlIndex).mockResolvedValueOnce([]).mockResolvedValueOnce([{ count: "0" }]);
    const req = { method: "GET", query: { q: "cash failures in UK" }, headers: { host: "regactions.com", cookie: siteTestCookie() } } as any;
    const res = response();

    await handler(req, res);

    const [recordsSql, params] = unsafe.mock.calls[1];
    expect(recordsSql).toContain("country_code = ANY");
    expect(recordsSql).not.toContain("ILIKE $5");
    expect(params).toContainEqual(["GB"]);
    expect(params).not.toContain("%uk%");
    expect(res.json.mock.calls[0][0].resolvedScope).toMatchObject({
      countryCodes: ["GB"], countrySource: "query_hint", regulatorSource: "live_default", coverage: "observed_matches",
    });
  });

  it("reports explicit geographic and regulator filters as the resolved query scope", async () => {
    unsafe.mockResolvedValueOnce([]).mockResolvedValueOnce([{ count: "0" }]);
    const req = { method: "GET", query: { country: "IE", regulator: "CBI" }, headers: { host: "regactions.com", cookie: siteTestCookie() } } as any;
    const res = response();

    await handler(req, res);

    expect(res.json.mock.calls[0][0].resolvedScope).toMatchObject({
      countryCodes: ["IE"], countrySource: "explicit_filter",
      regulatorCodes: ["CBI"], regulatorSource: "explicit_filter", coverage: "observed_matches",
    });
  });

  it("canonicalizes the UK alias to the served GB country code", async () => {
    unsafe.mockResolvedValueOnce([]).mockResolvedValueOnce([{ count: "0" }]);
    const req = { method: "GET", query: { country: "UK" }, headers: { host: "regactions.com", cookie: siteTestCookie() } } as any;
    const res = response();

    await handler(req, res);

    const [recordsSql, params] = unsafe.mock.calls[0];
    expect(recordsSql).toContain("country_code =");
    expect(params).toContain("GB");
    expect(res.json.mock.calls[0][0].resolvedScope.countryCodes).toEqual(["GB"]);
  });

  it("allows worldwide scope to suppress only the query country hint", async () => {
    unsafe.mockResolvedValueOnce(readyControlIndex).mockResolvedValueOnce([]).mockResolvedValueOnce([{ count: "0" }]);
    const req = { method: "GET", query: { q: "AML cash fines for NatWest in UK", control: "AML_CASH_CONTROLS", countryScope: "worldwide", regulator: "FCA", year: "2025" }, headers: { host: "regactions.com", cookie: siteTestCookie() } } as any;
    const res = response();

    await handler(req, res);

    const [recordsSql, params] = unsafe.mock.calls[1];
    expect(recordsSql).not.toContain("country_code = ANY");
    expect(recordsSql).toContain("UPPER(regulator) = ANY");
    expect(recordsSql).toContain("year_issued =");
    expect(recordsSql).toContain("court fine");
    expect(params).toContain("%natwest%");
    expect(params).not.toContainEqual(["GB"]);
    expect(res.json.mock.calls[0][0].resolvedScope).toMatchObject({ countryCodes: null, countrySource: "all" });
  });

  it("keeps explicit control searches from treating a leftover UK hint as firm text", async () => {
    unsafe.mockResolvedValueOnce(readyControlIndex).mockResolvedValueOnce([]).mockResolvedValueOnce([{ count: "0" }]);
    const req = { method: "GET", query: { q: "uk", control: "AML_CASH_CONTROLS", finesOnly: "1", countryScope: "worldwide", regulator: "FCA", year: "2025" }, headers: { host: "regactions.com", cookie: siteTestCookie() } } as any;
    const res = response();

    await handler(req, res);

    const [recordsSql, params] = unsafe.mock.calls[1];
    expect(recordsSql).not.toContain("ILIKE '%uk%'");
    expect(params).not.toContain("%uk%");
    expect(params).toContainEqual(["FCA"]);
    expect(params).toContain(2025);
    expect(recordsSql).toContain("year_issued =");
    expect(recordsSql).toContain("court fine");
    expect(res.json.mock.calls[0][0].resolvedScope).toMatchObject({ countryCodes: null, countrySource: "all", regulatorCodes: ["FCA"] });
  });

  it("retains explicit firm intent while stripping a country hint from control search text", async () => {
    unsafe.mockResolvedValueOnce(readyControlIndex).mockResolvedValueOnce([]).mockResolvedValueOnce([{ count: "0" }]);
    const req = { method: "GET", query: { q: "NatWest UK", control: "AML_CASH_CONTROLS", countryScope: "worldwide", regulator: "FCA", year: "2025" }, headers: { host: "regactions.com", cookie: siteTestCookie() } } as any;
    const res = response();

    await handler(req, res);

    const [recordsSql, params] = unsafe.mock.calls[1];
    expect(params.some((value: unknown) => Array.isArray(value) && value.some((term: unknown) => String(term).toLowerCase().includes("natwest")))).toBe(true);
    expect(params).not.toContain("%uk%");
    expect(recordsSql).toContain("year_issued =");
  });

  it("fails closed with 503 when indexed control evidence is unavailable", async () => {
    unsafe.mockRejectedValueOnce(Object.assign(new Error("relation does not exist"), { code: "42P01" }));
    const req = { method: "GET", query: { control: "AML_CASH_CONTROLS" }, headers: { host: "regactions.com", cookie: siteTestCookie() } } as any;
    const res = response();

    await handler(req, res);

    expect(res.status).toHaveBeenCalledWith(503);
    expect(res.json.mock.calls[0][0]).toMatchObject({ error: "Control evidence is temporarily unavailable" });
  });

  it("does not treat an older taxonomy readiness row as current-version readiness", async () => {
    unsafe.mockResolvedValueOnce([]);
    const req = { method: "GET", query: { control: "AML_CASH_CONTROLS" }, headers: { host: "regactions.com", cookie: siteTestCookie() } } as any;
    const res = response();

    await handler(req, res);

    expect(unsafe.mock.calls[0][0]).toContain("enforcement_control_summary_index_state_versions");
    expect(unsafe.mock.calls[0][0]).toContain("AND taxonomy_version = $2");
    expect(unsafe.mock.calls[0][1]).toEqual(["public", CONTROL_TAXONOMY_VERSION]);
    expect(unsafe).toHaveBeenCalledTimes(1);
    expect(res.status).toHaveBeenCalledWith(503);
  });

  it("fails closed when the summary index is incomplete or on another taxonomy version", async () => {
    for (const state of [
      { ...readyControlIndex[0], complete: false },
      { ...readyControlIndex[0], taxonomy_version: "old-version" },
    ]) {
      unsafe.mockReset();
      unsafe.mockResolvedValueOnce([state]);
      const req = { method: "GET", query: { control: "AML_CASH_CONTROLS" }, headers: { host: "regactions.com", cookie: siteTestCookie() } } as any;
      const res = response();
      await handler(req, res);
      expect(res.status).toHaveBeenCalledWith(503);
      expect(unsafe).toHaveBeenCalledTimes(1);
    }
  });

  it("does not resolve unknown control codes or broaden them into generic search", async () => {
    const req = { method: "GET", query: { control: "NOT_A_CONTROL" }, headers: { host: "regactions.com", cookie: siteTestCookie() } } as any;
    const res = response();
    await handler(req, res);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(unsafe).not.toHaveBeenCalled();
  });

  it("chooses the page by id before building the wide rows, sorting on trusted amounts", async () => {
    unsafe.mockResolvedValueOnce([]).mockResolvedValueOnce([{ count: "0" }]);
    const req = { method: "GET", query: { sortBy: "amount_gbp", limit: "14" }, headers: { host: "regactions.com", cookie: siteTestCookie() } } as any;
    await handler(req, response());
    const [recordsSql, recordParams] = unsafe.mock.calls[0];
    expect(recordsSql).toMatch(/WITH result_page AS MATERIALIZED \([\s\S]*ORDER BY trusted_amount_gbp DESC NULLS LAST, public_case_id ASC, id ASC[\s\S]*LIMIT \$2/);
    expect(recordsSql).toContain("c.id = result_page.page_row_id");
    expect(recordParams.slice(-2)).toEqual([14, 0]);
  });

  it("ranks the searched firm above records that only mention it, on request only", async () => {
    unsafe.mockResolvedValue([]);
    const search = async (query: Record<string, string>) => {
      unsafe.mockClear();
      await handler({ method: "GET", query, headers: { host: "regactions.com", cookie: siteTestCookie() } } as any, response());
      return unsafe.mock.calls;
    };
    const [[ranked, params], [, countParams]] = await search({ q: "NatWest (UK)", sortBy: "relevance" });
    expect(ranked).toMatch(/WHEN firm_individual ~\* \$6 THEN 0\s+WHEN firm_individual ~\* \$7 THEN 1/);
    expect(params.slice(0, -4)).toEqual(countParams);
    expect(params.slice(-4, -2)).toEqual([100, 0]);
    expect(params.at(-2)).toContain("NatWest[[:space:]]+\\(UK\\)");
    expect(params.at(-2)).toContain("National[[:space:]]+Westminster[[:space:]]+Bank");

    const [[byDate, byDateParams]] = await search({ q: "NatWest" });
    expect(byDate).toContain("OR firm_individual ILIKE ANY($3::text[])");
    expect(byDateParams[2]).toContain("%National Westminster Bank%");
    expect(byDate).not.toContain("THEN 0");
    const [[noQuery, noQueryParams]] = await search({ sortBy: "relevance", order: "asc" });
    expect(noQuery).toContain("ORDER BY date_issued DESC NULLS LAST");
    expect(noQueryParams).toHaveLength(3);
  });

  it("defines fines-only from fine wording, not a monetary amount alone", () => {
    const predicate = enforcementFinesOnlyPredicate();
    expect(predicate).toContain("fine[ds]?");
    expect(predicate).toContain("court fine");
    expect(predicate).not.toContain("trusted_amount_gbp");
    expect(predicate).not.toContain("source_url");
    expect(predicate).not.toContain("notice_url");
    expect(predicate).toContain("no (?:financial |monetary |court )?");
    expect(predicate).toContain("previous|prior|historical|earlier");
    expect(predicate).toContain("potential");
    expect(predicate).toContain("ordered to pay (?:a )?fine");
  });

  it("distinguishes a current fine from redress-only and incidental historical wording", () => {
    expect(hasIdentifiedFineWording({ summary: "The firm repaid customers through redress; no fine was imposed." })).toBe(false);
    expect(hasIdentifiedFineWording({ summary: "A 2021 fine was mentioned in the notice; no fine was imposed for the current action, which required redress only." })).toBe(false);
    expect(hasIdentifiedFineWording({ summary: "The firm was fined £10m for previously undetected failures." })).toBe(true);
    expect(hasIdentifiedFineWording({ summary: "The firm was fined £10m; an earlier fine had addressed separate conduct." })).toBe(true);
    expect(hasIdentifiedFineWording({ summary: "Proceedings allege sanctions screening failures; the firm faces a potential fine of £10 million." })).toBe(false);
    expect(hasIdentifiedFineWording({ summary: "Proceedings allege sanctions screening failures; the firm faces a potential fine of £10 million but was fined £1 million for a separate offence." })).toBe(true);
    expect(hasIdentifiedFineWording({ summary: "The court ordered the firm to pay a fine; it could have faced a higher fine." })).toBe(true);
  });

  it("resolves natural-language year and fine queries like 'fines in 2023' instead of literal substring matching", async () => {
    unsafe.mockResolvedValueOnce([]).mockResolvedValueOnce([{ count: "1842" }]);
    const req = { method: "GET", query: { q: "fines in 2023", sortBy: "relevance" }, headers: { host: "regactions.com", cookie: siteTestCookie() } } as any;
    const res = response();

    await handler(req, res);

    const [recordsSql, params] = unsafe.mock.calls[0];
    expect(recordsSql).toContain("year_issued = $2");
    expect(recordsSql).toContain("court fine");
    expect(recordsSql).not.toContain("ILIKE $");
    expect(params).toContain(2023);
    expect(params).not.toContain("%fines in 2023%");
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json.mock.calls[0][0].filters).toMatchObject({
      year: [2023],
      outcome: "Fines only",
    });
    expect(res.json.mock.calls[0][0].resolvedScope).toMatchObject({
      year: 2023,
      yearSource: "query_hint",
      finesOnly: true,
    });
  });

  it("resolves country, regulator, theme, and firm queries paired with a year hint", async () => {
    // UK fines in 2023
    unsafe.mockReset().mockResolvedValueOnce([]).mockResolvedValueOnce([{ count: "42" }]);
    let res = response();
    await handler({ method: "GET", query: { q: "UK fines in 2023" }, headers: { host: "regactions.com", cookie: siteTestCookie() } } as any, res);
    let [recordsSql, params] = unsafe.mock.calls[0];
    expect(recordsSql).toContain("country_code = ANY");
    expect(recordsSql).toContain("year_issued =");
    expect(recordsSql).toContain("court fine");
    expect(params).toContainEqual(["GB"]);
    expect(params).toContain(2023);
    expect(res.json.mock.calls[0][0].resolvedScope).toMatchObject({
      countryCodes: ["GB"],
      countrySource: "query_hint",
      year: 2023,
      yearSource: "query_hint",
      finesOnly: true,
    });

    // AML fines in 2023
    unsafe.mockReset().mockResolvedValueOnce([]).mockResolvedValueOnce([{ count: "18" }]);
    res = response();
    await handler({ method: "GET", query: { q: "AML fines in 2023" }, headers: { host: "regactions.com", cookie: siteTestCookie() } } as any, res);
    [recordsSql, params] = unsafe.mock.calls[0];
    expect(recordsSql).toContain("year_issued =");
    expect(recordsSql).toContain("court fine");
    expect(recordsSql).toContain("COALESCE(summary, '') ILIKE ANY");
    expect(params).toContain(2023);
    expect(params).toContainEqual(expect.arrayContaining(["%aml%", "%anti%money%laundering%"]));

    // Barclays fines in 2023 -> firm lookup + year + finesOnly
    unsafe.mockReset().mockResolvedValueOnce([]).mockResolvedValueOnce([{ count: "2" }]);
    res = response();
    await handler({ method: "GET", query: { q: "Barclays fines in 2023" }, headers: { host: "regactions.com", cookie: siteTestCookie() } } as any, res);
    [recordsSql, params] = unsafe.mock.calls[0];
    expect(recordsSql).toContain("year_issued =");
    expect(recordsSql).toContain("court fine");
    expect(recordsSql).toContain("firm_individual ~* ANY");
    expect(params).toContain(2023);

    // Company names starting with a year ("2020 Financial Ltd") are NOT stripped as a year filter
    unsafe.mockReset().mockResolvedValueOnce([]).mockResolvedValueOnce([{ count: "0" }]);
    res = response();
    await handler({ method: "GET", query: { q: "2020 Financial Ltd" }, headers: { host: "regactions.com", cookie: siteTestCookie() } } as any, res);
    [recordsSql, params] = unsafe.mock.calls[0];
    expect(recordsSql).not.toContain("year_issued =");
    expect(params).toContain("%2020 Financial Ltd%");
  });
});

describe("Ask", () => {
  it("reads a question against the names on record, then answers it", async () => {
    unsafe.mockReset();
    unsafe.mockResolvedValueOnce([{ raw: "monzo bank limited", name: "Monzo Bank Limited", n: 1 }]);
    const headers = { host: "regactions.com", cookie: siteTestCookie() };
    const read = response();
    await handler({ method: "GET", query: { ask: "how much was noanza fined", askRead: "" }, headers } as any, read);
    expect(read.json.mock.calls[0][0].choices[0].label).toBe("Monzo Bank Limited");
    // Is the fine wording index in place, the answer, then the wider answer.
    unsafe.mockResolvedValueOnce([{ n: 1 }]).mockResolvedValueOnce([{ answer: { n: 0 } }]).mockResolvedValueOnce([{ answer: { n: 1, priced: 1, total: 5 } }]);
    const answered = response();
    await handler({ method: "GET", query: { ask: '"Monzo Bank Limited" fines 1999', askScope: "company", askKind: "fines" }, headers } as any, answered);
    expect(unsafe.mock.calls[3][1]).toContainEqual(["monzo bank limited"]);
    expect(answered.json.mock.calls[0][0].wider).toMatchObject({ n: 1, q: '"Monzo Bank Limited" actions' });
  });
  it("keeps a missed question from a visitor, and only then", async () => {
    const ask = async (agent: string, question: string) => {
      unsafe.mockReset();
      unsafe.mockResolvedValue([]);
      const res = response();
      await handler({ method: "GET", query: { ask: question, askRead: "" }, headers: { host: "regactions.com", cookie: siteTestCookie(), "user-agent": agent } } as any, res);
      await new Promise((done) => setTimeout(done, 0));
      expect(res.status).toHaveBeenCalledWith(200);
      return unsafe.mock.calls.filter(([text]: string[]) => /INSERT INTO public\.ask_/.test(text)).map(([text]: string[]) => (text.includes("ask_misses") ? "words" : "count"));
    };
    expect(await ask("Mozilla/5.0 Safari/604.1", "who has never been fined")).toEqual(["count", "words"]);
    expect(await ask("Mozilla/5.0 Safari/604.1", "FCA fines last year")).toEqual(["count"]);
    expect(await ask("Mozilla/5.0 RegActionsMonitor/1.0", "who has never been fined")).toEqual([]);
  });
  it("answers even when the question cannot be saved", async () => {
    unsafe.mockReset();
    unsafe.mockImplementation(async (text: string) => { if (text.includes("ask_daily_counts")) throw new Error("no such table"); return []; });
    const quiet = vi.spyOn(console, "error").mockImplementation(() => undefined), res = response();
    await handler({ method: "GET", query: { ask: "FCA fines last year", askRead: "" }, headers: { host: "regactions.com", cookie: siteTestCookie() } } as any, res);
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json.mock.calls[0][0].next).toBeTruthy();
    quiet.mockRestore();
  });
  it("gets ready before the first question without reading any records", async () => {
    unsafe.mockReset();
    unsafe.mockResolvedValue([]);
    const warmed = response();
    await handler({ method: "GET", query: { askWarm: "1" }, headers: { host: "regactions.com", cookie: siteTestCookie() } } as any, warmed);
    expect(warmed.status).toHaveBeenCalledWith(200);
    expect(warmed.json).toHaveBeenCalledWith({ ready: true });
    expect(unsafe.mock.calls.every(([text]: string[]) => !text.includes("WITH base"))).toBe(true);
  });
});

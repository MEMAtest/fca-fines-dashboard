import { describe, expect, it } from "vitest";
import { buildMonitorScopeQuery, buildMonitorSmokeMessage } from "./process-monitors.js";

describe("monitor scope query", () => {
  it("preserves regulator, year, theme, sector and text scope", () => {
    const result = buildMonitorScopeQuery(
      "/regulators/fca/analytics?year=2025&theme=AML&sector=Banking&q=controls",
      "2026-07-16T08:00:00.000Z",
    );
    expect(result.baseWhere).toContain("upper(regulator) = ANY($1::text[])");
    expect(result.baseWhere).toContain("year_issued = ANY($2::int[])");
    expect(result.baseWhere).toContain("jsonb_array_elements_text");
    expect(result.baseWhere).toContain("firm_category");
    expect(result.baseWhere).toContain("ILIKE");
    expect(result.values).toEqual([["FCA"], [2025], ["AML"], "Banking", "%controls%"]);
    expect(result.newWhere).toContain("created_at > $6::timestamptz");
  });

  it("keeps jurisdictions and sectors as separate groups", () => {
    const result = buildMonitorScopeQuery("/fines?country=GB,DE&sector=Banking,Payments", null);
    expect(result.values).toEqual([["GB","DE"],["Banking","Payments"]]);
    expect(result.baseWhere).toContain("country_code = ANY($1::text[])");
    expect(result.baseWhere).toContain("ANY($2::text[])");
  });

  it("supports multi-select comparison scopes", () => {
    const result = buildMonitorScopeQuery("/fines/compare?years=2024,2025&regulators=FCA,SEC&themes=AML,Market%20abuse", null);
    expect(result.values).toEqual([["FCA", "SEC"], [2024, 2025], ["AML", "Market abuse"]]);
    expect(result.newWhere).toBe(result.baseWhere);
  });
});

describe("monitor smoke delivery", () => {
  it("is visibly operational and cannot be mistaken for a new enforcement result", () => {
    const message = buildMonitorSmokeMessage({ label: "AML <Board>" });
    expect(message.subject).toContain("delivery test");
    expect(message.text).toContain("does not report a new enforcement case");
    expect(message.text).toContain("alter the monitor baseline");
    expect(message.html).toContain("AML &lt;Board&gt;");
    expect(message.html).not.toContain("AML <Board>");
  });
});

describe("monitor new-result rule", () => {
  it("applies the shared freshness rule (decision date + first-load guard), not created_at alone", () => {
    const result = buildMonitorScopeQuery("/search", "2026-10-11T08:00:00.000Z");
    expect(result.newWhere).toContain("monitor_rows.date_issued >= NOW() - INTERVAL '90 days'");
    expect(result.newWhere).toContain("first_seen_by_regulator");
    expect(result.baseWhere).toBe("");
    const monthly = buildMonitorScopeQuery("/search", "2026-10-11T08:00:00.000Z", 31);
    expect(monthly.newWhere).toContain("INTERVAL '90 days'");
  });
});

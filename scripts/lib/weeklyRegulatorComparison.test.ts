import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { compareWeeks, completedWeeks, renderWeeklyDraft, type WeeklyRow } from "./weeklyRegulatorComparison.js";

const now = new Date("2026-12-21T10:30:00Z");
function row(id: string, values: Partial<WeeklyRow> = {}): WeeklyRow {
  const fca = id.startsWith("uk");
  const url = fca ? "https://www.fca.org.uk/news/" + id : "https://www.sec.gov/news/" + id;
  return {
    id, public_case_id: id, regulator: fca ? "FCA" : "SEC", firm_individual: "Firm " + id, country_name: null,
    amount_original: 700, currency: "GBP", amount_gbp: 700, date_issued: "2026-12-17",
    breach_type: "Fine", summary: "A fine of £700 was imposed.", breach_categories: [],
    notice_url: url, source_url: url, source_resolved_url: url, source_link_status: "verified_detail",
    source_review_status: "clear", source_official_domain_match: true, source_last_verified_at: "2026-12-20",
    amount_quality: "reported", requires_amount_review: false, ...values,
  };
}
const sample = ["uk1", "uk2", "uk3", "us1", "us2"].map(id => row(id, {
  summary: "Notice concerning firm " + id + ": a fine of £700 was imposed.",
}));

describe("weekly editorial evidence", () => {
  it("uses only the last complete UTC week, including across a year boundary", () => {
    expect(completedWeeks(new Date("2027-01-03T23:59:59Z"))).toEqual({
      earlier: "2026-12-14", start: "2026-12-21", end: "2026-12-27", until: "2026-12-28",
    });
    const r = compareWeeks(["2026-12-06", "2026-12-07", "2026-12-14", "2026-12-20", "2026-12-21"]
      .map(id => row(id, { date_issued: id })), now);
    expect(r.current.evidence.map(e => e.date)).toEqual(["2026-12-14", "2026-12-20"]);
    expect(r.previous.evidence.map(e => e.date)).toEqual(["2026-12-07"]);
  });

  it("does not count duplicates or choose a more favourable conflicting row", () => {
    const r = compareWeeks([...sample, { ...sample[0], id: "copy" },
      { ...sample[1], id: "different", requires_amount_review: true }], now);
    expect(r.current.unique).toBe(5);
    expect(r.current.excluded).toBe(1);
    expect(r.current.evidence).toHaveLength(4);
    expect(r.status).toBe("insufficient_evidence");
    expect(() => renderWeeklyDraft(r)).toThrow("Insufficient evidence");
  });

  it("excludes disputed links, other regulators' domains and stale link checks", () => {
    const bad = [
      { source_resolved_url: "https://www.fca.org.uk.evil.example/x" },
      { source_resolved_url: "https://www.sec.gov/x" },
      { source_resolved_url: "https://user@www.fca.org.uk/x" },
      { source_link_status: "official_unverified" }, { source_official_domain_match: false },
      { source_last_verified_at: "2026-12-13" }, { source_review_status: "needs_review" },
      { source_last_verified_at: "2026-12-23" },
    ];
    const result = compareWeeks(bad.map((v, i) => row("uk" + i, v)), now);
    expect(result.current.evidence).toEqual([]);
    expect(result.current.excluded).toBe(bad.length);
  });

  it("holds uncertain amounts without calling the associated records non-monetary", () => {
    const r = compareWeeks([
      row("uk1", { requires_amount_review: true }), row("uk2", { amount_gbp: null }),
      row("uk3", { summary: "A fine of £700 was proposed." }),
      row("us1", { summary: "A fine of £700; under appeal." }), row("us2", { amount_quality: "aggregate_unallocated" }),
      row("us3", { amount_gbp: 1_000_000, amount_original: 1_000_000, summary: "Fined £1 million" }),
      row("us4", { summary: "No fine was imposed. Costs of £700 only." }),
      row("us5", { summary: "Redress of £700." }), row("uk4", { summary: "Fined £5,000." }),
    ], now);
    expect(r.current.evidence).toHaveLength(9);
    expect(r.current.fines).toBe(0);
    const text = renderWeeklyDraft(r);
    expect(text).toContain("None of the amounts met");
    expect(text).not.toMatch(/£0|£700|non-monetary|£5,000/);
  });

  it("withholds copied group amounts and honours rejected records", () => {
    const r = compareWeeks([row("uk1"), row("uk2", { source_resolved_url: row("uk1").notice_url }), row("us1")],
      now, { us1: "Data defect" });
    expect(r.current.evidence).toHaveLength(2);
    expect(r.current.fines).toBe(0);
    expect(r.current.regulators[0].links).toBe(1);
  });

  it("shows the largest contributor with native currency, concentration, residual, and matched scope", () => {
    const previous = [...sample, row("us3")].map(v => ({ ...v, date_issued: "2026-12-12", id: "old-" + v.id,
      public_case_id: "old-" + v.id }));
    const r = compareWeeks([...sample, row("uk4", { amount_original: 2000, currency: "EUR", amount_gbp: 1700,
      summary: "A fine of EUR 2,000 was imposed.", firm_individual: "Test [name] | <b>" }), ...previous], now);
    expect(r.current.fines).toBe(6);
    expect(r.current.pence).toBe(520000);
    const text = renderWeeklyDraft(r);
    expect(text).toContain("EUR 2,000");
    expect(text).toContain("32.7%");
    expect(text).toContain("£3,500.00");
    expect(text).toContain("https://www.fca.org.uk/news/uk4");
    expect(text).toContain("joint largest changes");
    expect(text).not.toContain("<b>");
    expect(text).toContain("Draft for editorial review only");
    expect(text).not.toContain("approved for publication");
  });

  it("a single jurisdiction cannot support a global comparison", () => {
    const r = compareWeeks(Array.from({ length: 10 }, (_, i) => row("uk" + i)), now);
    expect(r.status).toBe("insufficient_evidence");
  });

  it("keeps the weekly rehearsal private, read-only and separate from publication", () => {
    const workflow = readFileSync(".github/workflows/weekly-editorial-comparison.yml", "utf8");
    expect(workflow).toContain('cron: "30 9 * * 1"');
    expect(workflow).toContain("contents: read");
    expect(workflow).not.toMatch(/upload-artifact|--review-dir|OPENROUTER|SES_|approve-article|git push|contents: write/);
    const script = readFileSync("scripts/weekly-regulator-comparison.ts", "utf8");
    expect(script).toContain("BEGIN READ ONLY");
    expect(script).toContain("ROLLBACK");
    expect(script).toContain("trusted_amount_gbp::float8 AS amount_gbp");
    expect(script).toContain('flag: "wx", mode: 0o600');
  });
});

import { describe, expect, it } from "vitest";
import { findAmountOutliers, markedFigures, type OutlierRow } from "./amountOutliers.js";
import { convertToGbp } from "../scraper/lib/euFineHelpers.js";

const row = (o: Partial<OutlierRow>): OutlierRow => ({
  id: "r", regulator: "DNB", firm_individual: "X", date_issued: "2025-01-01", amount_original: 1000, currency: "EUR", amount_gbp: 850,
  summary: "", breach_type: "", amount_quality: "reported", requires_amount_review: false, ...o,
});

describe("amount outlier rules", () => {
  it("reads currency-marked figures only", () => {
    expect(markedFigures("fined €2.6 million on 6 May 2025 and £41,230 plus 620.000 Euro")).toEqual(expect.arrayContaining([2_600_000, 41_230, 620_000]));
    expect(markedFigures("On 5 August 2024 under section 12")).toEqual([]);
  });
  it("flags a stored amount 10x its own text figure (bunq, Travelex shapes)", () => {
    const out = findAmountOutliers([row({ id: "bunq", amount_original: 26_000_000, amount_gbp: 22_100_000, summary: "administrative fine of €2.6 million on bunq" })]);
    expect(out.map((o) => o.rule)).toContain("10x-text-figure");
  });
  it("flags >= 10x the regulator's previous max and >= GBP 1bn", () => {
    const rows = [row({ id: "a", amount_gbp: 100_000, amount_original: 100_000 }), row({ id: "b", date_issued: "2025-02-01", amount_gbp: 5_000_000, amount_original: 5_000_000 }), row({ id: "c", date_issued: "2025-03-01", regulator: "FINRA", amount_gbp: 2e9, amount_original: 2e9 })];
    const rules = findAmountOutliers(rows).map((o) => `${o.row.id}:${o.rule}`);
    expect(rules).toContain("b:10x-regulator-max");
    expect(rules).toContain("c:over-1bn");
  });
  it("does not flag consistent, reviewed, overridden or already-held rows", () => {
    const ok = row({ id: "ok", amount_original: 2_600_000, amount_gbp: 2_210_000, summary: "fine of €2.6 million" });
    const held = row({ id: "held", amount_gbp: 3e9, amount_original: 3e9, requires_amount_review: true });
    const ver = row({ id: "ver", amount_gbp: 3e9, amount_original: 3e9, amount_quality: "verified_override" });
    const rev = row({ id: "rev", amount_gbp: 3e9, amount_original: 3e9 });
    expect(findAmountOutliers([ok, held, ver, rev], new Set(["rev"]))).toEqual([]);
  });
});

describe("baseline does not chain off wrong values", () => {
  it("a flagged wrong amount does not make the next large amount look normal", () => {
    const rows = [
      row({ id: "a", amount_gbp: 100_000, amount_original: 100_000 }),
      row({ id: "wrong", date_issued: "2025-02-01", amount_gbp: 85_000_000, amount_original: 100_000_000 }),
      row({ id: "next", date_issued: "2025-03-01", amount_gbp: 20_000_000, amount_original: 20_000_000 }),
    ];
    const ids = findAmountOutliers(rows).map((o) => o.row.id);
    expect(ids).toContain("wrong");
    expect(ids).toContain("next");
  });
});

describe("FCA decision-notice figures never reach rankings", () => {
  it("flags Decision Notice URLs and hardship wording, unless reviewed", () => {
    const dn = row({ id: "dn", regulator: "FCA", amount_gbp: 1_000_000, amount_original: 1_000_000, notice_url: "https://www.fca.org.uk/publication/decision-notices/x.pdf" });
    const hard = row({ id: "h", regulator: "FCA", amount_gbp: 5_000, amount_original: 5_000, summary: "would have imposed a financial penalty of £5,000 had he not shown serious financial hardship" });
    const final = row({ id: "ok", regulator: "FCA", amount_gbp: 1_000_000, amount_original: 1_000_000, notice_url: "https://www.fca.org.uk/publication/final-notices/x.pdf" });
    expect(findAmountOutliers([dn, hard, final]).filter((o) => o.rule === "fca-decision-notice").map((o) => o.row.id).sort()).toEqual(["dn", "h"]);
    expect(findAmountOutliers([dn], new Set(["dn"]))).toEqual([]);
  });
});

describe("HTML-entity currency symbols", () => {
  it("reads &#x20AC;15,810 and flags a x1000 stored amount (DNB shape)", () => {
    expect(markedFigures("imposed an administrative fine of &#x20AC;15,810 on Black Swan")).toContain(15_810);
    const out = findAmountOutliers([row({ id: "bs", amount_original: 15_810_000, amount_gbp: 13_438_500, summary: "imposed an administrative fine of &#x20AC;15,810 on Black Swan" })]);
    expect(out.map((o) => o.rule)).toContain("10x-text-figure");
  });
});

describe("scale errors hidden by a corrupt headline", () => {
  it("flags stored = 1000 x a quoted figure even if the headline repeats the stored value", () => {
    const out = findAmountOutliers([row({ id: "z", amount_original: 75_000_000, amount_gbp: 63_750_000, summary: "Zenco fined €75,000,000 by DNB for ... imposed a fine of &#x20AC;75,000 on Zenco" })]);
    expect(out.map((o) => o.rule)).toContain("10x-text-figure");
  });
});

describe("issue 452: evidence-bound maximum review", () => {
  const cases = [
    {
      id: "9815762a-b720-4f93-8133-5ea9fe3843fd", regulator: "FISE", firm_individual: "Swedbank", date_issued: "2020-03-19",
      currency: "SEK", amount_original: 4_000_000_000, amount_gbp: 320_000_000,
      notice_url: "https://www.fi.se/contentassets/fd722f1e092b42c98910914969812a26/swedbank-beslut-2020-03-19-eng.pdf",
    }, {
      id: "60e10503-c432-4d55-9be4-897e74fa7f95", regulator: "FISE", firm_individual: "SEB", date_issued: "2020-06-25",
      currency: "SEK", amount_original: 1_000_000_000, amount_gbp: 80_000_000,
      notice_url: "https://www.fi.se/contentassets/01b17736b6d44d729350cdc6a5d0fa81/beslut-seb-2020-06-25-hela-eng.pdf",
    }, {
      id: "f39c9541-6dd0-4554-b635-7977d3179231", regulator: "FTDK", firm_individual: "SAXO BANK A/S", date_issued: "2026-01-23",
      currency: "DKK", amount_original: 313_000_000, amount_gbp: 35_682_000,
      notice_url: "https://www.finanstilsynet.dk/tilsyn/inspektionsredegoerelser-og-afgoerelser/2026/jan/administrativt-boedeforelaeg-til-saxo-bank-as",
    },
  ];
  it.each(cases)("requires attributed approval for $firm_individual, never just an ID", data => {
    const base = row({ id: "previous", regulator: data.regulator, date_issued: "2019-01-01", amount_gbp: data.regulator === "FTDK" ? 1_482_000 : 4_000_000 });
    const candidate = row(data);
    const approved = row({ ...data, review_status: "approved", review_attributed: true, review_evidence_url: data.notice_url });
    expect(convertToGbp(data.amount_original, data.currency)).toBe(data.amount_gbp);
    expect(findAmountOutliers([base, candidate], new Set([data.id])).map(c => c.rule)).toEqual(["10x-regulator-max"]);
    expect(findAmountOutliers([base, approved])).toEqual([]);
    expect(findAmountOutliers([base, { ...approved, summary: "fine of €2 million" }]).map(c => c.rule)).toEqual(["10x-text-figure"]);
    for (const changed of [
      { firm_individual: "another bank" }, { regulator: "FCA" }, { date_issued: "2020-01-01" },
      { amount_original: 100 }, { currency: "GBP" }, { amount_gbp: 1 }, { notice_url: null },
      { review_evidence_url: "" }, { review_attributed: false },
    ]) {
      expect(findAmountOutliers([base, { ...approved, ...changed }], new Set([data.id])).map(c => c.rule)).toEqual(["review-evidence-drift"]);
    }
    const held = { ...candidate, review_status: "required", requires_amount_review: true };
    const next = row({ id: "next", regulator: data.regulator, date_issued: "2026-05-01", amount_gbp: 50_000_000 });
    expect(findAmountOutliers([base, held, next]).map(c => c.row.id)).toEqual(["next"]);
    expect(findAmountOutliers([base, approved, next])).toEqual([]);
  });
});

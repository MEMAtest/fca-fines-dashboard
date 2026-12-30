import { NameIndex } from "../../src/data/askNames.js";
import { understand } from "../../src/data/askUnderstanding.js";
import { FCA_COURT_OUTCOME_SOURCE_PATHS } from "../../src/data/fcaFineReportScope.js";
import { expect, it } from "vitest";
it("restricts FCA fines to priced decisions outside court exclusions",()=>{
  const q=askQuery({ask:"How many fines did the FCA issue this year?"});
  expect(q?.text).toContain("WHEN regulator='FCA' THEN trusted_amount_gbp>0");
  expect(q?.params).toContainEqual(FCA_COURT_OUTCOME_SOURCE_PATHS);
  expect(askQuery({ask:"All FCA actions"})?.params).not.toContainEqual(FCA_COURT_OUTCOME_SOURCE_PATHS);
});
import { askQuery } from "./ask.js";
import { parseAsk, examples } from "../../src/data/ask.js";
import { PUBLIC_REGULATOR_CODES } from "../../src/data/regulatorCoverage.js";
it("limits default questions to the public list", () => {
  expect(PUBLIC_REGULATOR_CODES).toHaveLength(65);
  // Every regulator with its own page, the Bank of England's notices, the ICO and the CMA.
  expect(askQuery({ ask: "All fines" })?.params[0]).toEqual([...PUBLIC_REGULATOR_CODES, "PRA", "CMA", "ICO", "FRC", "OFSI", "PSR", "TPR", "SRA"]);
  // A court's fine in an ICO prosecution is not an ICO fine, whatever the summary says.
  expect(askQuery({ ask: "ICO fines", askKind: "fines" })?.text).toContain("WHEN regulator IN ('ICO','CMA','PSR','TPR','SRA') THEN breach_categories ? 'MONETARY_PENALTY'");
});
it.each(PUBLIC_REGULATOR_CODES)(
  "understands %s without broadening the scope",
  (code) => {
    const q = "How many fines did " + code + " issue in 2024?";
    expect(parseAsk(q).codes).toEqual([code]);
    expect(askQuery({ ask: q })?.params.slice(0, 2)).toEqual([[code], [2024]]);
  },
);
it.each(examples)("accepts %s", (q) => {
  const { next } = understand(q, new URLSearchParams(), new NameIndex([]));
  expect(parseAsk(new URLSearchParams(next).get("q") ?? "").error).toBe("");
});
it("binds firm strings and keeps group matching out of company answers", () => {
  const ask = examples[0];
  expect(parseAsk(ask).firm).toBe("Deutsche Bank AG");
  expect(askQuery({ ask })?.text).not.toContain("starts_with");
  expect(askQuery({ ask, askScope: "group" })?.text).toContain("starts_with");
  expect(askQuery({ ask: 'fines for "A_% test"' })?.text).not.toContain("a_%");
});
it("parses time, control and threshold constraints separately", () => {
  expect(
    parseAsk(
      "show me fines for customer due diligence failures over £1m last year",
      2026,
    ),
  ).toMatchObject({
    years: [2025],
    controlCodes: ["CDD_KYC"],
    minimum: 1000000,
    error: "",
  });
  expect(parseAsk("FCA and BaFin actions 2023 to 2025")).toMatchObject({
    years: [2023, 2024, 2025],
    codes: ["FCA", "BaFin"],
    allActions: true,
  });
  expect(askQuery({ ask: "FCA fines before 2023" })).toBeNull();
  expect(askQuery({ ask: "fines under £2m" })).toBeNull();
});
it("narrows only the evidence list when a bar or filter is chosen", () => {
  const ask = "FCA fines 2025";
  const all = askQuery({ ask })!, picked = askQuery({ ask, askRecords: "1", askRegulator: "FCA", askOnYear: "2025", askTheme: "AML", askName: "Monzo Bank Limited", askFind: "100% o'clock", askSort: "amount", askLimit: "100" })!;
  expect(all.text).toContain("'themes'");
  expect(picked.text).not.toContain("'themes'");
  expect(picked.text).toContain("LIMIT 100");
  expect(picked.text).toContain("FROM picked ORDER BY amount DESC");
  expect(picked.params).toEqual(expect.arrayContaining(["AML", "Monzo Bank Limited", "100% o'clock"]));
  expect(picked.text).not.toContain("o'clock");
});
it("bounds the evidence list and refuses a year that is not one", () => {
  expect(askQuery({ ask: "FCA fines", askRecords: "1", askLimit: "9999" })?.text).toContain("LIMIT 100 ");
  expect(askQuery({ ask: "FCA fines", askRecords: "1", askOnYear: "2025 OR 1=1" })).toBeNull();
  // Filters for the list never change the answer itself.
  expect(askQuery({ ask: "FCA fines", askRegulator: "SEC" })?.params).not.toContain("SEC");
});
it("finds records on which nothing states the subject", () => {
  expect(askQuery({ ask: "FCA fines", askRecords: "1", askTheme: "none" })?.text).toContain("NOT EXISTS");
});

import { expect, it } from "vitest";
import { askQuery } from "./ask.js";
import { parseAsk, examples } from "../../src/data/ask.js";
import { PUBLIC_REGULATOR_CODES } from "../../src/data/regulatorCoverage.js";
it("limits default questions to the public list", () => {
  expect(PUBLIC_REGULATOR_CODES).toHaveLength(65);
  expect(askQuery({ ask: "All fines" })?.params[0]).toEqual(
    PUBLIC_REGULATOR_CODES,
  );
});
it.each(PUBLIC_REGULATOR_CODES)(
  "understands %s without broadening the scope",
  (code) => {
    const q = "How many fines did " + code + " issue in 2024?";
    expect(parseAsk(q).codes).toEqual([code]);
    expect(askQuery({ ask: q })?.params.slice(0, 2)).toEqual([[code], [2024]]);
  },
);
it.each(examples)("accepts %s", (q) => expect(parseAsk(q).error).toBe(""));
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

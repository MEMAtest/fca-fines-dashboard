import { describe, expect, it } from "vitest";
import { enforcementSubject, withSubject } from "../lib/enforcementSubject.js";
import { fillSubjects } from "../lib/fillSubjects.js";
import { NON_THEME_CATEGORIES, isThemeCategory } from "../../../src/utils/labelConversion.js";

describe("what a case was about", () => {
  it.each([
    ["CVM", { processObject: "Apurar a eventual realização de operação fraudulenta no mercado" }, "FRAUD"],
    ["FSS", { violationSummary: "업무상 배임" }, "FRAUD"],
    ["SPK", { aciklama: "Piyasa bozucu nitelikte işlemler", ihlal: "VI-104.1" }, "MARKET_ABUSE"],
    ["SPK", { aciklama: "Piyasa dolandırıcılığı", ihlal: "6362 md.107" }, "MARKET_MANIPULATION"],
    ["CNBV", { conduct: "LIC - No cumplió con las obligaciones de su Comité de Auditoría" }, "GOVERNANCE"],
    ["OCC", { SubjectMatters: ["Theft / Misappropriation of Funds"] }, "FRAUD"],
  ])("reads %s in its own words", (regulator, raw, subject) => {
    expect(enforcementSubject({ regulator, firm: "A", raw })).toBe(subject);
    expect(enforcementSubject({ regulator, firm: "A", raw: JSON.stringify(JSON.stringify(raw)) })).toBe(subject);
  });
  it("reads BaFin in German", () => {
    expect(enforcementSubject({ regulator: "BaFin", firm: "Volksbank", summary: "Die Bafin hat ein Bußgeld festgesetzt. Grund: Meldungen an den Kontenvergleich fehlten." })).toBe("REPORTING");
  });
  it("does not read a subject out of the party's own name", () => {
    expect(enforcementSubject({ regulator: "SEBI", firm: "Fraud Prevention Ltd", summary: "Order in the matter of Fraud Prevention Ltd" })).toBeNull();
  });
  it("says nothing when the register does not state a subject", () => {
    expect(enforcementSubject({ regulator: "BCB", firm: "A", summary: "Multa por fraude" })).toBeNull();
    expect(enforcementSubject({ regulator: "FINRA", firm: "A", summary: "FINANCIAL INDUSTRY REGULATORY AUTHORITY LETTER OF ACCEPTANCE fraud" })).toBeNull();
  });
  it("adds a subject only when there is none, and keeps the action", () => {
    const input = { regulator: "ICO", firm: "A", summary: "Monetary penalty" };
    expect(withSubject(["MONETARY_PENALTY", "OTHER"], input)).toEqual(["MONETARY_PENALTY", "DATA_PROTECTION"]);
    expect(withSubject(["AML"], input)).toEqual(["AML"]);
  });
  it("does not call an action, a severity or a supervisor's department a theme", () => {
    expect(NON_THEME_CATEGORIES.some(isThemeCategory)).toBe(false);
    expect(isThemeCategory("AML")).toBe(true);
  });
});

it("keeps the cancelled licence read from a notice along with its subject", async () => {
  const rows = [{ key: "a", breachCategories: ["ENFORCEMENT_ACTION"] }];
  const sql = { unsafe: async () => [{ key: "a", categories: ["ENFORCEMENT_ACTION", "LICENCE_REVOCATION", "LICENSING"] }] };
  await fillSubjects(sql as never, "uk_enforcement_actions", rows, (row) => row.key, () => ({ regulator: "FCA", firm: "A" }));
  expect(rows[0].breachCategories).toEqual(["ENFORCEMENT_ACTION", "LICENCE_REVOCATION", "LICENSING"]);
});

it("does not read SEBI's insider trading term as financial sanctions", () => {
  expect(enforcementSubject({ regulator: "SEBI", firm: "X Ltd", summary: "Trading by a designated person in breach of the insider trading rules" })).toBe("INSIDER_TRADING");
});

it("keeps a stored subject when the register page gives none", async () => {
  const rows = [
    { key: "a", breachCategories: ["SUPERVISORY_SANCTION", "OTHER"] },
    { key: "b", breachCategories: ["SUPERVISORY_SANCTION"] },
  ];
  const sql = { unsafe: async () => [{ key: "a", categories: ["SUPERVISORY_SANCTION", "FRAUD"] }] };
  await fillSubjects(sql as never, "eu_fines", rows, (row) => row.key, () => ({ regulator: "BCB", firm: "A" }));
  expect(rows.map((row) => row.breachCategories)).toEqual([["SUPERVISORY_SANCTION", "FRAUD"], ["SUPERVISORY_SANCTION"]]);
});

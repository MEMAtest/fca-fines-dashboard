import { describe, expect, it } from "vitest";
import { firmSuggestions } from "./useFirmSuggestions.js";

const row = (firm_individual: string, regulator: string) => ({ firm_individual, regulator });

describe("firmSuggestions", () => {
  it("offers names, not cases that only mention the word", () => {
    const rows = [row("Simon A. Adagwuni", "FDIC"), row("Barclays Capital Inc.", "FINRA"), row("CACEIS UK", "FCA")];
    expect(firmSuggestions(rows, "barclays")).toEqual([{ name: "Barclays Capital Inc", regulators: ["FINRA"] }]);
  });

  it("shows one name once, with every regulator that acted, and puts names that start with the word first", () => {
    const rows = [row("Alejandro Monzo Rosa", "CNBV"), row("Monzo Bank Limited", "FCA"), row("Monzo Bank Limited", "PRA")];
    expect(firmSuggestions(rows, "Monzo")).toEqual([
      { name: "Monzo Bank Limited", regulators: ["FCA", "PRA"] },
      { name: "Alejandro Monzo Rosa", regulators: ["CNBV"] },
    ]);
  });

  it("matches the start of a word and ignores accents", () => {
    expect(firmSuggestions([row("Ícone Índico Ltda", "CVM")], "indi")).toHaveLength(1);
    expect(firmSuggestions([row("Common Fund", "SEC")], "mon")).toHaveLength(0);
  });
});

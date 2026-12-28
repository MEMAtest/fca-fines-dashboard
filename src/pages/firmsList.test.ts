import { describe, expect, it } from "vitest";
import { pageFrom } from "../components/premium/Pager.js";
import { firmLetters, listFirms } from "./firmsList.js";

const firm = (name: string, fineCount: number, latestDate: string | null) =>
  ({ name, slug: name.toLowerCase(), fineCount, totalAmount: 0, latestDate });
const firms = [firm("Zeta Bank", 1, "2020-01-01"), firm("Álpha Ltd", 4, null), firm("5 Star", 2, "2025-01-01")];

describe("firm list", () => {
  it("files accented names under their letter and digits together", () => {
    expect(firmLetters(firms)).toEqual(["0-9", "A", "Z"]);
  });
  it("keeps the server ranking by default and puts unknown dates last", () => {
    expect(listFirms(firms, { query: "", letter: "", sort: "total" }).map((f) => f.name)).toEqual(["Zeta Bank", "Álpha Ltd", "5 Star"]);
    expect(listFirms(firms, { query: "", letter: "", sort: "latest" }).map((f) => f.name)[2]).toBe("Álpha Ltd");
  });
  it("holds the page number in range", () => {
    expect(pageFrom("99", 3)).toBe(3);
    expect(pageFrom("abc", 3)).toBe(1);
  });
});

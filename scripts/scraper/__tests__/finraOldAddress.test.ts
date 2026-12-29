import { describe, expect, it } from "vitest";
import { planOldAddress, type FinraRow } from "../../corrections/suppressFinraOldAddress.js";

const OLD = "https://www.finra.org/sites/default/files/fda_documents/";
const NEW = "https://data-portal.finra.org/fda_documents/";
const row = (id: string, party: string, url: string, shown: number | null = null, date = "2026-04-17"): FinraRow => ({ id, party, url, shown, date });
const ids = (rows: FinraRow[]) => {
  const { hide, kept } = planOldAddress(rows);
  return { hide: hide.map((item) => [item.row.id, item.replacement.id]), kept: kept.map((item) => item.row.id) };
};

describe("FINRA rows under the old address", () => {
  it("hides the old copy of a decision and points to the same party's new row", () => {
    expect(ids([
      row("old", "JANE ROE", `${OLD}2025085359201%20Roe.pdf`, 5000),
      row("firm", "Roe Securities, Inc.", `${NEW}2025085359201%20Roe.pdf`, 9000),
      row("new", "Jane Roe", `${NEW}2025085359201%20Roe.pdf`, 5000),
    ])).toEqual({ hide: [["old", "new"]], kept: [] });
  });

  it("hides a row that names every party when the new rows name them one by one", () => {
    expect(ids([row("old", "A. Smith;B. Jones", `${OLD}2018056490335.pdf`), row("a", "A. Smith", `${NEW}2018056490335.pdf`), row("b", "B. Jones", `${NEW}2018056490335.pdf`)]))
      .toEqual({ hide: [["old", "a"]], kept: [] });
  });

  it("finds a renamed file by its case number", () => {
    expect(ids([row("old", "Jane Roe", `${OLD}2010022715608_FDA_AA3094.pdf`), row("new", "Jane Roe", `${NEW}2010022715608_FDA_ZZ1.pdf`)]).hide).toEqual([["old", "new"]]);
  });

  it("keeps an old row when hiding it would lose a fine or a decision", () => {
    expect(ids([
      row("fine", "Jane Roe", `${OLD}2010022715608.pdf`, 5000), row("new", "Jane Roe", `${NEW}2010022715608.pdf`),
      row("alone", "John Doe", `${OLD}2011022715608.pdf`),
      row("other day", "Jane Poe", `${OLD}2012022715608.pdf`), row("later", "Jane Poe", `${NEW}2012022715608.pdf`, null, "2026-05-01"),
    ])).toEqual({ hide: [], kept: ["fine", "alone", "other day"] });
  });
});

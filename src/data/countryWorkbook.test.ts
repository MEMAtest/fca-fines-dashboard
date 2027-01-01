import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { columnLetter, excelDate, makeWorkbook, workbookParts } from "../utils/workbook.js";
import { countryWorkbook } from "./countryWorkbook.js";
import { buildCountryIndex } from "./countryView.js";
import type { OwnDecision } from "./ownRatings.js";
import { comparableSnapshots } from "./scoreMovers.js";
import { seenToday } from "./seenToday.js";

const TODAY = "2026-12-29";
const own: OwnDecision[] = [{ id: 1, country: "PA", level: "avoid", reason: '=HYPERLINK("https://bad.example") & <b>"x"</b>', reviewOn: "2027-06-30", seen: seenToday("PA"), at: "2026-12-29T10:00:00.000Z" }];
const names = [{ id: "un" as const, publishedAt: "2026-12-27", readAt: "2026-12-28", records: 9, countries: { PA: [1, 2, 3] as [number, number, number] } }];
const open = async (input: Parameters<typeof countryWorkbook>[0]) => XLSX.read(await makeWorkbook(countryWorkbook(input)), { type: "array" });
const table = (book: XLSX.WorkBook, sheet: string) => XLSX.utils.sheet_to_json<Record<string, unknown>>(book.Sheets[sheet], { raw: true });

describe("the country risk Excel file", () => {
  it("explains a low score that is not rated lower risk, and only missing information causes it", async () => {
    const odd = buildCountryIndex().filter((entry) => entry.score !== null && entry.score <= 3.7 && entry.band !== "low");
    expect(odd.map(entry => entry.country.iso2).sort()).toEqual(["AS", "FM", "GG", "GU", "KI", "TV", "VI"]);
    expect(odd.every((entry) => entry.status === "provisional")).toBe(true);
    expect(JSON.stringify(table(await open({ today: TODAY, names, own: [] }), "About this file"))).toContain("some of its information is missing");
  });

  it("shows one public rating and the retained checks, even if only the scope changed", async () => {
    const book = await open({ today: "2027-01-01", names, own: [] });
    const about = JSON.stringify(table(book, "About this file"));
    expect(about).toContain("4.3.0");
    expect(about).toContain("0 to 3.7");
    expect(about).toContain("3.8 to 4.9");
    const rows = table(book, "Countries today");
    for (const code of ["GA", "TG", "LA", "LR", "TO"]) {
      expect(rows.find(row => row.Code === code)).toMatchObject({
        Rating: "High",
        "Enhanced checks (EU list applies)": "Every relationship",
        "Enhanced checks (EU list does not apply)": "Every relationship",
        "Checks retained": expect.stringContaining("Keep the existing checks"),
      });
    }
    expect(rows.find(row => row.Code === "CY")).toMatchObject({
      Rating: "Lower",
      "Enhanced checks (EU list applies)": "Where risk triggers apply",
      "Checks retained": expect.stringContaining("Keep the existing checks"),
    });
  });

  it("opens, and holds the same scores as the site", async () => {
    const book = await open({ today: TODAY, names, own: [] });
    expect(book.SheetNames).toEqual(["About this file", "Countries today", "Score history", "What changed"]);
    const rows = table(book, "Countries today");
    const index = buildCountryIndex();
    expect(rows).toHaveLength(index.length);
    for (const entry of index) expect(rows.find((row) => row.Code === entry.country.iso2)?.["Score (0 to 10)"] ?? null).toBe(entry.score);
    expect(rows.find((row) => row.Code === "PA")?.["Sanctioned names, UN list"]).toBe(6);
    expect(rows[0]).not.toHaveProperty("Your rating");
  });

  it("has every comparable score, in order", async () => {
    const rows = table(await open({ today: TODAY, names, own: [] }), "Score history");
    const taken = comparableSnapshots();
    const panama = Object.values(rows.find((row) => row.Code === "PA")!).filter((value) => typeof value === "number");
    expect(panama).toEqual(taken.map((snapshot) => snapshot.scores.PA));
    expect(String(rows.find((row) => row.Code === "RU")?.Note)).toContain("our scoring rule changed");
  });

  it("puts a firm's own rating beside ours, as text that can never run", async () => {
    const book = await open({ today: TODAY, names, own });
    expect(table(book, "Countries today").find((row) => row.Code === "PA")).toMatchObject({ "Your rating": "Do not do business", "Your reason": own[0].reason });
    expect(table(book, "Your decisions")[0]).toMatchObject({ Country: "Panama", "Your reason": own[0].reason });
    for (const sheet of Object.values(book.Sheets)) for (const cell of Object.values(sheet)) expect((cell as XLSX.CellObject)?.f).toBeUndefined();
  });

  it("says the counts are missing instead of showing noughts", async () => {
    const book = await open({ today: TODAY, names: null, own: [] });
    expect(Object.keys(table(book, "Countries today")[0]).some((title) => title.startsWith("Sanctioned names"))).toBe(false);
    expect(JSON.stringify(table(book, "About this file"))).toContain("We could not read these counts");
  });

  it("writes parts that are well formed", () => {
    for (const [path, text] of workbookParts(countryWorkbook({ today: TODAY, names, own }))) {
      expect(new DOMParser().parseFromString(text, "application/xml").querySelector("parsererror"), path).toBeNull();
    }
    expect([0, 25, 26, 51, 52, 701, 702].map(columnLetter)).toEqual(["A", "Z", "AA", "AZ", "BA", "ZZ", "AAA"]);
    expect(excelDate("2026-12-29")).toBe(46385);
  });
});

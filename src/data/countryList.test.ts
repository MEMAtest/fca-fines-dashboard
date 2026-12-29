import { describe, expect, it } from "vitest";
import { COUNTRIES } from "./countries.js";
import { countriesFromWatchlistPath, parseCountryRows, parseCountryText, watchlistPath } from "./countryList.js";
import { resolvePageWatch } from "./pageWatch.js";

const codes = (found: { countries: Array<{ iso2: string }> }) => found.countries.map((country) => country.iso2);

describe("reading a pasted list", () => {
  it("takes names and codes, one per line or separated", () => {
    expect(codes(parseCountryText("Panama\nUnited Arab Emirates\nGB, FR; DEU"))).toEqual(["PA", "AE", "GB", "FR", "DE"]);
    expect(codes(parseCountryText("GB FR PA"))).toEqual(["GB", "FR", "PA"]);
    expect(codes(parseCountryText("gb, fr"))).toEqual(["GB", "FR"]);
  });
  it("keeps a name with a comma in it whole, and drops repeats", () => {
    expect(codes(parseCountryText("Iran\niran\nIR"))).toEqual(["IR"]);
  });
  it("says what it did not recognise, and ignores numbers and blanks", () => {
    const found = parseCountryText("France\nAtlantis\n\n42\n");
    expect(codes(found)).toEqual(["FR"]);
    expect(found.unknown).toEqual(["Atlantis"]);
  });
  it("does not report the heading as unknown", () => {
    expect(parseCountryText("Country\nFrance").unknown).toEqual([]);
  });
});

describe("reading a spreadsheet", () => {
  it("finds the named column and leaves customers' names alone", () => {
    const found = parseCountryRows([["Customer", "Country of residence", "Notes"], ["Jordan Smith", "France", "is ok"], ["Chad Ltd", "Narnia", "no"], ["Georgia Hill", "PA", "in review"]]);
    expect(codes(found)).toEqual(["FR", "PA"]);
    expect(found.unknown).toEqual(["Narnia"]);
  });
  it("finds the column by its contents when there is no heading", () => {
    expect(codes(parseCountryRows([["1", "Acme", "GB"], ["2", "Birch", "FR"]]))).toEqual(["GB", "FR"]);
  });
  it("reads two country columns", () => {
    expect(codes(parseCountryRows([["Name", "Country of birth", "Nationality country"], ["A", "Kenya", "Norway"]]))).toEqual(["KE", "NO"]);
  });
  it("finds nothing in a sheet with no countries", () => {
    expect(parseCountryRows([["Name", "Amount"], ["Acme", "12"]])).toEqual({ countries: [], unknown: [] });
  });
});

describe("the address of a list", () => {
  it("is the same whatever the order, and opens the same countries", () => {
    const [a, b] = [parseCountryText("PA, GB").countries, parseCountryText("GB, PA, GB").countries];
    expect(watchlistPath(a)).toBe("/watchlist/gb-pa");
    expect(watchlistPath(b)).toBe(watchlistPath(a));
    expect(countriesFromWatchlistPath("/watchlist/GB-PA")!.map((country) => country.iso2)).toEqual(["GB", "PA"]);
  });
  it("fits every country we cover inside the sign-up limit", () => {
    const path = watchlistPath(COUNTRIES);
    expect(path.length).toBeLessThan(1000);
    expect(resolvePageWatch(path)?.countries).toHaveLength(COUNTRIES.length);
  });
  it("refuses unknown codes and an empty list", () => {
    for (const path of ["/watchlist", "/watchlist/", "/watchlist/zz", "/watchlist/gb-zz", "/watchlist/gbpa"]) expect(resolvePageWatch(path), path).toBeNull();
  });
});

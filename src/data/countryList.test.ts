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

describe("the ways people really write a list", () => {
  const read = (text: string) => { const found = parseCountryText(text); return [codes(found).join(" "), found.unknown.join("|")]; };
  it("never swaps one Korea or Congo for the other", () => {
    expect(read("Korea, Democratic People's Republic of")).toEqual(["KP", ""]);
    expect(read("Korea (the Democratic People's Republic of)\nKorea, Republic of")).toEqual(["KP KR", ""]);
    expect(read("Congo, DR\nCongo (DRC)\nCongo, The Democratic Republic of the")).toEqual(["CD", ""]);
    expect(read("Congo, Republic of the")).toEqual(["CG", ""]);
    expect(read("France, Korea, Democratic People's Republic of, Iran, Islamic Republic of, Spain")).toEqual(["FR KP IR ES", ""]);
    expect(read("Republic of China")[0]).toBe("TW");
  });
  it("keeps neighbours in a comma list apart", () => {
    expect(read("China, Hong Kong, Singapore")).toEqual(["CN HK SG", ""]);
    expect(read("Sudan, South Sudan, Chad")).toEqual(["SD SS TD", ""]);
  });
  it("reads official long names, short forms and bullets", () => {
    expect(read("England\nHolland\nThe Netherlands\nU.S\nHong Kong SAR\nSt. Lucia\nTrinidad & Tobago")).toEqual(["GB NL US HK LC TT", ""]);
    expect(read("- France\n2. Spain\n• GB/DE")).toEqual(["FR ES GB DE", ""]);
    expect(read("Tanzania, United Republic of\nBolivia (Plurinational State of)\nVenezuela (Bolivarian Republic of)\nMoldova, Republic of")).toEqual(["TZ BO VE MD", ""]);
  });
  it("does not take an American state for a country", () => {
    expect(read("Georgia State\nNew Mexico")).toEqual(["", "Georgia State|New Mexico"]);
  });
  it("finds every country under its own name, forwards and backwards", () => {
    for (const country of COUNTRIES) for (const name of [country.name, ...(country.aliases ?? [])]) expect(codes(parseCountryText(name)), name).toEqual([country.iso2]);
  });
});

describe("spreadsheets as people keep them", () => {
  const read = (rows: string[][]) => { const found = parseCountryRows(rows); return [codes(found).join(" "), found.unknown.join("|")]; };
  it("finds the heading under a title, and ignores yes and no answers", () => {
    expect(read([["Client register", "", ""], ["Customer", "PEP", "Country"], ["Acme", "NO", "Kenya"], ["Birch", "NO", "Peru"]])).toEqual(["KE PE", ""]);
    expect(read([["Country", "UK resident"], ["Kenya", "NO"], ["Peru", "NO"]])).toEqual(["KE PE", ""]);
  });
  it("ignores states, titles and people beside the country", () => {
    expect(read([["State of residence", "Country of residence"], ["GA", "US"], ["PA", "US"]])).toEqual(["US", ""]);
    expect(read([["Country", "Country manager"], ["Kenya", "Jordan"], ["Peru", "Chad"]])).toEqual(["KE PE", ""]);
    expect(read([["Title", "Name", "State"], ["MR", "Ash", "GA"], ["MS", "Birch", "PA"], ["MR", "Cole", "CA"]])).toEqual(["", ""]);
  });
  it("reads two countries in one cell, and reports what it cannot read", () => {
    expect(read([["Name", "Country"], ["A", "France, Germany"], ["B", "Narnia"], ["C", "N/A"]])).toEqual(["FR DE", "Narnia"]);
    expect(read([["Name", "Country"], ["A", "Narnia"], ["B", "Mordor"]])).toEqual(["", "Narnia|Mordor"]);
    expect(read([["Name", "Country"], ["A", "France"], ["B", "Germany"], ["C", "Spain"], ["D", "NA"]])).toEqual(["FR DE ES", "NA"]);
  });
  it("reads a column of codes with or without a heading", () => {
    expect(read([["Country"], ["NO"], ["PA"]])).toEqual(["NO PA", ""]);
    expect(read([["PA"], ["CA"], ["DE"]])).toEqual(["PA CA DE", ""]);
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

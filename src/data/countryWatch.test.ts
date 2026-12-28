import { describe, expect, it } from "vitest";
import { COUNTRIES, countrySlug, getCountryByIso2 } from "./countries.js";
import { countrySnapshot, nextBaseline, snapshotChanges } from "./countryWatchSnapshot.js";
import { resolvePageWatch } from "./pageWatch.js";

describe("what a watch covers", () => {
  it("covers every country page, a comparison and a regulator, under one address", () => {
    for (const country of COUNTRIES) {
      expect(resolvePageWatch(`/countries/${countrySlug(country)}`)?.countries.map((item) => item.iso2), country.name).toEqual([country.iso2]);
    }
    expect(resolvePageWatch("/countries/lebanon/?utm=x")).toMatchObject({ kind: "country", path: "/countries/lebanon", label: "Lebanon", frequency: "daily" });
    const pair = resolvePageWatch("/countries/compare/afghanistan-vs-north-korea");
    expect(pair?.countries.map((item) => item.iso2)).toEqual(["AF", "KP"]);
    expect(resolvePageWatch("/regulators/FCA")).toMatchObject({ kind: "regulator", path: "/regulators/fca", regulator: "FCA", frequency: "weekly" });
  });

  it("refuses pages it cannot watch", () => {
    for (const path of ["/", "/countries", "/countries/fatf-grey-list", "/countries/atlantis", "/countries/compare/france-vs-france", "/countries/compare/france", "/regulators/nope", "/search?q=x"]) {
      expect(resolvePageWatch(path), path).toBeNull();
    }
  });
});

describe("what counts as a change", () => {
  const today = countrySnapshot(getCountryByIso2("LB")!);

  it("stays silent when nothing changed, for every country", () => {
    for (const country of COUNTRIES) expect(snapshotChanges(country.name, countrySnapshot(country), countrySnapshot(country))).toEqual([]);
  });

  it("reports each published answer with before and after", () => {
    const before = { ...today, fatf: "Not currently listed", sanctions: "not under UN, UK, EU or US country sanctions", sanctionsKey: "", score: today.score! - 1 };
    const changes = snapshotChanges("Lebanon", before, today);
    expect(changes.map((change) => change.what)).toEqual(["FATF status", "Sanctions", "Risk score"]);
    expect(changes[0]).toEqual({ country: "Lebanon", topic: "fatf", what: "FATF status", before: "Not currently listed", after: today.fatf });
  });

  it("ignores reworded sentences, gaps in our own checks, small moves and new scoring methods", () => {
    expect(snapshotChanges("Lebanon", { ...today, sanctions: "worded differently" }, today)).toEqual([]);
    expect(snapshotChanges("Lebanon", today, { ...today, sanctions: null, sanctionsKey: "", dueDiligence: "Standard Due Diligence" })).toEqual([]);
    expect(snapshotChanges("Lebanon", { ...today, score: today.score! - 0.4 }, today)).toEqual([]);
    expect(snapshotChanges("Lebanon", { ...today, score: 1, methodology: "older" }, today)).toEqual([]);
  });

  it("adds up small moves and remembers the last known sanctions answer", () => {
    const start = { ...today, score: 5 };
    const step = nextBaseline(start, { ...today, score: 5.3 });
    expect(step.score).toBe(5);
    expect(snapshotChanges("Lebanon", step, { ...today, score: 5.6 })).toHaveLength(1);
    const gap = nextBaseline(today, { ...today, sanctions: null, sanctionsKey: "" });
    expect(gap).toMatchObject({ sanctions: today.sanctions, sanctionsKey: today.sanctionsKey });
  });
});

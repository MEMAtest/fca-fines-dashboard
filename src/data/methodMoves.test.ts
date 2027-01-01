import { describe, expect, it } from "vitest";
import { COUNTRIES } from "./countries.js";
import { buildCountryChanges, methodMoveEvents, recentChangesForCountry } from "./countryChanges.js";
import { METHOD_RELEASES } from "./methodMoves.js";
import snapshots from "./scoreSnapshots.json" with { type: "json" };

type Snapshot = { date: string; methodologyVersion?: string; scores: Record<string, number> };

describe("ratings that moved with a method", () => {
  const release = METHOD_RELEASES.find((item) => item.version === "4.3.0")!;
  const published = (snapshots as Snapshot[]).find((item) => item.date === release.date && item.methodologyVersion === release.version)!;

  it("records 17 moves and 4 first ratings for method 4.3.0, each for a place we rate, once", () => {
    const codes = [...release.moves, ...release.firstRated].map((item) => item.iso2);
    expect(release.moves).toHaveLength(17);
    expect(release.firstRated).toHaveLength(4);
    expect(new Set(codes).size).toBe(codes.length);
    for (const code of codes) expect(COUNTRIES.some((country) => country.iso2 === code), code).toBe(true);
    for (const move of release.moves) expect(move.from, move.iso2).not.toBe(move.to);
  });

  it("matches the scores published that day", () => {
    expect(published).toBeDefined();
    for (const item of [...release.moves, ...release.firstRated]) expect(published.scores[item.iso2], item.iso2).toBe(item.to);
  });

  it("puts the note on the country's own record", () => {
    const [first] = recentChangesForCountry("IM", 1);
    expect(first.title).toBe("Rating moved from 5.4 to 4.0 under our new method");
    expect(first.detail).toBe("High risk to Moderate risk. We changed how we rate country risk on 1 January 2027 (method 4.3.0).");
    expect(first).toMatchObject({ date: "2027-01-01", iso2: "IM", scope: "country", kind: "score", href: "/countries/methodology" });
    expect(recentChangesForCountry("MM", 1)[0].detail).toMatch(/^Still Very high risk\. /);
    expect(recentChangesForCountry("KI", 1)[0]).toMatchObject({ title: "First rated: 3.6, Moderate risk", detail: "We began rating Kiribati on 1 January 2027 (method 4.3.0)." });
  });

  it("adds nothing for a country whose rating did not move", () => {
    expect(methodMoveEvents("GB")).toEqual([]);
    expect(methodMoveEvents("ZZ")).toEqual([]);
  });

  it("keeps the site-wide feed to one entry for the method", () => {
    const feed = buildCountryChanges();
    expect(feed.filter((event) => event.kind === "score" && event.date === release.date && event.scope === "country")).toEqual([]);
    expect(feed.filter((event) => event.kind === "score" && event.date === release.date && event.scope === "global")).toHaveLength(1);
  });

  it("keeps a country's newer changes above the note", () => {
    const events = recentChangesForCountry("IR", 12);
    const dates = events.map((event) => event.date);
    expect([...dates].sort().reverse()).toEqual(dates);
  });
});

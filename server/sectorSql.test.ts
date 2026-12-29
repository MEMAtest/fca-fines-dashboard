import { expect, it } from "vitest";
import { SECTOR_GROUPS, UNCLASSIFIED, UNKNOWN_SECTOR } from "../src/data/sectorGroups.js";
import { askQuery } from "./services/ask.js";
import { mayBeInSql, sectorIsSql, sectorSql } from "./services/sectorSql.js";

it("has no question mark, which saved alerts would replace with a parameter", () => {
  expect(sectorSql).not.toContain("?");
});

it("has a quick test for every industry the rules can name", () => {
  const without = SECTOR_GROUPS.filter((group) => !mayBeInSql([group]));
  expect(without).toEqual(["Financial services (unspecified)", UNCLASSIFIED]);
  expect(mayBeInSql([])).toBeNull();
  // One industry that has no quick test means the full rules must decide.
  expect(mayBeInSql(["Payments", UNCLASSIFIED])).toBeNull();
});

it("lets through every kind of evidence for an industry", () => {
  const banking = mayBeInSql(["Banking"])!;
  for (const part of ["'credit institution'", "'FDIC'", "'%ubs ag%'", "'%은행%'", "regulator = 'ACPR'"]) expect(banking).toContain(part);
  expect(mayBeInSql(["Payments"])).toContain("'FCA'");
  expect(mayBeInSql(["Crypto"])).toContain("'payward'".slice(0, 6));
  expect(mayBeInSql([UNKNOWN_SECTOR])).toBe("(lower(trim(COALESCE(firm_category,''))) IN ('','n/a','sector not recorded'))");
});

it("still lets the full rules decide", () => {
  expect(sectorIsSql(["Payments"], "$1")).toBe(`CASE WHEN ${mayBeInSql(["Payments"])} THEN ${sectorSql} = ANY($1::text[]) ELSE false END`);
  expect(sectorIsSql([UNCLASSIFIED], "$1")).toBe(`${sectorSql} = ANY($1::text[])`);
});

it("rules out most records before working out the industry of the rest", () => {
  const text = askQuery({ ask: "fines", askKind: "fines", askRecords: "1", askSector: UNKNOWN_SECTOR })!.text;
  expect(text).toContain(`AND ${mayBeInSql([UNKNOWN_SECTOR])}`);
  expect(text).toMatch(/picked AS \(SELECT \* FROM cases WHERE sector=\$/);
});

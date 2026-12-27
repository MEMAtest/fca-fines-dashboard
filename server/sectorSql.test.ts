import { expect, it } from "vitest";
import { sectorSql } from "./services/sectorSql.js";

it("has no question mark, which saved alerts would replace with a parameter", () => {
  expect(sectorSql).not.toContain("?");
});

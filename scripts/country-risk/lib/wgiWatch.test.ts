import { it, expect } from "vitest";
import { publishedWorkbook, verifyWorkbookHashes } from "./wgiWatch.js";
import { WGI_2025 } from "../../../src/data/governanceV4.js";

it("requires the current publication and flags a newer release even alongside the old one", () => {
  const link = '<a href="/content/dam/sites/govindicators/doc/wgidataset_with_sourcedata-2026.xlsx">Scores</a>';
  expect(publishedWorkbook(link)).toMatch(/^https:\/\/www.worldbank.org\//);
  for (const page of ["", link + link.replace("2026", "2027"), link.replace("2026","2027"), link.replace('href="/','href="https://example.org/')])
    expect(() => publishedWorkbook(page)).toThrow();
});
it("blocks a changed workbook at either location", () => {
  const published = "67c38d2e9253fb1a72ee302c3b7c47b2ba7b177a04673163796ca1666f506ecb";
  expect(() => verifyWorkbookHashes(published, WGI_2025.sha256)).not.toThrow();
  expect(() => verifyWorkbookHashes("changed", WGI_2025.sha256)).toThrow();
  expect(() => verifyWorkbookHashes(published, "changed")).toThrow();
});

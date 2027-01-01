import { load } from "cheerio";
import { WGI_2025 } from "../../../src/data/governanceV4.js";

// The active methodology uses the reviewed release, not the historical
// Data360 series. Check both the current publication and the exact reviewed
// file. A pinned URL alone would not detect next year's edition.
export function publishedWorkbook(html: string) {
  const $ = load(html);
  const urls = new Set($("a[href]").toArray().map(a => $(a).attr("href")!)
    .filter(h => /wgidataset_with_sourcedata.*\.xlsx/i.test(h))
    .map(h => new URL(h, WGI_2025.sourceUrl).href));
  const expected = new URL(`/content/dam/sites/govindicators/doc/wgidataset_with_sourcedata-${Number(WGI_2025.vintage)+1}.xlsx`, WGI_2025.sourceUrl).href;
  if (urls.size !== 1 || !urls.has(expected)) throw Error("World Bank publication changed or missing. Review the latest WGI release.");
  return expected;
}

export function verifyWorkbookHashes(published: string, reviewed: string) {
  // The publication and catalogue copies have different workbook packaging.
  // Both were checked against all 191 reviewed jurisdictions at seven decimals.
  if (published !== "67c38d2e9253fb1a72ee302c3b7c47b2ba7b177a04673163796ca1666f506ecb" ||
      reviewed !== WGI_2025.sha256) throw Error("World Bank WGI workbook changed. Review required before promotion.");
}

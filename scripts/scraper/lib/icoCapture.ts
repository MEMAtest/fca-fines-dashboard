import { readFileSync, statSync } from "node:fs";
import { parseIcoSearchResponse, type IcoSearchResponse } from "./icoCases.js";

type Page = {
  pagination: { showingPageNumber: number; totalResults: number; totalPages: number;
    showingFrom: number; showingTo: number; hasMore: boolean; perPage: number };
  results: NonNullable<IcoSearchResponse["results"]>;
};

// This file is only the public API response. Always derive identities,
// amounts, labels and dates here, with the same parser as the direct reader.
export function validatedIcoPages(input: { at: string; pages: Page[] }, now = Date.now()) {
  const { at, pages } = input;
  const age = now - Date.parse(at);
  if (!Number.isFinite(age) || age < 0 || age > 4 * 3600_000)
    throw Error("Missing or stale ICO capture");
  if (!Array.isArray(pages) || !pages.length || pages.length > 100) throw Error("Missing ICO pages");
  const { totalResults: total, perPage } = pages[0].pagination;
  if (!Number.isInteger(total) || !Number.isInteger(perPage) || perPage <= 0 ||
      pages.length !== Math.ceil(total / perPage)) throw Error("Incomplete ICO catalogue");
  const urls = new Set<string>();
  const results = pages.flatMap(({ pagination: p, results }, i) => {
    const end = Math.min(total, (i + 1) * perPage);
    if (p.totalResults !== total || p.totalPages !== pages.length || p.perPage !== perPage ||
        p.showingPageNumber !== i + 1 || p.hasMore !== (i + 1 < pages.length) ||
        p.showingFrom !== i * perPage + 1 || p.showingTo !== end ||
        !Array.isArray(results) || results.length !== end - i * perPage)
      throw Error("Inconsistent ICO pagination");
    for (const item of results) {
      if (typeof item.url !== "string" || !/^\/action-weve-taken\/enforcement\/[a-z0-9/_-]+\/$/i.test(item.url)
          || urls.has(item.url) || parseIcoSearchResponse({results:[item]}).length !== 1)
        throw Error("Invalid or repeated ICO notice");
      urls.add(item.url);
    }
    return results;
  });
  return parseIcoSearchResponse({ results });
}

export function readIcoCapture(path: string) {
  const stat = statSync(path);
  if (!stat.isFile() || stat.size > 4_000_000) throw Error("Invalid ICO capture file");
  const records = validatedIcoPages(JSON.parse(readFileSync(path, "utf8")));
  // 188 cases in the January catalogue, including 66 monetary decisions.
  if (records.length < 150) throw Error("Unexpected drop in ICO enforcement catalogue");
  return records;
}

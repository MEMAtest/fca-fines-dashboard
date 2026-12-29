/**
 * Fetches the full text of SEC press releases already stored with only their first 500 characters, so that how each
 * case ended can be read. Only raw_payload.bodyText is written; no name, amount or date changes.
 *
 *   npx tsx scripts/scraper/fillSecReleaseText.ts [--limit 5]           (dry run: fetches, writes nothing)
 *   npx tsx scripts/scraper/fillSecReleaseText.ts --apply
 *
 * Runs in weekly-sec-backfill.yml, which gives the SEC the identification its fair-access policy asks for. One page
 * every half second, and it stops at the first refusal.
 */
import "dotenv/config";
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import { assertExpectedDbTarget, resolveConnectionString } from "../lib/dbTarget.js";
import { parseSecDetail, SEC_HEADERS } from "./scrapeSec.js";

const PAUSE_MS = 500;

async function main() {
  const apply = process.argv.includes("--apply");
  const at = process.argv.indexOf("--limit");
  const limit = at === -1 ? 5000 : Number(process.argv[at + 1]);
  const url = resolveConnectionString();
  if (!url) throw new Error("A database connection string is required");
  if (apply) assertExpectedDbTarget("fill-sec-release-text");
  const sql = postgres(url, { max: 1, ssl: url.includes("sslmode=") ? { rejectUnauthorized: false } : undefined });
  let filled = 0;
  let empty = 0;
  try {
    const pages = await sql<Array<{ page: string; ids: string[] }>>`
      SELECT raw_payload->>'detailUrl' AS page, array_agg(id::text) AS ids FROM eu_fines
       WHERE regulator = 'SEC' AND raw_payload->>'bodyText' IS NULL AND raw_payload->>'detailUrl' LIKE 'https://www.sec.gov/%'
       GROUP BY 1 ORDER BY max(date_issued) DESC LIMIT ${limit}`;
    console.log(`${pages.length} releases without their full text`);
    for (const { page, ids } of pages) {
      const response = await fetch(page, { headers: SEC_HEADERS, signal: AbortSignal.timeout(60_000) });
      if ([401, 403, 429].includes(response.status)) throw new Error(`SEC refused ${page} (HTTP ${response.status}); stopped after ${filled}.`);
      const { bodyText } = response.ok ? parseSecDetail(await response.text()) : { bodyText: "" };
      if (bodyText.length < 300) {
        empty += 1;
        console.warn(`No release text at ${page} (HTTP ${response.status})`);
      } else {
        filled += 1;
        if (apply) {
          await sql`UPDATE eu_fines SET raw_payload = raw_payload || jsonb_build_object('bodyText', ${bodyText}::text)
                     WHERE id = ANY(${ids}::uuid[]) AND raw_payload->>'bodyText' IS NULL`;
        }
      }
      if ((filled + empty) % 100 === 0) console.log(`${filled + empty} read`);
      await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
    }
  } finally {
    console.log(`${filled} releases ${apply ? "filled" : "read (dry run)"}, ${empty} without text`);
    await sql.end();
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}

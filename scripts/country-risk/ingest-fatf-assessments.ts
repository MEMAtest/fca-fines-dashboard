#!/usr/bin/env npx tsx
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseFatfWorkbook } from "./lib/fatfAssessmentParser.js";
import { applyFatfSupplement } from "../../src/data/fatfAssessmentSupplement.js";
import type {
  FatfAssessmentMethodology,
  FatfAssessmentRecord,
} from "../../src/data/fatfAssessmentData.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const OUT = join(ROOT, "src", "data", "fatfAssessmentData.ts");
const SOURCE_PAGE =
  "https://www.fatf-gafi.org/en/publications/Mutualevaluations/Assessment-ratings.html";
const URLS: Record<FatfAssessmentMethodology, string> = {
  "2013": "https://www.fatf-gafi.org/content/dam/fatf-gafi/Global-Network/consolidated-assessment-ratings-2013-methodology.xlsx.coredownload.inline.xlsx",
  "2022": "https://www.fatf-gafi.org/content/dam/fatf-gafi/Global-Network/consolidated-assessment-ratings-2022-methodology.xlsx.coredownload.inline.xlsx",
};
let browserDownloads: Promise<Record<FatfAssessmentMethodology, Buffer>> | undefined;

function arg(name: string): string | undefined {
  const inline = process.argv.find((value) => value.startsWith(`--${name}=`));
  if (inline) return inline.slice(name.length + 3);
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

async function loadWithPlaywright(): Promise<Record<FatfAssessmentMethodology, Buffer>> {
  if (browserDownloads) return browserDownloads;
  browserDownloads = (async () => {
    const { chromium } = await import("playwright");
    const configuredHeadless = process.env.FATF_BROWSER_HEADLESS;
    const browserModes = configuredHeadless === undefined
      ? [false, true]
      : [configuredHeadless !== "false"];
    let lastError: unknown;

    for (const headless of browserModes) {
      const browser = await chromium.launch({ headless });
      try {
        for (let attempt = 1; attempt <= 3; attempt++) {
          const context = await browser.newContext({
            acceptDownloads: true,
            viewport: { width: 1440, height: 1000 },
            userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
          });
          try {
            const page = await context.newPage();
            try {
              await page.goto(SOURCE_PAGE, { waitUntil: "domcontentloaded", timeout: 60_000 });
            } catch (error) {
              if (page.url() === "about:blank") throw error;
            }

            await page.waitForFunction(() => {
              const body = document.body?.innerText ?? "";
              const hasChallenge = /just a moment|checking your browser|captcha|challenge-platform/i.test(body);
              const links = [...document.querySelectorAll<HTMLAnchorElement>("a[href]")]
                .map((link) => link.href);
              const has2013 = links.some((href) => href.includes("consolidated-assessment-ratings-2013-methodology.xlsx"));
              const has2022 = links.some((href) => href.includes("consolidated-assessment-ratings-2022-methodology.xlsx"));
              return has2013 && has2022 && !hasChallenge;
            }, undefined, { timeout: 45_000 });

            const output = {} as Record<FatfAssessmentMethodology, Buffer>;
            for (const methodology of ["2013", "2022"] as const) {
              const filename = `consolidated-assessment-ratings-${methodology}-methodology.xlsx`;
              const link = page.locator(`a[href*="${filename}"]`).first();
              const [download] = await Promise.all([
                page.waitForEvent("download", { timeout: 60_000 }),
                link.click(),
              ]);
              const failure = await download.failure();
              if (failure) throw new Error(`FATF ${methodology} download failed: ${failure}`);
              const path = await download.path();
              if (!path) throw new Error(`Playwright did not retain the FATF ${methodology} download`);
              const buffer = await readFile(path);
              if (buffer.subarray(0, 2).toString("ascii") !== "PK") {
                throw new Error(`FATF ${methodology} download is not an XLSX workbook`);
              }
              output[methodology] = buffer;
            }
            return output;
          } catch (error) {
            lastError = error;
            console.warn(`FATF workbook Playwright ${headless ? "headless" : "headed"} attempt ${attempt} failed: ${error instanceof Error ? error.message : error}`);
          } finally {
            await context.close().catch(() => undefined);
          }
        }
      } finally {
        await browser.close();
      }
    }

    throw new Error(`FATF workbook browser lane failed: ${lastError instanceof Error ? lastError.message : lastError}`);
  })();
  return browserDownloads;
}

async function load(methodology: FatfAssessmentMethodology): Promise<Buffer> {
  const local = arg(`file-${methodology}`);
  if (local) return readFile(local);
  try {
    const response = await fetch(URLS[methodology], {
      headers: { "User-Agent": "Mozilla/5.0 RegActions-Country-Risk/2.0" },
      signal: AbortSignal.timeout(60_000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const buffer = Buffer.from(await response.arrayBuffer());
    if ((response.headers.get("content-type") ?? "").includes("text/html")) {
      throw new Error("HTML challenge response");
    }
    return buffer;
  } catch (error) {
    console.warn(`FATF ${methodology} direct fetch unavailable (${error instanceof Error ? error.message : error}); using Playwright browser lane.`);
    const downloads = await loadWithPlaywright();
    return downloads[methodology];
  }
}

function render(
  records: FatfAssessmentRecord[],
  hash: string,
  retrievedAt: string,
  sourceDates: Record<FatfAssessmentMethodology, string | null>,
): string {
  const entries = records.map((record) => `  ${JSON.stringify(record.iso2)}: ${JSON.stringify(record)},`).join("\n");
  return `/** GENERATED by scripts/country-risk/ingest-fatf-assessments.ts from official FATF workbooks. */
export type FatfAssessmentMethodology = "2013" | "2022";
export type FatfEffectivenessRating = "HE" | "SE" | "ME" | "LE";
export type FatfTechnicalRating = "C" | "LC" | "PC" | "NC";
export interface FatfAssessmentRecord {
  iso2: string;
  country: string;
  methodology: FatfAssessmentMethodology;
  assessmentDate?: string;
  ratingsDate?: string;
  effectiveness: Partial<Record<\`IO\${number}\`, FatfEffectivenessRating>>;
  technicalCompliance: Partial<Record<\`R\${number}\`, FatfTechnicalRating>>;
  technicalNotApplicable?: Array<\`R\${number}\`>;
}
export const FATF_ASSESSMENT_SOURCE = ${JSON.stringify(SOURCE_PAGE)};
export const FATF_ASSESSMENT_2013_EFFECTIVE_AT = ${JSON.stringify(sourceDates["2013"])};
export const FATF_ASSESSMENT_2022_EFFECTIVE_AT = ${JSON.stringify(sourceDates["2022"])};
export const FATF_ASSESSMENT_EFFECTIVE_AT = ${JSON.stringify(
    (() => {
      const dates = [sourceDates["2013"], sourceDates["2022"]].filter((value): value is string => Boolean(value)).sort();
      return dates[dates.length - 1] ?? null;
    })(),
  )};
export const FATF_ASSESSMENT_RETRIEVED_AT = ${JSON.stringify(retrievedAt)};
export const FATF_ASSESSMENT_SHA256 = ${JSON.stringify(hash)};
export const FATF_ASSESSMENT_RECORDS: Record<string, FatfAssessmentRecord> = {
${entries}
};
export function getFatfAssessment(iso2: string): FatfAssessmentRecord | undefined {
  return FATF_ASSESSMENT_RECORDS[iso2.toUpperCase()];
}
`;
}

async function main() {
  const buffers = await Promise.all([load("2013"), load("2022")]);
  const parsed2013 = parseFatfWorkbook(buffers[0], "2013");
  const parsed2022 = parseFatfWorkbook(buffers[1], "2022");
  if (parsed2013.records.length < 100) {
    throw new Error(`FATF 2013 coverage too small: ${parsed2013.records.length}`);
  }
  const merged = new Map(parsed2013.records.map((record) => [record.iso2, record]));
  for (const record of parsed2022.records) merged.set(record.iso2, record);
  const unresolved = [...new Set([...parsed2013.unresolvedCountries, ...parsed2022.unresolvedCountries])];
  if (unresolved.length) {
    throw new Error(`Unresolved FATF countries: ${unresolved.join(", ")}`);
  }

  const records = [...applyFatfSupplement(merged).values()].sort((a, b) => a.country.localeCompare(b.country));
  const hash = createHash("sha256").update(buffers[0]).update(buffers[1]).digest("hex");
  const retrievedAt = new Date().toISOString();
  console.log(`FATF assessments: ${records.length} countries (${parsed2022.records.length} on 2022 methodology)`);
  if (process.argv.includes("--dry-run")) return;
  await writeFile(OUT, render(records, hash, retrievedAt, {
    "2013": parsed2013.sourceUpdatedAt ?? null,
    "2022": parsed2022.sourceUpdatedAt ?? null,
  }));
  console.log(`Wrote ${OUT}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});

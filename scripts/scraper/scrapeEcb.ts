import "dotenv/config";
import * as cheerio from "cheerio";
import { fileURLToPath } from "node:url";
import {
  buildEuFineRecord,
  fetchText,
  makeAbsoluteUrl,
  normalizeWhitespace,
  parsePlainAmount,
  parseSlashDate,
} from "./lib/euFineHelpers.js";
import { runScraper } from "./lib/runScraper.js";

const ECB_URL =
  "https://www.bankingsupervision.europa.eu/activities/sanctions/supervisory-sanctions/html/index.en.html";

interface EcbRow {
  dateIssued: string;
  firmIndividual: string;
  amount: number | null;
  currency: string;
  area: string;
  finalNoticeUrl: string | null;
  sourceUrl: string;
  decisionStatus: string;
  /** The page also lists penalties national supervisors imposed. */
  imposedBy: string;
}

/** "2,000,000 (Supervised Entity) 773,000 (total amount) (19 natural persons…)" is 2,773,000 in all. */
export function ecbSum(text: string): number | null {
  const sums = text.match(/\d{1,3}(?:,\d{3})+/g);
  return sums ? sums.reduce((total, sum) => total + Number(sum.replace(/,/g, "")), 0) : parsePlainAmount(text);
}

export function parseEcbHtml(html: string): EcbRow[] {
  const $ = cheerio.load(html);
  const rows: EcbRow[] = [];
  let currentDate: string | null = null;
  let currentEntity: string | null = null;
  let currentFurtherLink: string | null = null;
  let currentStatus: string | null = null;

  // By heading, not by position: the page gained an "Imposed by" column in 2026.
  let column = { by: -1, sum: 1, area: 2, link: 3, status: 4 };
  let currentBy = "ECB";

  $("table tr").each((_, element) => {
    const row = $(element);
    const headings = row.children("th").map((_index, cell) => normalizeWhitespace($(cell).text())).get();
    if (/^Date of (?:ECB )?decision/i.test(headings[0] ?? "")) {
      const at = (pattern: RegExp) => headings.findIndex((heading) => pattern.test(heading)) - 1;
      column = { by: at(/^Imposed by/i), sum: at(/^(?:Sanction|Amount)/i), area: at(/^Area/i), link: at(/^Further/i), status: at(/status/i) };
      if (Math.min(column.sum, column.area, column.link, column.status) < 0) throw new Error(`ECB sanctions table has unexpected headings: ${headings.join(" | ")}`);
      return;
    }

    if (headings[0]) currentDate = parseSlashDate(headings[0]);
    const cells = row.find("td");
    if (cells.length === 0 || !currentDate) return;
    const text = (index: number) => normalizeWhitespace($(cells[index]).text());

    if (cells.length >= 5) {
      currentEntity = text(0);
      currentBy = column.by < 0 ? "ECB" : text(column.by);
      currentFurtherLink = makeAbsoluteUrl(ECB_URL, $(cells[column.link]).find("a").first().attr("href") || "");
      currentStatus = text(column.status);
    }
    const continues = cells.length === 2;
    if (!currentEntity || (cells.length < 5 && !continues)) return;
    rows.push({
      dateIssued: currentDate,
      firmIndividual: currentEntity,
      amount: ecbSum(text(continues ? 0 : column.sum)),
      currency: "EUR",
      area: text(continues ? 1 : column.area),
      finalNoticeUrl: currentFurtherLink,
      sourceUrl: ECB_URL,
      decisionStatus: currentStatus || "",
      imposedBy: currentBy,
    });
  });

  return rows;
}

export function buildEcbRecords(rows: EcbRow[]) {
  return rows.map((row) => {
    // The court struck out the penalty, so it is not a fine any more.
    const annulled = /annul+ed/i.test(row.decisionStatus);
    return buildEuFineRecord({
      regulator: "ECB",
      regulatorFullName: "European Central Bank Banking Supervision",
      countryCode: "EU",
      countryName: "European Union",
      // "29 natural persons related to X" reads as a headline, and the name check drops it.
      firmIndividual: row.firmIndividual.replace(/^(\d+) natural persons related to (.+)$/i, "$2 ($1 people)"),
      firmCategory: "Credit Institution",
      amount: annulled ? null : row.amount,
      identityAmount: row.amount,
      currency: row.currency,
      dateIssued: row.dateIssued,
      breachType: row.area,
      breachCategories: categorizeEcbArea(row.area),
      summary: `${row.firmIndividual} was sanctioned by ${row.imposedBy === "ECB" ? "the ECB" : `${row.imposedBy} (listed by the ECB)`} for ${row.area}. Status: ${row.decisionStatus || "Not stated"}.`,
      finalNoticeUrl: row.finalNoticeUrl,
      sourceUrl: row.sourceUrl,
      rawPayload: row,
    });
  });
}

function categorizeEcbArea(area: string) {
  const normalized = area.toLowerCase();
  const categories: string[] = [];

  if (normalized.includes("report")) {
    categories.push("REPORTING");
  }
  if (normalized.includes("capital")) {
    categories.push("CAPITAL");
  }
  if (normalized.includes("large exposure")) {
    categories.push("LARGE_EXPOSURES");
  }
  if (normalized.includes("governance")) {
    categories.push("GOVERNANCE");
  }

  return categories.length > 0 ? categories : ["BANKING_SUPERVISION"];
}

export async function loadEcbLiveRecords() {
  const html = await fetchText(ECB_URL);
  return buildEcbRecords(parseEcbHtml(html));
}

export async function main() {
  await runScraper({
    name: "🇪🇺 ECB Supervisory Sanctions Scraper",
    liveLoader: loadEcbLiveRecords,
    testLoader: loadEcbLiveRecords,
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((error) => {
    console.error("❌ ECB scraper failed:", error);
    process.exit(1);
  });
}

import { MARKET_ABUSE_WORDS } from "./lib/accusingLabels.js";
import "dotenv/config";
import { fileURLToPath } from "node:url";
import XLSX from "xlsx";
import {
  buildEuFineRecord,
  getCliFlags,
  normalizeWhitespace,
  parseScaledAmount,
} from "./lib/euFineHelpers.js";
import { runScraper } from "./lib/runScraper.js";
import {
  tidyFinraName,
  assignFinraFines,
  buildFineIndex,
  storedFinraFineRows,
  withFineSentence,
  type FinraFineIndex,
  type FinraFineRow,
} from "./lib/finraMonthlyFines.js";
import { syncFinraOutcomes } from "./lib/finraOutcomeSync.js";
import { loadFinraFineIndex, loadRecentReports, mergeFineRows } from "./lib/finraFineSources.js";
import { FINRA_MONTHLY_USER_AGENT } from "./lib/finraMonthlyReports.js";
import { matchFinraCases, reportCases } from "./lib/finraReportCases.js";

export const FINRA_EXPORT_URL =
  "https://data-portal.finra.org/exports/fda_export_all.xlsx";
export interface FinraActionEntry {
  caseNumber: string;
  respondent: string;
  dateIssued: string;
  documentType: string;
  actionUrl: string;
  summary: string;
}

export const FINRA_EXPORT_HEADERS = [
  "Case ID",
  "Title",
  "Action Date",
  "Document Type",
  "Individual Name",
  "Individual CRD#",
  "Firm Name",
  "Firm CRD#",
  "Has Related Cases",
  "Document Link",
  "Summary",
] as const;

function parseUsSlashDate(input: string) {
  const match = normalizeWhitespace(input).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) {
    return null;
  }

  const month = Number.parseInt(match[1] || "0", 10);
  const day = Number.parseInt(match[2] || "0", 10);
  const year = Number.parseInt(match[3] || "0", 10);

  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1900) {
    return null;
  }

  return `${year.toString().padStart(4, "0")}-${month
    .toString()
    .padStart(2, "0")}-${day.toString().padStart(2, "0")}`;
}

function parseFinraExportDate(value: unknown) {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    return value.toISOString().slice(0, 10);
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    const parsed = XLSX.SSF.parse_date_code(value);
    if (!parsed || parsed.y < 1900 || parsed.m < 1 || parsed.m > 12 || parsed.d < 1 || parsed.d > 31) {
      return null;
    }
    return `${String(parsed.y).padStart(4, "0")}-${String(parsed.m).padStart(2, "0")}-${String(parsed.d).padStart(2, "0")}`;
  }

  if (typeof value !== "string") return null;
  const normalized = normalizeWhitespace(value);
  if (!normalized) return null;
  const slashDate = parseUsSlashDate(normalized);
  if (slashDate) return slashDate;
  const shortSlashDate = normalized.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2})$/);
  if (shortSlashDate) {
    const month = Number.parseInt(shortSlashDate[1] || "0", 10);
    const day = Number.parseInt(shortSlashDate[2] || "0", 10);
    const year = 2000 + Number.parseInt(shortSlashDate[3] || "0", 10);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }
  const isoDate = normalized.match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T)/);
  if (!isoDate) return null;
  const year = Number.parseInt(isoDate[1] || "0", 10);
  const month = Number.parseInt(isoDate[2] || "0", 10);
  const day = Number.parseInt(isoDate[3] || "0", 10);
  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1900) return null;
  return `${isoDate[1]}-${isoDate[2]}-${isoDate[3]}`;
}

function finraCellText(value: unknown) {
  if (value === null || value === undefined) return "";
  return normalizeWhitespace(String(value));
}

/** Parse FINRA's official full export without relying on the obsolete archive HTML table. */
export function parseFinraExportWorkbook(buffer: Buffer | Uint8Array): FinraActionEntry[] {
  const workbook = XLSX.read(buffer, { type: "buffer", cellDates: true, raw: false });
  const sheet = workbook.Sheets.Export;
  if (!sheet) {
    throw new Error("FINRA official XLSX export is missing the required Export worksheet.");
  }

  const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "", raw: false }) as unknown[][];
  const header = (rows[0] || []).map(finraCellText);
  if (
    header.length !== FINRA_EXPORT_HEADERS.length ||
    FINRA_EXPORT_HEADERS.some((expected, index) => header[index] !== expected)
  ) {
    throw new Error(
      `FINRA official XLSX export headers changed; expected ${FINRA_EXPORT_HEADERS.join(", ")}.`,
    );
  }

  const entries: FinraActionEntry[] = [];
  for (const row of rows.slice(1)) {
    const caseNumber = finraCellText(row[0]);
    const title = finraCellText(row[1]);
    const dateIssued = parseFinraExportDate(row[2]);
    const documentType = finraCellText(row[3]);
    const individualName = finraCellText(row[4]);
    const firmName = finraCellText(row[6]);
    const actionUrl = finraCellText(row[9]);
    const respondents = [...new Set([individualName, firmName].filter(Boolean))];

    if (
      !caseNumber ||
      respondents.length === 0 ||
      !dateIssued ||
      !documentType ||
      !/^https?:\/\//i.test(actionUrl)
    ) {
      continue;
    }

    const suppliedSummary = finraCellText(row[10]) || title;
    respondents.forEach((respondent) => {
      entries.push({
        caseNumber,
        respondent,
        dateIssued,
        documentType,
        actionUrl,
        summary: suppliedSummary || `FINRA disciplinary action involving ${respondent}.`,
      });
    });
  }

  return entries;
}

export function parseFinraAmount(text: string) {
  const normalized = normalizeWhitespace(text);
  const explicitFinePatterns = [
    /\b(?:(?:is|are|was|were)\s+)?(?:censured\s+and\s+)?fined\s+(?:a\s+total\s+of\s+)?(?:USD\s*)?\$\s*([\d,]+(?:\.\d+)?)\s*(billion|million|thousand|bn|mn|m|k)?/i,
    /\b(?:fine|penalty)\s+of\s+(?:USD\s*)?\$\s*([\d,]+(?:\.\d+)?)\s*(billion|million|thousand|bn|mn|m|k)?/i,
    /\bordered\s+to\s+pay\s+(?:a\s+)?(?:USD\s*)?\$\s*([\d,]+(?:\.\d+)?)\s*(billion|million|thousand|bn|mn|m|k)?\s+(?:fine|penalty)/i,
  ];

  for (const pattern of explicitFinePatterns) {
    const match = normalized.match(pattern);
    if (match?.[1]) {
      const amount = parseScaledAmount(match[1], match[2]);
      if (amount !== null) return amount;
    }
  }

  return null;
}

function categorizeFinraRecord(documentType: string, summary: string) {
  const corpus = `${documentType} ${summary}`.toLowerCase();
  const categories: string[] = [];

  if (/fraud|misrepresentation|false statement|misleading|deceptive/.test(corpus)) {
    categories.push("CONDUCT");
  }
  if (/disclosure|books and records|focus report|recordkeeping/.test(corpus)) {
    categories.push("DISCLOSURE");
  }
  if (MARKET_ABUSE_WORDS.test(corpus)) {
    categories.push("MARKET_ABUSE");
  }
  if (/supervision|supervisory|oversight|written supervisory procedures/.test(corpus)) {
    categories.push("GOVERNANCE");
  }
  if (/\baml|money laundering|customer due diligence|suspicious activity/.test(corpus)) {
    categories.push("AML");
  }
  if (/best interest|reg bi/.test(corpus)) {
    categories.push("CONDUCT");
  }

  return categories.length > 0 ? categories : ["SUPERVISORY_SANCTION"];
}

export function buildFinraRecords(
  entries: FinraActionEntry[],
  fineIndex: FinraFineIndex = buildFineIndex(storedFinraFineRows()),
) {
  const dedupedEntries = [...new Map(
    entries.map((entry) => [
      `${entry.caseNumber}::${entry.respondent}::${entry.dateIssued}::${entry.actionUrl}`,
      entry,
    ]),
  ).values()];

  const fines = assignFinraFines(
    dedupedEntries.map((entry) => ({
      entry,
      caseNumber: entry.caseNumber,
      party: tidyFinraName(entry.respondent),
      documentType: entry.documentType,
      date: entry.dateIssued,
    })),
    fineIndex,
  );
  const fineByEntry = new Map([...fines].map(([ref, fine]) => [ref.entry, fine]));
  // One export summary serves every respondent on a case, so its figure may be another's.
  const respondents = new Map<string, Set<string>>();
  for (const entry of dedupedEntries) {
    respondents.set(entry.caseNumber, (respondents.get(entry.caseNumber) ?? new Set()).add(entry.respondent));
  }

  return dedupedEntries.map((entry) => {
    const fine = fineByEntry.get(entry);
    const fromSummary = parseFinraAmount(entry.summary);
    // A complaint is an allegation: it has no fine.
    const usable = !/^complaint/i.test(entry.documentType) && respondents.get(entry.caseNumber)!.size === 1;
    const summary = fine ? withFineSentence(entry.summary, entry.respondent, fine) : entry.summary;

    const record = buildEuFineRecord({
      regulator: "FINRA",
      regulatorFullName: "Financial Industry Regulatory Authority",
      countryCode: "US",
      countryName: "United States",
      firmIndividual: entry.respondent,
      firmCategory: null,
      // The monthly report states the fine; the export's summary rarely does.
      amount: fine?.fine ?? (usable ? fromSummary : null),
      // The hash has always held the summary's figure, so existing rows update in place.
      legacyAmountIdentity: fromSummary,
      currency: "USD",
      dateIssued: entry.dateIssued,
      breachType: entry.documentType,
      breachCategories: categorizeFinraRecord(entry.documentType, entry.summary),
      summary,
      finalNoticeUrl: entry.actionUrl,
      sourceUrl: entry.actionUrl,
      rawPayload: entry,
    });
    // Tidied after the hash is made, which holds FINRA's own wording, so stored rows still match.
    return { ...record, firmIndividual: tidyFinraName(entry.respondent) };
  });
}

/** The register's full export, or null when FINRA refuses it. */
async function loadExport() {
  const response = await fetch(FINRA_EXPORT_URL, {
    signal: AbortSignal.timeout(120_000),
    headers: {
      "User-Agent": process.env.FINRA_USER_AGENT || FINRA_MONTHLY_USER_AGENT,
      Accept: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/octet-stream;q=0.9,*/*;q=0.8",
    },
  });
  if ([401, 403, 429].includes(response.status)) return null;
  if (!response.ok) throw new Error(`FINRA official XLSX export failed with HTTP ${response.status}.`);
  const entries = parseFinraExportWorkbook(Buffer.from(await response.arrayBuffer()));
  console.log(`📊 FINRA official XLSX export yielded ${entries.length} respondent-level rows`);
  return entries;
}

/** The report lines of this run, so the outcome step does not ask FINRA for them again. */
let recentLines: FinraFineRow[] = [];

export async function loadFinraReportRecords() {
  const reports = await loadRecentReports();
  recentLines = reports.flatMap(({ report, entries }) => entries.map((entry) => ({ ...entry, report: report.month })));
  const records = reports.flatMap(({ report, entries }) => reportCases(report, entries));
  console.log(`📊 FINRA's newest monthly reports list ${records.length} final actions`);
  return records;
}

export async function main() {
  const entries = await loadExport();
  if (!entries) console.warn("⚠️ FINRA refuses its export; taking new cases from its monthly reports. Its archive is off limits (robots.txt).");
  const load = entries ? async () => buildFinraRecords(entries, await loadFinraFineIndex()) : loadFinraReportRecords;
  await runScraper({
    name: "🇺🇸 FINRA Disciplinary Actions Scraper",
    region: "North America",
    liveLoader: load,
    testLoader: load,
    // A report that cannot be read must not clear an amount already stored.
    preserveExistingEnrichmentWhenIncomingAmountNull: true,
    afterUpsert: async (sql) => { await syncFinraOutcomes(sql, mergeFineRows(storedFinraFineRows(), recentLines)); },
    // Three months of reports are not the whole register.
    ...(entries ? {} : { qualityContract: { preparedBatchScope: "incremental" as const }, matchStored: matchFinraCases }),
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((error) => {
    console.error("❌ FINRA scraper failed:", error);
    process.exit(1);
  });
}

/**
 * FRB (Federal Reserve Board — USA) Scraper
 *
 * Strategy: Official CSV export behind the enforcement-actions search tool.
 * URL: https://www.federalreserve.gov/supervisionreg/files/enforcementactions.csv
 * (linked from https://www.federalreserve.gov/supervisionreg/enforcementactions.htm).
 *
 * Difficulty: 3/10 (Low) — a single official CSV of every enforcement action.
 * Note: since 2018 the FRB no longer puts fine amounts in this export (see lib/frbPenalty.ts). Many actions are
 *   non-monetary (Written Agreements, Cease & Desist, Prohibitions), so most rows
 *   carry a null amount. Where the Action column embeds a penalty (e.g.
 *   "Civil Money Penalty $5,000") the amount is parsed out.
 * Language: English.
 *
 * Run: npx tsx scripts/scraper/scrapeFrb.ts --dry-run
 */

import "dotenv/config";
import { parse } from "csv-parse/sync";
import { fileURLToPath } from "node:url";
import {
  makeAbsoluteUrl,
  buildEuFineRecord,
  fetchText,
  getCliFlags,
  normalizeWhitespace,
  parsePlainAmount,
  parseScaledAmount,
  type DbReadyRecord,
} from "./lib/euFineHelpers.js";
import { fetchFrbPenalty } from "./lib/frbPenalty.js";
import { runScraper } from "./lib/runScraper.js";

const FRB_CSV_URL =
  "https://www.federalreserve.gov/supervisionreg/files/enforcementactions.csv";
const FRB_SOURCE_URL =
  "https://www.federalreserve.gov/supervisionreg/enforcementactions.htm";

export interface FrbCsvRow {
  effectiveDate: string;
  terminationDate: string;
  individual: string;
  individualAffiliation: string;
  bankingOrganization: string;
  action: string;
  url: string;
  name: string;
  note: string;
  /** The sum read from the order itself, when the list gives none. */
  penaltyRead?: number | null;
}

// Earlier fines were read once and are held in scripts/corrections/data/verifiedAmountCorrections.json.
const READ_ORDERS_FROM = "2026-12-01";
export const needsOrderRead = (row: FrbCsvRow) =>
  /civil money penalt/i.test(row.action) && !row.action.includes("$") && /federalreserve\.gov|^\//.test(row.url) && row.effectiveDate.slice(0, 10) >= READ_ORDERS_FROM;

interface RawCsvRecord {
  "Effective Date"?: string;
  "Termination Date"?: string;
  Individual?: string;
  "Individual Affiliation"?: string;
  "Banking Organization"?: string;
  Action?: string;
  URL?: string;
  Name?: string;
  Note?: string;
}

function parseFrbDate(value: string): string | null {
  const match = normalizeWhitespace(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match ? `${match[1]}-${match[2]}-${match[3]}` : null;
}

/**
 * The FRB Action column sometimes embeds the penalty, e.g.
 * "Civil Money Penalty $10,000" or "Cease and Desist Order, Civil Money Penalty $50,000".
 */
export function parseFrbAmount(action: string): number | null {
  const match = normalizeWhitespace(action).match(/\$\s*([\d,]+(?:\.\d+)?)(?:\s*(thousand|million|billion)\b)?/i);
  return match ? parseScaledAmount(match[1], match[2]) : null;
}

/** The amount before "million" was read. Used only so stored records keep their identity. */
function unscaledFrbAmount(action: string): number | null {
  const match = normalizeWhitespace(action).match(/\$\s*([\d,]+(?:\.\d+)?)/);
  return match ? parsePlainAmount(match[1]) : null;
}

/**
 * FRB actions target either a named Individual or a Banking Organization
 * (occasionally both). Prefer the individual when named, else the organisation.
 */
export function extractFrbEntity(row: FrbCsvRow): string {
  const individual = normalizeWhitespace(row.individual);
  const org = normalizeWhitespace(row.bankingOrganization);

  if (individual && org) {
    return `${individual} (${org})`;
  }
  return individual || org;
}

export function categorizeFrbAction(action: string): string[] {
  const normalized = action.toLowerCase();
  const categories: string[] = [];

  if (/civil money penalty/.test(normalized)) {
    categories.push("MONETARY_SANCTION");
  }
  if (/prohibition|section 19|removal/.test(normalized)) {
    categories.push("PROHIBITION");
  }
  if (/cease and desist/.test(normalized)) {
    categories.push("CEASE_AND_DESIST");
  }
  if (/written agreement/.test(normalized)) {
    categories.push("WRITTEN_AGREEMENT");
  }
  if (/prompt corrective action|capital/.test(normalized)) {
    categories.push("CAPITAL_LIQUIDITY");
  }
  if (/bsa|aml|money laundering/.test(normalized)) {
    categories.push("AML");
  }

  return categories.length > 0 ? [...new Set(categories)] : ["SUPERVISORY_SANCTION"];
}

export function parseFrbCsv(csv: string): FrbCsvRow[] {
  const records = parse(csv, {
    columns: true,
    skip_empty_lines: true,
    bom: true,
    relax_column_count: true,
    trim: true,
  }) as RawCsvRecord[];

  return records.map((record) => ({
    effectiveDate: record["Effective Date"] || "",
    terminationDate: record["Termination Date"] || "",
    individual: record.Individual || "",
    individualAffiliation: record["Individual Affiliation"] || "",
    bankingOrganization: record["Banking Organization"] || "",
    action: record.Action || "",
    url: record.URL || "",
    name: record.Name || "",
    note: record.Note || "",
  }));
}

export function buildFrbRecord(row: FrbCsvRow): DbReadyRecord | null {
  const dateIssued = parseFrbDate(row.effectiveDate);
  const firm = extractFrbEntity(row);

  if (!dateIssued || !firm) {
    return null;
  }

  const action = normalizeWhitespace(row.action) || "Enforcement action";
  const amount = parseFrbAmount(row.action) ?? row.penaltyRead ?? null;
  // The FRB CSV mixes absolute and relative notice URLs; a relative one stored
  // raw resolves against regactions.com and 404s. Absolutize before storing
  // AND before hashing so a later absolute re-serve doesn't duplicate the row.
  const rawUrl = normalizeWhitespace(row.url);
  const url = rawUrl ? makeAbsoluteUrl(FRB_SOURCE_URL, rawUrl) : null;

  return buildEuFineRecord({
    regulator: "FRB",
    regulatorFullName: "Federal Reserve Board",
    countryCode: "US",
    countryName: "United States",
    firmIndividual: firm,
    firmCategory: normalizeWhitespace(row.individual) ? "Individual" : "Banking Organization",
    amount,
    legacyAmountIdentity: unscaledFrbAmount(row.action),
    currency: "USD",
    dateIssued,
    breachType: action,
    breachCategories: categorizeFrbAction(action),
    summary: amount
      ? `${firm} — ${action} by the Federal Reserve Board.`
      : `${firm} subject to a Federal Reserve Board ${action.toLowerCase()}.`,
    finalNoticeUrl: url,
    sourceUrl: FRB_SOURCE_URL,
    // Effective date + entity + action + release URL is unique per FRB action.
    dedupeKey: `${dateIssued}::${firm}::${action}::${url ?? "no-url"}`,
    rawPayload: row,
  });
}

export function buildFrbRecords(rows: FrbCsvRow[]): DbReadyRecord[] {
  const seen = new Map<string, DbReadyRecord>();

  for (const row of rows) {
    const record = buildFrbRecord(row);
    if (record) {
      seen.set(record.contentHash, record);
    }
  }

  return [...seen.values()].sort((left, right) =>
    right.dateIssued.localeCompare(left.dateIssued),
  );
}

export async function loadFrbLiveRecords(): Promise<DbReadyRecord[]> {
  const flags = getCliFlags();
  const csv = await fetchText(FRB_CSV_URL, { timeout: 90000 });
  const rows = parseFrbCsv(csv);
  for (const row of rows.filter(needsOrderRead)) {
    row.penaltyRead = await fetchFrbPenalty(row.individual || row.bankingOrganization, makeAbsoluteUrl(FRB_SOURCE_URL, row.url));
  }
  const records = buildFrbRecords(rows);
  return flags.limit && flags.limit > 0 ? records.slice(0, flags.limit) : records;
}

export async function main() {
  await runScraper({
    name: "🇺🇸 FRB Enforcement Actions Scraper",
    region: "North America",
    regulatorCode: "FRB",
    liveLoader: loadFrbLiveRecords,
    testLoader: loadFrbLiveRecords,
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((error) => {
    console.error("❌ FRB scraper failed:", error);
    process.exit(1);
  });
}

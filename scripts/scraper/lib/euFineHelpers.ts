import { extractText, getDocumentProxy } from 'unpdf';
import { fillSubjects } from './fillSubjects.js';
import { currentNoticeAddress } from './movedNotices.js';
import axios, { type AxiosRequestConfig } from 'axios';
import crypto from 'crypto';
import postgres, { type Sql } from 'postgres';
import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import * as dotenv from 'dotenv';
import { loadVerifiedCorrectionIds, loadVerifiedNameIds, protectVerifiedAmounts } from './protectVerifiedAmounts.js';
import { assertExpectedDbTarget, resolveConnectionString } from '../../lib/dbTarget.js';
import { extractAmountFromText } from './amountText.js';
import { decodeHtmlEntities } from './entityName.js';

dotenv.config();

const execFileAsync = promisify(execFile);

const DEFAULT_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (compatible; MEMA-Regulatory-Scraper/1.0; +https://regactions.com)',
  'Accept-Language': 'en-GB,en;q=0.9',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
};

const EUR_RATES: Record<string, number> = {
  EUR: 1,
  GBP: 1.18,
  USD: 0.92,
  CHF: 1.09,
  AED: 0.25,
  CAD: 0.64,
  CZK: 0.041,
  DKK: 0.134,
  INR: 0.011,
  HKD: 0.12,
  NOK: 0.089,
  SEK: 0.092,
  TWD: 0.029,
  BRL: 0.17,
  MXN: 0.046,
  CLP: 0.00096,
  ZAR: 0.051,
  AUD: 0.60,
  SGD: 0.69,
  NZD: 0.55,
  JPY: 0.0061,
  CNY: 0.13,
  KRW: 0.00067,
  SAR: 0.24,
  NGN: 0.00058,
  IDR: 0.000057,
  THB: 0.026,
  COP: 0.00022,
  ARS: 0.00083,
  KES: 0.0071,
  MYR: 0.21,
  KYD: 1.10,
  BMD: 0.92,
  TRY: 0.024,
  GHS: 0.061,
};

const GBP_RATES: Record<string, number> = {
  GBP: 1,
  EUR: 0.85,
  USD: 0.78,
  CHF: 0.95,
  AED: 0.21,
  CAD: 0.54,
  CZK: 0.035,
  DKK: 0.114,
  INR: 0.0094,
  HKD: 0.10,
  NOK: 0.078,
  SEK: 0.08,
  TWD: 0.025,
  BRL: 0.14,
  MXN: 0.039,
  CLP: 0.00081,
  ZAR: 0.043,
  AUD: 0.51,
  SGD: 0.58,
  NZD: 0.47,
  JPY: 0.0052,
  CNY: 0.11,
  KRW: 0.00057,
  SAR: 0.21,
  NGN: 0.00049,
  IDR: 0.000048,
  THB: 0.022,
  COP: 0.00019,
  ARS: 0.00070,
  KES: 0.0060,
  MYR: 0.18,
  KYD: 0.94,
  BMD: 0.78,
  TRY: 0.020,
  GHS: 0.052,
};

export interface CliFlags {
  dryRun: boolean;
  useTestData: boolean;
  strictLive: boolean;
  limit: number | null;
}

export interface ParsedEnforcementRecord {
  regulator: string;
  regulatorFullName: string;
  countryCode: string;
  countryName: string;
  firmIndividual: string;
  firmCategory: string | null;
  amount: number | null;
  /** Amount used only to preserve a stable legacy content hash when source text
   * contains a monetary reference that is not itself a penalty. */
  identityAmount?: number | null;
  /** Output of the legacy parser for this record's text (see legacyIdentity). When
   * defined it is the hash identity even if null, so a record whose legacy parse
   * found nothing keeps its old hash after the strict parser finds an amount. */
  legacyAmountIdentity?: number | null;
  /** Currency used ONLY for the content hash, when a corrected parser now reads another currency. */
  identityCurrency?: string;
  /** Firm name used ONLY for the content hash. A scraper whose name extractor was
   * corrected passes the output of its vendored `legacy...` extractor here so the
   * corrected row keeps its stored hash (and is updated in place, not duplicated). */
  identityFirm?: string;
  /** Date the row was first stored under, when a scraper has since learned to read the right one. */
  identityDateIssued?: string;
  /** final_notice_url as the legacy code computed it, for the content hash only. */
  identityFinalNoticeUrl?: string | null;
  currency: string;
  dateIssued: string;
  breachType: string;
  breachCategories: string[];
  /** The notice itself was read, so its subject replaces a stored one. */
  subjectFromNotice?: boolean;
  /** The notice could not be opened this time, so a case already stored for it is left as it is. */
  noticeUnread?: boolean;
  summary: string;
  finalNoticeUrl: string | null;
  sourceUrl: string;
  dedupeKey?: string | null;
  /** Set when the amount was refused or is doubtful; routed to the amount review queue. */
  amountReviewReason?: string | null;
  /** Curated source used to substantiate a specific FMANZ event review. */
  amountReviewEvidenceUrl?: string | null;
  rawPayload: unknown;
}

export interface DbReadyRecord {
  contentHash: string;
  regulator: string;
  regulatorFullName: string;
  countryCode: string;
  countryName: string;
  firmIndividual: string;
  firmCategory: string | null;
  amount: number | null;
  currency: string;
  amountEur: number | null;
  amountGbp: number | null;
  dateIssued: string;
  yearIssued: number;
  monthIssued: number;
  breachType: string;
  breachCategories: string[];
  /** The notice itself was read, so its subject replaces a stored one. */
  subjectFromNotice?: boolean;
  /** The notice could not be opened this time, so a case already stored for it is left as it is. */
  noticeUnread?: boolean;
  summary: string;
  finalNoticeUrl: string | null;
  sourceUrl: string;
  amountReviewReason?: string | null;
  amountReviewEvidenceUrl?: string | null;
  rawPayload: string;
}

export function getCliFlags(): CliFlags {
  return {
    dryRun: process.argv.includes('--dry-run'),
    useTestData: process.argv.includes('--test-data'),
    strictLive: process.argv.includes('--strict-live'),
    limit: getNumericArg('limit'),
  };
}

function getNumericArg(name: string): number | null {
  const entry = process.argv.find((arg) => arg.startsWith(`--${name}=`));
  if (!entry) {
    return null;
  }

  const parsed = Number.parseInt(entry.split('=')[1] || '', 10);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Connections per scraper process. The batch runs many scrapers at once against one
 * Postgres (Hetzner, no pooler), and postgres.js defaults to 10 per client, which
 * exhausted max_connections ("remaining connection slots are reserved") on 2026-10-13.
 */
export function scraperDbMaxConnections(env: NodeJS.ProcessEnv = process.env) {
  const value = Number(env.SCRAPER_DB_MAX_CONNECTIONS);
  return Number.isInteger(value) && value > 0 ? value : 2;
}

export function createSqlClient() {
  assertExpectedDbTarget('scraper');
  return postgres(resolveConnectionString()?.trim() || '', {
    ssl: resolveConnectionString()?.includes('sslmode=')
      ? { rejectUnauthorized: false }
      : false,
    max: scraperDbMaxConnections(),
    idle_timeout: 20,
    connect_timeout: 30,
  });
}

export function requireDatabaseUrl() {
  assertExpectedDbTarget('scraper');
  if (!resolveConnectionString()?.trim()) {
    throw new Error('DATABASE_URL is required unless running in --dry-run mode.');
  }
}

export async function fetchText(url: string, config: AxiosRequestConfig = {}) {
  const response = await requestWithRetry<string>({
    method: config.method ?? 'GET',
    url,
    ...config,
    responseType: 'text',
    timeout: config.timeout ?? 60000,
    headers: {
      ...DEFAULT_HEADERS,
      ...(config.headers || {}),
    },
  });

  return response.data;
}

export async function fetchBinary(url: string, config: AxiosRequestConfig = {}) {
  const response = await requestWithRetry<ArrayBuffer>({
    method: config.method ?? 'GET',
    url,
    ...config,
    responseType: 'arraybuffer',
    timeout: config.timeout ?? 60000,
    headers: {
      ...DEFAULT_HEADERS,
      ...(config.headers || {}),
    },
  });

  return Buffer.from(response.data);
}

async function requestWithRetry<T>(config: AxiosRequestConfig, attempts = 4) {
  let lastError: unknown;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await axios.request<T>(config);
    } catch (error) {
      lastError = error;

      if (!shouldRetryRequest(error) || attempt === attempts) {
        throw error;
      }

      await sleep(getRetryDelayMs(error, attempt));
    }
  }

  throw lastError;
}

function shouldRetryRequest(error: unknown) {
  if (!axios.isAxiosError(error)) {
    return false;
  }

  const status = error.response?.status;
  if (status && (status >= 500 || status === 429)) {
    return true;
  }

  return ['ECONNRESET', 'EAI_AGAIN', 'ENOTFOUND', 'ETIMEDOUT', 'ERR_BAD_RESPONSE'].includes(error.code || '');
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getRetryDelayMs(error: unknown, attempt: number) {
  if (axios.isAxiosError(error)) {
    const retryAfterHeader = error.response?.headers?.["retry-after"];
    if (retryAfterHeader) {
      const retryAfterSeconds = Number.parseInt(String(retryAfterHeader), 10);
      if (Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0) {
        return retryAfterSeconds * 1000;
      }
    }

    if (error.response?.status === 429) {
      return 3_000 * attempt;
    }
  }

  return 750 * attempt;
}

/** Text of a PDF without `pdftotext`, which the scraper server does not have. */
export async function readPdfText(pdf: Uint8Array) {
  const { text } = await extractText(await getDocumentProxy(new Uint8Array(pdf), { verbosity: 0 }), { mergePages: true });
  return normalizeWhitespace(text);
}

export async function extractPdfTextFromUrl(url: string) {
  const tempDir = await mkdtemp(join(tmpdir(), 'mema-regulator-pdf-'));
  const pdfPath = join(tempDir, 'document.pdf');

  try {
    const buffer = await fetchBinary(url, { maxRedirects: 5 });
    await writeFile(pdfPath, buffer);
    try {
      const { stdout } = await execFileAsync('pdftotext', ['-layout', pdfPath, '-']);
      return normalizeWhitespace(stdout);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      return await readPdfText(buffer);
    }
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}

export async function extractPdfLayoutTextFromUrl(url: string) {
  const tempDir = await mkdtemp(join(tmpdir(), 'mema-regulator-pdf-'));
  const pdfPath = join(tempDir, 'document.pdf');

  try {
    const buffer = await fetchBinary(url, { maxRedirects: 5 });
    await writeFile(pdfPath, buffer);
    const { stdout } = await execFileAsync('pdftotext', ['-layout', pdfPath, '-']);
    return stdout.replace(/\r\n/g, '\n');
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}

export function normalizeWhitespace(value: string) {
  return value
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/\s+/g, ' ')
    .trim();
}

export function toIsoDateFromParts(year: number, month: number, day: number) {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function parseMonthNameDate(input: string) {
  const cleaned = normalizeWhitespace(input).replace(/,/g, '');
  const dayFirst = cleaned.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/);
  if (dayFirst) {
    const month = monthNameToNumber(dayFirst[2]);
    if (!month) {
      return null;
    }

    return toIsoDateFromParts(
      Number.parseInt(dayFirst[3], 10),
      month,
      Number.parseInt(dayFirst[1], 10),
    );
  }

  const monthFirst = cleaned.match(/^([A-Za-z]+)\s+(\d{1,2})\s+(\d{4})$/);
  if (monthFirst) {
    const month = monthNameToNumber(monthFirst[1]);
    if (!month) {
      return null;
    }

    return toIsoDateFromParts(
      Number.parseInt(monthFirst[3], 10),
      month,
      Number.parseInt(monthFirst[2], 10),
    );
  }

  const direct = new Date(cleaned);
  if (Number.isNaN(direct.getTime())) {
    return null;
  }

  return toIsoDateFromParts(
    direct.getUTCFullYear(),
    direct.getUTCMonth() + 1,
    direct.getUTCDate(),
  );
}

export function parseLocalizedDayMonthYear(
  input: string,
  monthMap: Record<string, number>,
) {
  const cleaned = normalizeWhitespace(input)
    .replace(/,/g, "")
    .replace(/\b1er\b/i, "1");
  const match = cleaned.match(/^(\d{1,2})\s+([A-Za-zÀ-ÿ.'’]+)\s+(\d{4})$/);
  if (!match) {
    return null;
  }

  const normalizedMonth = match[2]
    .toLowerCase()
    .replace(/[.’']/g, "");
  const month = monthMap[normalizedMonth];
  if (!month) {
    return null;
  }

  return toIsoDateFromParts(
    Number.parseInt(match[3], 10),
    month,
    Number.parseInt(match[1], 10),
  );
}

export function parseSlashDate(input: string) {
  const match = normalizeWhitespace(input).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) {
    return null;
  }

  return toIsoDateFromParts(
    Number.parseInt(match[3], 10),
    Number.parseInt(match[2], 10),
    Number.parseInt(match[1], 10),
  );
}

export function parseSebiDate(input: string) {
  const cleaned = normalizeWhitespace(input).replace(',', '');
  const match = cleaned.match(/^([A-Za-z]{3})\s+(\d{1,2})\s+(\d{4})$/);
  if (!match) {
    return null;
  }

  const month = monthNameToNumber(match[1]);
  if (!month) {
    return null;
  }

  return toIsoDateFromParts(
    Number.parseInt(match[3], 10),
    month,
    Number.parseInt(match[2], 10),
  );
}

function monthNameToNumber(value: string) {
  const normalized = value.toLowerCase();
  const mapping: Record<string, number> = {
    jan: 1,
    january: 1,
    feb: 2,
    february: 2,
    mar: 3,
    march: 3,
    apr: 4,
    april: 4,
    may: 5,
    jun: 6,
    june: 6,
    jul: 7,
    july: 7,
    aug: 8,
    august: 8,
    sep: 9,
    sept: 9,
    september: 9,
    oct: 10,
    october: 10,
    nov: 11,
    november: 11,
    dec: 12,
    december: 12,
  };

  return mapping[normalized] ?? null;
}

export function parsePlainAmount(value: string) {
  const cleaned = value
    .replace(/[^\d.,-]/g, '')
    .trim();

  if (!cleaned) {
    return null;
  }

  let normalized = cleaned;

  if (normalized.includes(',') && normalized.includes('.')) {
    if (normalized.lastIndexOf(',') > normalized.lastIndexOf('.')) {
      normalized = normalized.replace(/\./g, '').replace(/,/g, '.');
    } else {
      normalized = normalized.replace(/,/g, '');
    }
  } else if (normalized.includes(',') && /,\d{3}(?:,|$)/.test(normalized)) {
    normalized = normalized.replace(/,/g, '');
  } else if (normalized.includes(',') && !/\.\d+$/.test(normalized)) {
    normalized = normalized.replace(/,/g, '.');
  } else if (normalized.includes('.') && /\.\d{3}(?:\.|$)/.test(normalized)) {
    normalized = normalized.replace(/\./g, '');
  }

  const parsed = Number.parseFloat(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

export function parseScaledAmount(rawAmount: string, scale?: string | null) {
  const compactAmount = rawAmount.replace(/\s+/g, '').trim();
  const normalizedScale = (scale || '').toLowerCase();
  // A three-decimal value followed by an explicit scale is a decimal amount,
  // not a thousands-separated integer: "6.175 million" is 6,175,000.
  const scaledDecimal = normalizedScale && /^[+-]?\d+\.\d{3}$/.test(compactAmount)
    ? Number.parseFloat(compactAmount)
    : null;
  const base = scaledDecimal !== null && Number.isFinite(scaledDecimal)
    ? scaledDecimal
    : parsePlainAmount(rawAmount);
  if (base === null) {
    return null;
  }

  if (normalizedScale.includes('billion') || normalizedScale.includes('bn')) {
    return base * 1_000_000_000;
  }
  if (normalizedScale.includes('million') || normalizedScale.includes('mn') || normalizedScale.includes('m')) {
    return base * 1_000_000;
  }
  if (normalizedScale.includes('crore')) {
    return base * 10_000_000;
  }
  if (normalizedScale.includes('lakh')) {
    return base * 100_000;
  }
  if (normalizedScale.includes('thousand') || normalizedScale.includes('k')) {
    return base * 1_000;
  }

  return base;
}

/**
 * The pre-2026-10 parser, kept VERBATIM and used for content-hash identity only
 * (record.identityAmount). The stored content_hash of every existing row was
 * computed from this function's output, so identity must keep using it even
 * though the displayed amount now comes from the strict parser. Never use it for
 * a displayed amount, and never change it: changing it moves hashes and
 * duplicates rows on the next scrape.
 */
export function legacyParseLargestAmountFromText(
  text: string,
  options: {
    currency: string;
    symbols?: string[];
    keywords?: string[];
  },
) {
  const normalized = normalizeWhitespace(text);
  const symbols = options.symbols ?? [];
  const keywordGroup = (options.keywords ?? ['fine', 'penalty', 'sanction', 'costs', 'disgorge', 'disgorgement'])
    .map((keyword) => keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|');
  const amounts: number[] = [];

  const currencyPattern = [options.currency, ...symbols]
    .map((entry) => entry.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|');

  const contextualPatterns = [
    new RegExp(`(?:${keywordGroup})[^\\dA-Z$£€₹]{0,30}(?:${currencyPattern})?\\s*([\\d\\s,]+(?:\\.\\d+)?)\\s*(crore|lakhs?|million|thousand|bn|mn|m|k)?`, 'gi'),
    new RegExp(`(?:${currencyPattern})\\s*([\\d\\s,]+(?:\\.\\d+)?)\\s*(crore|lakhs?|million|thousand|bn|mn|m|k)?`, 'gi'),
  ];

  for (const pattern of contextualPatterns) {
    for (const match of normalized.matchAll(pattern)) {
      const amount = parseScaledAmount(match[1], match[2]);
      if (amount !== null) {
        amounts.push(amount);
      }
    }
  }

  if (amounts.length === 0) {
    return null;
  }

  return Math.max(...amounts);
}

/**
 * Largest well-formed monetary amount in free text. Dates, case numbers, years,
 * statutory maxima and ambiguous magnitude runs never produce an amount; see
 * amountText.ts. Use parseLargestAmountWithReview when the caller can record
 * that a candidate was refused as ambiguous.
 */
let legacyAmountParsingDepth = 0;

/**
 * Run an amount-parsing expression with the legacy parser, so content-hash
 * identity (record.identityAmount) is computed exactly as before the strict
 * parser: `identityAmount: legacyIdentity(() => parseXAmount(text))`.
 * Synchronous only.
 */
export function legacyIdentity<T>(compute: () => T): T {
  legacyAmountParsingDepth += 1;
  try {
    return compute();
  } finally {
    legacyAmountParsingDepth -= 1;
  }
}

export function parseLargestAmountFromText(
  text: string,
  options: {
    currency: string;
    symbols?: string[];
    keywords?: string[];
    excludeContext?: string[];
  },
) {
  if (legacyAmountParsingDepth > 0) {
    return legacyParseLargestAmountFromText(text, options);
  }
  return extractAmountFromText(text, options).amount;
}

export function parseLargestAmountWithReview(
  text: string,
  options: {
    currency: string;
    symbols?: string[];
    keywords?: string[];
    excludeContext?: string[];
  },
) {
  const result = extractAmountFromText(text, options);
  return {
    amount: result.amount,
    reviewReason: result.ambiguous ? result.ambiguousReasons.join(' ') : null,
  };
}

export function convertToEur(amount: number | null, currency: string) {
  if (amount === null) {
    return null;
  }

  const rate = EUR_RATES[currency.toUpperCase()];
  if (!rate) {
    console.warn(`⚠️ Missing EUR exchange rate for currency "${currency}" — amount_eur will be null`);
    return null;
  }

  return roundToTwo(amount * rate);
}

export function convertToGbp(amount: number | null, currency: string) {
  if (amount === null) {
    return null;
  }

  const rate = GBP_RATES[currency.toUpperCase()];
  if (!rate) {
    console.warn(`⚠️ Missing GBP exchange rate for currency "${currency}" — amount_gbp will be null`);
    return null;
  }

  return roundToTwo(amount * rate);
}

function roundToTwo(value: number) {
  return Math.round(value * 100) / 100;
}

export function buildEuFineContentHash(record: ParsedEnforcementRecord): string {
  return crypto
    .createHash('sha256')
    .update(JSON.stringify({
      regulator: record.regulator,
      firmIndividual: record.identityFirm ?? record.firmIndividual,
      amount: record.identityAmount ?? (record.legacyAmountIdentity !== undefined ? record.legacyAmountIdentity : record.amount),
      currency: record.identityCurrency ?? record.currency,
      dateIssued: record.identityDateIssued ?? record.dateIssued,
      finalNoticeUrl: record.identityFinalNoticeUrl !== undefined ? record.identityFinalNoticeUrl : record.finalNoticeUrl,
      sourceUrl: record.sourceUrl,
      dedupeKey: record.dedupeKey ?? null,
    }))
    .digest('hex');
}

export function buildEuFineRecord(record: ParsedEnforcementRecord): DbReadyRecord {
  const issuedAt = new Date(record.dateIssued);

  if (Number.isNaN(issuedAt.getTime())) {
    throw new Error(`Invalid date_issued for ${record.regulator}: ${record.dateIssued}`);
  }

  const contentHash = buildEuFineContentHash(record);

  // Display name: HTML entities decoded for every scraper ("A &amp; B" -> "A & B").
  // The hash keeps hashing the name exactly as the scraper produced it (or as
  // identityFirm says), so decoding never moves a stored row.
  const firmIndividual = decodeHtmlEntities(record.firmIndividual).replace(/\s+/g, ' ').trim();

  return {
    contentHash,
    regulator: record.regulator,
    regulatorFullName: record.regulatorFullName,
    countryCode: record.countryCode,
    countryName: record.countryName,
    firmIndividual,
    firmCategory: record.firmCategory,
    amount: record.amount,
    currency: record.currency,
    amountEur: convertToEur(record.amount, record.currency),
    amountGbp: convertToGbp(record.amount, record.currency),
    dateIssued: record.dateIssued,
    yearIssued: issuedAt.getUTCFullYear(),
    monthIssued: issuedAt.getUTCMonth() + 1,
    breachType: record.breachType,
    breachCategories: record.breachCategories.length > 0 ? record.breachCategories : ['OTHER'],
    subjectFromNotice: record.subjectFromNotice,
    noticeUnread: record.noticeUnread,
    summary: record.summary,
    // After the hash, so a moved notice keeps its stored row.
    finalNoticeUrl: currentNoticeAddress(record.finalNoticeUrl),
    sourceUrl: currentNoticeAddress(record.sourceUrl),
    amountReviewReason: record.amountReviewReason ?? null,
    amountReviewEvidenceUrl: record.amountReviewEvidenceUrl ?? null,
    rawPayload: JSON.stringify(record.rawPayload ?? null),
  };
}


/**
 * A stored row keeps its amount (and currency/EUR/GBP conversions) on re-ingest when it has a
 * verified amount correction or any amount review (open or closed). Other fields still update.
 * The skipped amount is logged so a changed source value is visible.
 */
export async function isAmountProtected(sql: Sql, record: DbReadyRecord): Promise<boolean> {
  const rows = await sql`
    SELECT e.id::text AS id, e.amount::float AS amount,
           EXISTS (SELECT 1 FROM regulatory_case_amount_reviews r WHERE r.source_row_id = e.id::text) AS reviewed
      FROM eu_fines e WHERE e.content_hash = ${record.contentHash}`;
  const row = rows[0] as { id: string; amount: number | null; reviewed: boolean } | undefined;
  if (!row) return false;
  const corrected = loadVerifiedCorrectionIds('eu_fines').has(row.id);
  if (!corrected && !row.reviewed) return false;
  if ((row.amount ?? null) !== (record.amount ?? null)) {
    console.log(`🔒 Kept stored amount for ${record.regulator} ${row.id} (${corrected ? 'verified correction' : 'amount review'}); skipped incoming ${record.amount ?? 'null'} vs stored ${row.amount ?? 'null'}`);
  }
  return true;
}

async function isStoredAlready(sql: Sql, record: DbReadyRecord) {
  const rows = await sql`SELECT 1 FROM eu_fines e WHERE e.regulator = ${record.regulator}
    AND (e.content_hash = ${record.contentHash} OR e.final_notice_url = ${record.finalNoticeUrl}) LIMIT 1`;
  return rows.length > 0;
}

export interface UpsertEuFinesOptions {
  /**
   * On unless set to false: a run that finds no fine keeps the stored one, with the text it was read from. An unread
   * page or notice is not a case without a fine. A fine that is wrong is taken off through the corrections file.
   */
  preserveExistingEnrichmentWhenIncomingAmountNull?: boolean;
}

export async function upsertEuFines(
  sql: Sql,
  records: DbReadyRecord[],
  options: UpsertEuFinesOptions = {},
) {
  // Keep the queue bounded for large browser-export feeds (notably FDIC) while
  // allowing independent rows to use the database connection efficiently.
  await protectVerifiedAmounts(
    sql, 'eu_fines', records, (r) => r.contentHash,
    (r, s) => { r.amount = s.amount; r.amountEur = s.amountEur; r.amountGbp = s.amountGbp; },
    undefined, (r) => ({ url: r.finalNoticeUrl || r.sourceUrl || null, firm: r.firmIndividual }),
  );
  await fillSubjects(sql, 'eu_fines', records, (r) => r.contentHash,
    (r) => ({ regulator: r.regulator, firm: r.firmIndividual, breachType: r.breachType, summary: r.summary, raw: r.rawPayload }));
  const namedByHand = loadVerifiedNameIds('eu_fines');
  const keepFine = options.preserveExistingEnrichmentWhenIncomingAmountNull !== false;
  const outcomes = await mapWithConcurrency(records, 8, async (record) => {
    try {
      if (record.noticeUnread && await isStoredAlready(sql, record)) return "updated";
      const protectedRow = await isAmountProtected(sql, record);
      const result = await sql`
        INSERT INTO eu_fines (
          content_hash, regulator, regulator_full_name,
          country_code, country_name, firm_individual, firm_category,
          amount, currency, amount_eur, amount_gbp,
          date_issued, year_issued, month_issued,
          breach_type, breach_categories, summary,
          final_notice_url, source_url, raw_payload,
          scraped_at
        ) VALUES (
          ${record.contentHash},
          ${record.regulator},
          ${record.regulatorFullName},
          ${record.countryCode},
          ${record.countryName},
          ${record.firmIndividual},
          ${record.firmCategory},
          ${record.amount},
          ${record.currency},
          ${record.amountEur},
          ${record.amountGbp},
          ${record.dateIssued},
          ${record.yearIssued},
          ${record.monthIssued},
          ${record.breachType},
          ${sql.json(record.breachCategories)},
          ${record.summary},
          ${record.finalNoticeUrl},
          ${record.sourceUrl},
          ${sql.json(JSON.parse(record.rawPayload))},
          NOW()
        )
        ON CONFLICT (content_hash) DO UPDATE SET
          firm_individual = CASE WHEN eu_fines.id::text = ANY(${namedByHand}::text[]) THEN eu_fines.firm_individual ELSE EXCLUDED.firm_individual END,
          firm_category = CASE WHEN EXCLUDED.firm_category = 'Unnamed party' OR eu_fines.firm_category = 'Unnamed party'
                               THEN EXCLUDED.firm_category ELSE eu_fines.firm_category END,
          amount = CASE
            WHEN ${protectedRow} THEN eu_fines.amount
            WHEN ${keepFine}
              AND EXCLUDED.amount IS NULL
              AND eu_fines.amount IS NOT NULL
            THEN eu_fines.amount
            ELSE EXCLUDED.amount
          END,
          currency = CASE WHEN ${protectedRow} THEN eu_fines.currency ELSE EXCLUDED.currency END,
          amount_eur = CASE
            WHEN ${protectedRow} THEN eu_fines.amount_eur
            WHEN ${keepFine}
              AND EXCLUDED.amount IS NULL
              AND eu_fines.amount IS NOT NULL
            THEN eu_fines.amount_eur
            ELSE EXCLUDED.amount_eur
          END,
          amount_gbp = CASE
            WHEN ${protectedRow} THEN eu_fines.amount_gbp
            WHEN ${keepFine}
              AND EXCLUDED.amount IS NULL
              AND eu_fines.amount IS NOT NULL
            THEN eu_fines.amount_gbp
            ELSE EXCLUDED.amount_gbp
          END,
          summary = CASE
            WHEN ${keepFine}
              AND EXCLUDED.amount IS NULL
              AND eu_fines.amount IS NOT NULL
            THEN eu_fines.summary
            -- What a person read the case to have come to stays for as long as the regulator's own text is the same.
            WHEN eu_fines.summary ~ ' (Outcome (in|not)|Complaint only:|The sum in this case is counted once|Fine not stated separately:)'
              AND starts_with(eu_fines.summary, EXCLUDED.summary)
            THEN eu_fines.summary
            ELSE EXCLUDED.summary
          END,
          breach_type = EXCLUDED.breach_type,
          breach_categories = EXCLUDED.breach_categories,
          final_notice_url = EXCLUDED.final_notice_url,
          source_url = EXCLUDED.source_url,
          raw_payload = CASE
            WHEN ${keepFine}
              AND EXCLUDED.amount IS NULL
              AND eu_fines.amount IS NOT NULL
            THEN eu_fines.raw_payload
            ELSE EXCLUDED.raw_payload
          END,
          updated_at = NOW()
        RETURNING (xmax = 0) AS inserted
      `;

      return result[0]?.inserted ? "inserted" : "updated";
    } catch (error) {
      console.error(`Failed to upsert ${record.regulator} :: ${record.firmIndividual}`, error);
      return "error";
    }
  });

  return {
    inserted: outcomes.filter((outcome) => outcome === "inserted").length,
    updated: outcomes.filter((outcome) => outcome === "updated").length,
    errors: outcomes.filter((outcome) => outcome === "error").length,
  };
}

export function printDryRunSummary(records: DbReadyRecord[]) {
  console.log(`\n🔍 Dry run summary (${records.length} records)\n`);

  records.slice(0, 10).forEach((record, index) => {
    const amount =
      record.amount === null
        ? 'amount n/a'
        : `${record.currency} ${record.amount.toLocaleString('en-GB')}`;

    console.log(`${String(index + 1).padStart(2, ' ')}. ${record.firmIndividual} | ${amount} | ${record.dateIssued}`);
  });

  if (records.length > 10) {
    console.log(`... ${records.length - 10} more`);
  }
}

export function limitRecords<T>(records: T[], limit: number | null) {
  return limit && limit > 0 ? records.slice(0, limit) : records;
}

export function makeAbsoluteUrl(baseUrl: string, maybeRelative: string) {
  if (/^https?:\/\//i.test(maybeRelative)) {
    return maybeRelative;
  }

  return new URL(maybeRelative, baseUrl).toString();
}

export async function mapWithConcurrency<T, U>(
  items: T[],
  concurrency: number,
  mapper: (item: T, index: number) => Promise<U>,
) {
  const results = new Array<U>(items.length);
  let currentIndex = 0;

  await Promise.all(
    Array.from({ length: Math.min(Math.max(concurrency, 1), items.length || 1) })
      .map(async () => {
        while (true) {
          const index = currentIndex;
          currentIndex += 1;

          if (index >= items.length) {
            return;
          }

          results[index] = await mapper(items[index], index);
        }
      }),
  );

  return results;
}

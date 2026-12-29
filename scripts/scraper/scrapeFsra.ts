import 'dotenv/config';
import * as cheerio from 'cheerio';
import { fileURLToPath } from 'node:url';
import {
  buildEuFineRecord,
  extractPdfTextFromUrl,
  fetchText,
  normalizeWhitespace,
  legacyParseLargestAmountFromText,
  parseMonthNameDate,
  parseScaledAmount,
} from './lib/euFineHelpers.js';
import { runScraper } from './lib/runScraper.js';

const FSRA_URL =
  'https://www.adgm.com/operating-in-adgm/additional-obligations-of-financial-services-entities/enforcement/regulatory-actions';

interface FsraRow {
  dateIssued: string;
  title: string;
  firmIndividual: string;
  category: string;
  noticeUrl: string | null;
}

export function parseFsraHtml(html: string): FsraRow[] {
  const $ = cheerio.load(html);
  const rows: FsraRow[] = [];

  $('adgm-table-row.removable_element').each((_, element) => {
    const cells = $(element).find('adgm-table-cell');
    if (cells.length < 4) {
      return;
    }

    const dateIssued = parseMonthNameDate($(cells[0]).text());
    const title = normalizeWhitespace($(cells[1]).text());
    const noticeUrl = normalizeWhitespace($(cells[1]).attr('href') || '') || null;
    const firmIndividual = normalizeWhitespace($(cells[2]).text());
    const category = normalizeWhitespace($(cells[3]).text());

    if (!dateIssued || !title || !firmIndividual) {
      return;
    }

    rows.push({
      dateIssued,
      title,
      firmIndividual,
      category,
      noticeUrl,
    });
  });

  return rows;
}

/**
 * The penalty the notice decides on. Notices also state client losses, figures
 * before the settlement discount and earlier decisions, so the largest number
 * in the text is usually not the penalty.
 */
export function parseFsraPenalty(text: string): { amount: number | null; currency: 'USD' | 'AED' } {
  const match = normalizeWhitespace(text).match(
    /(?:decided to|determined that it is proportionate and appropriate to)\b.{0,300}?penalty of (USD|US\$|\$|AED)\s?(\d[\d,]*(?:\.\d+)?)(?:\s*(million)\b)?/i,
  );
  if (!match) return { amount: null, currency: 'USD' };
  return { amount: parseScaledAmount(match[2], match[3]), currency: match[1].toUpperCase() === 'AED' ? 'AED' : 'USD' };
}

async function enrichFsraAmount(row: FsraRow): Promise<{ amount: number | null; currency: 'USD' | 'AED'; legacy: number | null }> {
  if (!row.noticeUrl || !/penalty/i.test(row.title)) {
    return { amount: null, currency: 'USD', legacy: null };
  }

  try {
    const pdfText = await extractPdfTextFromUrl(row.noticeUrl);
    const options = {
      currency: 'USD',
      symbols: ['US$', '$'],
      keywords: ['financial penalty', 'penalty', 'fine'],
    };
    return {
      ...parseFsraPenalty(pdfText),
      legacy: legacyParseLargestAmountFromText(pdfText, options),
    };
  } catch (error) {
    console.warn(`FSRA: notice not read: ${row.noticeUrl} (${error instanceof Error ? error.message : error})`);
    return { amount: null, currency: 'USD', legacy: null };
  }
}

export async function buildFsraRecords(rows: FsraRow[]) {
  const records = [];

  for (const row of rows) {
    const { amount, currency, legacy } = await enrichFsraAmount(row);

    records.push(
      buildEuFineRecord({
        regulator: 'FSRA',
        regulatorFullName: 'Financial Services Regulatory Authority',
        countryCode: 'AE',
        countryName: 'United Arab Emirates',
        firmIndividual: row.firmIndividual,
        firmCategory: row.category || 'Firm or Individual',
        amount,
        legacyAmountIdentity: legacy,
        currency,
        identityCurrency: 'USD',
        dateIssued: row.dateIssued,
        breachType: row.title,
        breachCategories: categorizeFsraTitle(row.title),
        summary: `${row.firmIndividual}: ${row.title}`,
        finalNoticeUrl: row.noticeUrl,
        sourceUrl: FSRA_URL,
        rawPayload: row,
      }),
    );
  }

  return records;
}

function categorizeFsraTitle(title: string) {
  const normalized = title.toLowerCase();
  const categories: string[] = [];

  if (normalized.includes('anti-money laundering')) {
    categories.push('AML');
  }
  if (normalized.includes('unauthorised') || normalized.includes('unauthorized')) {
    categories.push('UNAUTHORISED_ACTIVITY');
  }
  if (normalized.includes('virtual asset')) {
    categories.push('CRYPTO');
  }
  if (normalized.includes('misleading')) {
    categories.push('MISLEADING_CONDUCT');
  }
  if (normalized.includes('fatca') || normalized.includes('crs')) {
    categories.push('REPORTING');
  }

  return categories.length > 0 ? categories : ['ENFORCEMENT'];
}

export async function loadFsraLiveRecords() {
  const html = await fetchText(FSRA_URL);
  return buildFsraRecords(parseFsraHtml(html));
}

export async function main() {
  await runScraper({
    name: '🇦🇪 ADGM FSRA Regulatory Actions Scraper',
    liveLoader: loadFsraLiveRecords,
    testLoader: loadFsraLiveRecords,
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((error) => {
    console.error('❌ FSRA scraper failed:', error);
    process.exit(1);
  });
}

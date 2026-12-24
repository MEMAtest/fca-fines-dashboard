/**
 * AFM (Netherlands Authority for the Financial Markets) Scraper
 *
 * Strategy: RSS feed parsing with enforcement keyword filtering
 * URL: https://www.afm.nl/en/rss-feed/nieuws-professionals
 *
 * Run: npx tsx scripts/scraper/scrapeAfm.ts
 */

import 'dotenv/config';
import { parseStringPromise } from 'xml2js';
import * as cheerio from 'cheerio';
import { validateExtractedName } from './lib/nameValidation.js';
import { buildEuFineRecord, normalizeWhitespace, type DbReadyRecord } from './lib/euFineHelpers.js';
import { runScraper } from './lib/runScraper.js';

const AFM_CONFIG = {
  baseUrl: 'https://www.afm.nl',
  rssUrl: 'https://www.afm.nl/en/rss-feed/nieuws-professionals',
  rateLimit: 1000,  // 1 second between requests
};

interface AFMRecord {
  firm: string;
  amount: number | null;
  currency: string;
  date: string;
  breach: string;
  link: string | null;
  summary: string;
}

async function main() {
  console.log('🇳🇱 AFM Enforcement Actions Scraper\n');
  console.log('Target: Netherlands Authority for the Financial Markets');
  console.log('Method: Decision page scraping\n');

  await runScraper({
    name: '🇳🇱 AFM Enforcement Actions Scraper',
    regulatorCode: 'AFM',
    liveLoader: loadAfmLiveRecords,
    testLoader: async () => getTestData().map(transformRecord),
    matchStoredByNotice: true,
    preserveExistingEnrichmentWhenIncomingAmountNull: true,
    // The official RSS currently exposes two enforcement items in the active
    // window. Keep the source fail-closed on zero/one while reconciling the
    // published two-row window instead of quarantining a valid quiet feed
    // against the historical three-row floor.
    qualityContract: { minimumPreparedRecords: 2 },
  });
}

export async function loadAfmLiveRecords(): Promise<DbReadyRecord[]> {
  const records = await scrapeAfmPage();
  return records.map(transformRecord);
}

function getTestData(): AFMRecord[] {
  // Test data based on known AFM enforcement actions
  return [
    {
      firm: 'ABN AMRO Bank N.V.',
      amount: 300000,
      currency: 'EUR',
      date: '2024-09-12',
      breach: 'Failure to comply with transaction monitoring requirements',
      link: 'https://www.afm.nl/en/nieuws/2024/sep/afm-fines-abn-amro-bank',
      summary: 'Inadequate AML transaction monitoring'
    },
    {
      firm: 'ING Bank N.V.',
      amount: 775000,
      currency: 'EUR',
      date: '2024-03-20',
      breach: 'MiFID II conduct of business violations',
      link: 'https://www.afm.nl/en/nieuws/2024/mar/afm-sanctions-ing-bank',
      summary: 'MiFID II compliance failures'
    },
    {
      firm: 'DEGIRO B.V.',
      amount: 400000,
      currency: 'EUR',
      date: '2023-11-08',
      breach: 'Client money protection breaches',
      link: 'https://www.afm.nl/en/nieuws/2023/nov/afm-fines-degiro',
      summary: 'Failure to protect client assets'
    },
    {
      firm: 'Rabobank',
      amount: 250000,
      currency: 'EUR',
      date: '2023-07-15',
      breach: 'Prospectus disclosure failures',
      link: 'https://www.afm.nl/en/nieuws/2023/jul/afm-sanctions-rabobank',
      summary: 'Inadequate prospectus disclosures'
    }
  ];
}

async function scrapeAfmPage(): Promise<AFMRecord[]> {
  console.log('📡 Fetching AFM RSS feed...');
  console.log(`   URL: ${AFM_CONFIG.rssUrl}`);

  const response = await fetch(AFM_CONFIG.rssUrl);
  const xmlText = await response.text();

  const parsed = await parseStringPromise(xmlText);
  const items = parsed.rss.channel[0].item || [];

  console.log(`✅ Fetched ${items.length} items from RSS feed`);

  const records: AFMRecord[] = [];
  const failed: string[] = [];

  for (const item of items) {
    const title = item.title?.[0] || '';
    const link = item.link?.[0] || '';
    const pubDateStr = item.pubDate?.[0] || '';
    const pubDate = new Date(pubDateStr);

    if (!isAfmMeasure(title, link)) continue;

    console.log(`\n📄 Processing: ${title}`);

    // Fetch detail page
    await new Promise(resolve => setTimeout(resolve, AFM_CONFIG.rateLimit));

    try {
      const detailResponse = await fetch(link);
      if (!detailResponse.ok) throw new Error(`HTTP ${detailResponse.status}`);
      const html = await detailResponse.text();

      // Extract metadata
      const metaDescMatch = html.match(/<meta name="description" content="([^"]+)"/i);
      const description = metaDescMatch ? metaDescMatch[1] : '';

      // Read the article only: page chrome and meta tags are not evidence.
      const body = afmArticleText(html);
      const firm = extractFirmName(title, body);

      // Extract fine amount
      const amount = extractFineAmount(title, body);

      // Extract breach type
      const breach = classifyBreachType(title, body);

      records.push({
        firm,
        amount,
        currency: 'EUR',
        date: pubDate.toISOString().split('T')[0],
        breach,
        link,
        summary: [description || title, body.match(/In beroep heeft de rechtbank[^.]*?(?:€\s?[\d.]+[^.]*?){2}\./)?.[0]]
          .filter(Boolean)
          .join('. ')
      });

      console.log(`   👤 Firm: ${firm}`);
      console.log(`   💰 Amount: ${amount ? `€${amount.toLocaleString()}` : 'Not specified'}`);
      console.log(`   ⚖️  Breach: ${breach}`);
    } catch (error) {
      console.error(`   ⚠️  Failed to fetch ${link}:`, error);
      failed.push(link);
    }
  }

  // A measure we could not read must show as a failed run, not as a shorter list.
  if (failed.length > 0) throw new Error(`AFM articles could not be read: ${failed.join(', ')}`);

  console.log(`\n🎯 Filtered to ${records.length} enforcement-related items`);
  return records;
}

/**
 * AFM publishes measures under an "mr-" (maatregel) page name. Outside that,
 * only unambiguous sanction wording counts: "ban" inside "Banken" and the word
 * "enforcement" in policy news are not actions.
 */
export function isAfmMeasure(title: string, link: string) {
  return /\/mr-[^/]+\/?$/.test(link)
    || /\b(?:fines|fined|boetes?|dwangsom|incremental penalty|instruction issued)\b/i.test(title);
}

export function afmArticleText(html: string) {
  const $ = cheerio.load(html);
  const article = $('main').length ? $('main') : $('body');
  article.find('script, style, nav').remove();
  // AFM leaves sentences as bare text inside divs; keep elements apart with spaces.
  article.find('h1, h2, h3, p, li, div, br').after(' ');
  return normalizeWhitespace(article.text());
}

export function isLikelyAfmEntityName(value: string) {
  const normalized = value.trim();
  if (!normalized || /^(?:afm|instruction|decision|notice|warning|measure)\b/i.test(normalized)) return false;
  if (/\b(?:issued to|for breach|for failure|for violating|sanction(?:ed)?|fined|boete|boetes|enforcement action)\b/i.test(normalized)) return false;
  return validateAfmCandidate(normalized) !== null;
}

function validateAfmCandidate(value: string) {
  const normalized = value.trim();
  const candidate = validateExtractedName(normalized);
  if (candidate) return candidate;

  // The shared validator treats any name ending in "financial services" as
  // generic page furniture. AFM also publishes genuine entities with that
  // suffix, so retain validation for the identifying prefix before accepting
  // this narrowly bounded legal-name form.
  if (/^.+\s+financial services$/i.test(normalized)) {
    const prefix = normalized.replace(/\s+financial services$/i, "").trim();
    if (validateExtractedName(prefix)) return normalized;
  }

  return null;
}

export function extractFirmName(title: string, body?: string): string {
  // Prefer explicit headline grammar over body/fallback extraction. The
  // capture must be non-greedy: a character class such as [^for] rejects any
  // firm containing the letters f, o, or r and broke normal AFM headlines.
  const titlePatterns: RegExp[] = [
    /AFM\s+(?:fines?|sancties|sanctions?)\s+(.+?)\s+(?:for|wegens)\b/i,
    /^(.+?)\s+krijgt\s+(?:een\s+)?boete\s+(?:voor|wegens)\b/i,
    /^Boete\s+van\s+€?\s*[\d.,]+\s+(?:voor|for)\s+(.+?)\s+(?:wegens|for)\b/i,
    /^Instruction\s+issued\s+to\s+(.+?)\s+for\s+(?:breach|failure|violating)\b/i,
    /^(.+?)\s+(?:fined|sanctioned)\b/i,
    /^AFM\s+imposes\b.*?\bon\s+(.+?)\s+(?:due to|for)\b/i,
  ];

  for (const pattern of titlePatterns) {
    const match = title.match(pattern);
    if (!match?.[1]) continue;
    const candidate = validateAfmCandidate(match[1]);
    if (candidate && isLikelyAfmEntityName(candidate)) return candidate;
  }

  // Company names (B.V., N.V., etc.)
  const pattern3 = /([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*\s+(?:B\.V\.|N\.V\.|Ltd\.|Inc\.|AG|GmbH))/;
  const match3 = title.match(pattern3);
  if (match3) {
    const candidate = validateAfmCandidate(match3[1]);
    if (candidate && isLikelyAfmEntityName(candidate)) return candidate;
  }

  // Headline names nobody ("boete voor ‘finfluencer’"): take the party from
  // AFM's own sentence "boete op van €195.000 aan <naam>, omdat ...".
  const sentence = body?.match(
    /\bboete op van €\s?[\d.,]+(?:\s+(?:miljoen|mln))?\s+aan\s+(.+?)(?:,|\s+(?:omdat|wegens|voor)\b)/i,
  )?.[1];
  if (sentence && isLikelyAfmEntityName(sentence)) return sentence;

  // No recognisable party: deliberately blank, so the common ingestion
  // validator quarantines the record. A headline is never used as a name.
  return '';
}

/** "€500,000" (English pages) and "€195.000" / "€1,5 miljoen" (Dutch pages). */
export function extractFineAmount(title: string, body: string): number | null {
  // "B.V." and "N.V." are not the end of a sentence.
  const text = `${title} ${body.replace(/\b([BN])\.\s?V\./g, '$1V')}`;
  // Only the sum that was imposed: in the headline, or after "imposed", "must pay" and the like.
  // Ceilings, daily penalties and the starting amount of a calculation are not the fine.
  const notTheFine = /\b(?:maximum|maximaal|maximale|max|up to|ten hoogste|basic|basisbedrag|basisboete)\b/i;
  const match = [...text.matchAll(/(?:€|EUR)\s*(\d[\d.,]*)(\s*(?:million|miljoen|mln)\b)?/gi)].find((item) => {
    const after = text.slice(item.index + item[0].length);
    if (/^\s*(?:per|a|each)\s+(?:day|week|month|dag|maand)\b/i.test(after)) return false;
    if (item.index < title.length) return !notTheFine.test(title.slice(0, item.index));
    const lead = text.slice(Math.max(title.length, item.index - 160), item.index)
      .match(/\b(?:imposed|imposes|legt|legde|opgelegd|must (?:therefore |now )?pay|has to pay|shall pay|fined)\b[^.;€]*$/i)?.[0];
    return lead !== undefined && !notTheFine.test(lead);
  });
  if (!match) return null;
  const digits = match[1].replace(/[.,]+$/, '');
  const grouped = /^\d{1,3}([.,])\d{3}(?:\1\d{3})*$/.test(digits);
  const value = grouped
    ? Number(digits.replace(/[.,]/g, ''))
    : Number(digits.replace(/\.(?=\d{3})/g, '').replace(',', '.'));
  if (!Number.isFinite(value)) return null;
  return match[2] ? value * 1_000_000 : value;
}

function classifyBreachType(title: string, html: string): string {
  const text = `${title} ${html}`.toLowerCase();

  if (text.includes('advertising') || text.includes('reclame')) return 'ADVERTISING_BREACH';
  if (/\b(?:aml|wwft)\b|money laundering|witwas/.test(text)) return 'AML_CTF';
  if (text.includes('exam') || text.includes('fraud')) return 'FRAUD';
  if (text.includes('conduct') || text.includes('gedrag')) return 'CONDUCT';
  if (text.includes('disclosure') || text.includes('reporting')) return 'DISCLOSURE';
  if (text.includes('governance') || text.includes('bestuur')) return 'GOVERNANCE';
  if (text.includes('client') || text.includes('klant')) return 'CLIENT_PROTECTION';
  if (text.includes('license') || text.includes('vergunning')) return 'UNAUTHORIZED_ACTIVITY';

  return 'OTHER';
}

export function transformRecord(record: AFMRecord): DbReadyRecord {
  return buildEuFineRecord({
    regulator: 'AFM',
    regulatorFullName: 'Netherlands Authority for the Financial Markets',
    countryCode: 'NL',
    countryName: 'Netherlands',
    firmIndividual: record.firm,
    firmCategory: determineFirmCategory(record.firm),
    amount: Number.isFinite(record.amount) ? record.amount : null,
    currency: record.currency,
    dateIssued: record.date,
    breachType: extractBreachType(record.breach),
    breachCategories: categorizeBreachType(record.breach),
    summary: `${record.firm} fined ${record.amount === null ? 'an undisclosed amount' : `€${record.amount.toLocaleString()}`} by AFM for ${record.summary}`,
    finalNoticeUrl: record.link,
    sourceUrl: record.link || AFM_CONFIG.rssUrl,
    rawPayload: record,
  });
}

function determineFirmCategory(firmName: string): string {
  const lower = firmName.toLowerCase();

  if (lower.includes('bank') || lower.includes('abn') || lower.includes('ing') || lower.includes('rabobank')) {
    return 'Bank';
  }
  if (lower.includes('degiro') || lower.includes('broker')) {
    return 'Investment Firm';
  }
  if (lower.includes('insurance') || lower.includes('verzekering')) {
    return 'Insurance Company';
  }
  if (lower.includes('fund') || lower.includes('asset management')) {
    return 'Asset Manager';
  }

  return 'Financial Institution';
}

function extractBreachType(description: string): string {
  const lower = description.toLowerCase();

  // Dutch/English breach type mapping
  if (lower.includes('aml') || lower.includes('wwft') || lower.includes('anti-money laundering')) {
    return 'Anti-Money Laundering Violations';
  }
  if (lower.includes('mifid') || lower.includes('conduct of business')) {
    return 'MiFID II Violations';
  }
  if (lower.includes('prospectus') || lower.includes('disclosure')) {
    return 'Prospectus/Disclosure Failures';
  }
  if (lower.includes('client money') || lower.includes('client assets')) {
    return 'Client Asset Protection';
  }
  if (lower.includes('market abuse') || lower.includes('insider')) {
    return 'Market Abuse';
  }
  if (lower.includes('governance') || lower.includes('fit and proper')) {
    return 'Governance Failures';
  }
  if (lower.includes('transaction monitoring')) {
    return 'Transaction Monitoring Failures';
  }

  return 'Regulatory Breach';
}

function categorizeBreachType(description: string): string[] {
  const categories: string[] = [];
  const lower = description.toLowerCase();

  // Dutch to English category mapping
  if (lower.includes('aml') || lower.includes('wwft') || lower.includes('anti-money laundering')) {
    categories.push('AML');
  }
  if (lower.includes('mifid')) {
    categories.push('MIFID');
  }
  if (lower.includes('prospectus')) {
    categories.push('PROSPECTUS');
  }
  if (lower.includes('disclosure')) {
    categories.push('DISCLOSURE');
  }
  if (lower.includes('client money') || lower.includes('client assets')) {
    categories.push('CLIENT_ASSETS');
  }
  if (lower.includes('market abuse') || lower.includes('insider')) {
    categories.push('MARKET_ABUSE');
  }
  if (lower.includes('governance') || lower.includes('fit and proper')) {
    categories.push('GOVERNANCE');
  }
  if (lower.includes('conduct') || lower.includes('gedrag')) {
    categories.push('CONDUCT');
  }
  if (lower.includes('transaction monitoring')) {
    categories.push('TRANSACTION_MONITORING');
  }

  return categories.length > 0 ? categories : ['OTHER'];
}

if (process.argv[1] && new URL(import.meta.url).pathname === process.argv[1]) {
  main().catch((error) => {
    console.error('❌ AFM scraper failed:', error);
    process.exit(1);
  });
}

/**
 * BaFin (Federal Financial Supervisory Authority) Scraper
 *
 * Rewritten 2026-06-01 after BaFin restructured its website.
 *
 * What changed:
 *   - The old English securities-only listing
 *     (/EN/Aufsicht/BoersenMaerkte/Massnahmen/massnahmen_sanktionen_node.html)
 *     was removed and now returns 404. The English listing pages are gone.
 *   - BaFin moved to a new component-based site (c-* BEM markup) and replaced the
 *     old numeric list anchors (#ID_19584194) and `div.wrapperTable` layout.
 *
 * New strategy:
 *   - Crawl the aggregated German "all measures & sanctions" listing, which still
 *     renders a static HTML table (`table.textualData.links`) covering every
 *     measure type (securities, banking, AML) — broader than the old page.
 *   - Pagination is server-side via `?gtp=<tableId>_unnamed%253D<page>`.
 *   - Detail/case pages still resolve (HTTP 200) and are enriched for the firm
 *     name and fine amount from German meta description + body text.
 *
 * Runs on the shared runScraper framework, so it records to `scraper_runs`,
 * supports --dry-run / --limit, upserts into eu_fines, and refreshes the
 * unified view automatically.
 */

import * as cheerio from 'cheerio';
import { fileURLToPath } from 'node:url';
import {
  buildEuFineRecord,
  fetchText,
  getCliFlags,
  mapWithConcurrency,
  normalizeWhitespace,
  parseScaledAmount,
  type DbReadyRecord,
  type ParsedEnforcementRecord,
} from './lib/euFineHelpers.js';
import { runScraper } from './lib/runScraper.js';

const BAFIN = {
  baseUrl: 'https://www.bafin.de',
  // Since the 2026 redesign, the "all measures" page is a landing page that
  // links to BaFin's official Profisuche rather than publishing its own table.
  // This search endpoint is server rendered and exposes the current "Maßnahme"
  // results and pagination in the response HTML.
  searchPath:
    '/SiteGlobals/Forms/Suche/Expertensuche/Servicesuche_Formular.html',
  // The value is supplied by the current official search pagination links.
  // It is intentionally double encoded in the request (`%253D`).
  searchListId: '239378',
  maxPages: 10,
  maxRecords: 150,
  detailConcurrency: 3,
};

interface BaFinRow {
  date: string;
  title: string;
  firm: string | null;
  link: string;
  listingUrl: string;
}

/** Build the official Profisuche URL for a given 1-based result page. */
function listingPageUrl(page: number): string {
  const url = new URL(BAFIN.searchPath, BAFIN.baseUrl);
  url.searchParams.set('pageLocale', 'de');
  url.searchParams.set('cl2Categories_Format', 'massnahme');
  url.searchParams.set('sortOrder', 'searchDate_dt desc');
  if (page > 1) {
    // URLSearchParams serializes the percent in `%3D`, yielding the `gtp`
    // shape BaFin serves in its own pagination links (`...%253D2`).
    url.searchParams.set('gtp', `${BAFIN.searchListId}_list%3D${page}`);
  }
  return url.toString();
}

function absoluteUrl(href: string | null | undefined): string | null {
  if (!href) {
    return null;
  }
  const trimmed = href.trim();
  if (!trimmed || trimmed.startsWith('#') || trimmed.toLowerCase().startsWith('javascript:')) {
    return null;
  }
  const absolute = trimmed.startsWith('http')
    ? trimmed
    : new URL(trimmed, BAFIN.baseUrl).toString();
  const url = new URL(absolute);
  url.hash = '';
  url.pathname = url.pathname.replace(/;jsessionid=[^/?#]+/i, '');
  return url.toString();
}

function parseGermanDate(dateText: string): string | null {
  const match = dateText.match(/(\d{1,2})\.(\d{1,2})\.(\d{4})/);
  if (!match) {
    return null;
  }
  const day = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  const year = Number.parseInt(match[3], 10);
  return `${year}-${month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`;
}

// Tokens that mean a candidate is a sentence fragment or a cited law/regulation
// ("gegen die Marktmissbrauchsverordnung verstoßen") rather than a firm name.
const SENTENCE_TOKENS = /\b(hat|hatte|wurde|verhängt|festgesetzt|angeordnet|verwarnt|spricht|verstoßen|verstößt|in Höhe|Euro|Ordnungsgeld|Bußgeld|Geldbuße|Maßnahme|Verordnung|Wertpapierhandelsgesetz\w*|Marktmissbrauchsverordnung|Pflichten|Vorschriften|WpHG|MAR|Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember)\b/i;
// Topic prefixes BaFin uses for anonymised / thematic announcements.
const TOPIC_ONLY = /^(finanzberichterstattung|marktmanipulation|marktmissbrauch|insiderhandel|geldwäsche\w*|mangelhafte|mängel|eigengeschäfte|geschäftsleiter|mitteilungspflichten|stimmrechte|eigenmittel|wohlverhaltensaufsicht)\b/i;

/**
 * Drops the site heading some titles start with and the brackets that stop "pferdewetten(.)de" being read as a
 * link. A stored row is still matched under its old name (`stored`), or it would be saved a second time.
 */
function tidyName(value: string): string {
  return value
    .replace(/\u00ad/g, '')
    .replace(/^Aktuelles\s*&\s*Presse\s*[-–|:]\s*/i, '')
    .replace(/\s+-\s+BaFin$/i, '')
    .replace(/\(\.\)/g, '.')
    .replace(/^((?:die|der|das)\s+)?Norddeutschen Landesbank/i, 'Norddeutsche Landesbank');
}

function normalizeFirmName(value: string | null | undefined, stored = false): string | null {
  if (!value) {
    return null;
  }
  const cleaned = normalizeWhitespace(
    (stored ? value : tidyName(value))
      .replace(/^(?:die|der|das|the)\s+/i, '')
      // Drop trailing descriptors BaFin appends to a firm name.
      .replace(/\s+mit Sitz in\b.*$/i, '')
      .replace(/[.;:,]+$/g, ''),
  );
  if (!cleaned || cleaned.length < 3 || cleaned.length > 120) {
    return null;
  }
  // Reject sentence fragments and topic-only / anonymised subjects.
  if (cleaned.split(/\s+/).length > 9 || SENTENCE_TOKENS.test(cleaned) || TOPIC_ONLY.test(cleaned)) {
    return null;
  }
  return cleaned;
}

/**
 * Extract the firm/individual from a German announcement title.
 *
 * BaFin og:titles follow a small set of grammars:
 *   - "<Firm>: Bafin <action> ..."                              (most measures)
 *   - "Finanzberichterstattung: ... gegen die <Firm>"           (BfJ reporting penalties)
 *   - "... zulasten der <Firm> festgesetzt"                     (BfJ, body text)
 *   - "<Firm> muss ..."                                          (org-failure orders)
 *
 * Genuinely anonymised announcements ("Eigengeschäfte nicht gemeldet",
 * "Geschäftsleiter: BaFin verwarnt ...") carry no named entity and return null,
 * so the row is skipped rather than polluting the dataset with a sentence.
 */
// "J.P. Morgan SE": a full stop after an initial does not end the name.
const INITIALS = /gegen\s+(?:die|den|das)\s+((?:[A-Z]\.\s?)+[A-ZÄÖÜ].+?)(?:\s+(?:wegen|in Höhe|mit Sitz|Bußgeld\w*|Geldbuße\w*|eine?|festgesetzt|verhängt)\b|[.,](?=\s+[A-ZÄÖÜ]|$)|$)/;

export function extractFirm(sources: string[], stored = false): string | null {
  const patterns: RegExp[] = [
    /^(.+?):\s*BaFin\b/i,
    ...(stored ? [] : [INITIALS]),
    // Terminate on a keyword, a sentence-ending dot/comma (followed by a capital
    // or end-of-string), or end. This keeps "pferdewetten.de AG" and
    // "IHS Nr. 2 GS GmbH" intact while still stopping at real sentence breaks.
    /gegen\s+(?:die|den|das)\s+(.+?)(?:\s+(?:wegen|in Höhe|Bußgeld|Geldbuße|Ordnungsgeld|festgesetzt|verhängt|angeordnet|aus)\b|[.,](?=\s+[A-ZÄÖÜ]|$)|$)/i,
    /zulasten\s+(?:der|des|von)\s+(.+?)(?:\s+(?:festgesetzt|verhängt|wegen|in Höhe)\b|[.,](?=\s+[A-ZÄÖÜ]|$)|$)/i,
    /^Bekanntmachung\s+(?:zur|zum|zu der|über die|betreffend|gegenüber)\s+(.+?)(?:[.,](?=\s+[A-ZÄÖÜ]|$)|$)/i,
    /^(.+?)\s+muss\b/i,
  ];

  for (const source of sources) {
    if (!source) {
      continue;
    }
    for (const pattern of patterns) {
      const match = source.match(pattern);
      const firm = normalizeFirmName(match?.[1], stored);
      if (firm) {
        return firm;
      }
    }
  }

  return null;
}

function classifyFirm(text: string): string {
  const lower = text.toLowerCase();
  if (/\bbank\b|kreditinstitut|sparkasse|cronbank/.test(lower)) {
    return 'Bank';
  }
  if (/versicherung|insurance|rückversicher/.test(lower)) {
    return 'Insurer';
  }
  if (/leasing|kapitalverwaltung|zahlungsinstitut|wertpapierinstitut|investment|fondsgesellschaft|institut/.test(lower)) {
    return 'Financial Institution';
  }
  if (/\bag\b|aktiengesellschaft|\bse\b|\bn\.?v\.?\b|gmbh|kgaa|holding/.test(lower)) {
    return 'Listed Company';
  }
  return 'Financial Institution';
}

const GERMAN_SCALES: Record<string, string> = {
  mio: 'million',
  millionen: 'million',
  million: 'million',
  mrd: 'billion',
  milliarden: 'billion',
  milliarde: 'billion',
  tausend: 'thousand',
};

/** A statutory ceiling ("Diese beträgt maximal 2,5 Millionen Euro oder bis zu zwei Prozent des
 * Gesamtumsatzes") is the legal maximum the regulator COULD impose, not the fine it imposed. */
// Only explicit ceiling words count. "beträgt 250.000 Euro" and "in Höhe von 500.000 Euro oder
// 2 Prozent" state an imposed amount and must be kept.
const STATUTORY_CAP_BEFORE = /\b(maximal|höchstens|bis zu|Höchstbetrag)\s*(?:von|in Höhe von|:)?\s*(?:\w+\s+){0,2}$|\bHöchstbetrag\b[^.]{0,40}$/i;

export function isStatutoryCapMention(text: string, matchIndex: number, _matchLength: number): boolean {
  return STATUTORY_CAP_BEFORE.test(text.slice(Math.max(0, matchIndex - 60), matchIndex));
}

const MONETARY_SANCTION_CONTEXT = /\b(Geldbußen?|Geldbussen?|(?:Buß|Buss|Ordnungs|Zwangs)geld(?:er)?|Geldstrafen?|finanzielle Sanktion|festgesetzt|verhängt|auferlegt|(?:administrative|disciplinary|coercive) fines?)\b/i;

/** "sechs Geldbußen in Höhe von je 40.000 Euro" are 240,000 euros in all. */
const HOW_MANY: Record<string, number> = { zwei: 2, two: 2, drei: 3, three: 3, vier: 4, four: 4, fünf: 5, five: 5, sechs: 6, six: 6, sieben: 7, acht: 8, neun: 9, zehn: 10 };
const EACH = /\b(zwei|two|drei|three|vier|four|fünf|five|sechs|six|sieben|acht|neun|zehn)\s+(?:Geldbußen|Bußgelder|Ordnungsgelder|Zwangsgelder|(?:administrative|disciplinary|coercive) fines)\s+(?:in Höhe von|von|of)\s+(?:je|jeweils|EUR)?\s*$/i;

/** Pull any monetary reference from the page. This value is retained only for
 * stable record identity (it feeds content_hash) when the page is not a monetary
 * sanction. It intentionally still includes statutory ceilings: changing it would
 * change the hash of existing rows and make the next scrape insert duplicates. */
export function extractReferencedAmount(texts: string[]): number | null {
  // Number followed by an optional scale word and a euro token.
  const trailing = /(\d[\d.,]*)\s*(Mio\.?|Mrd\.?|Millionen|Milliarden|Milliarde|Tausend)?\s*(?:Euro|EUR|€)/gi;
  // Euro symbol leading the number.
  const leading = /€\s*(\d[\d.,]*)\s*(Mio\.?|Mrd\.?|Millionen|Milliarden|Milliarde|Tausend)?/gi;

  for (const text of texts) {
    if (!text) {
      continue;
    }
    const amounts: number[] = [];
    for (const regex of [trailing, leading]) {
      regex.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = regex.exec(text)) !== null) {
        const scaleWord = (match[2] || '').toLowerCase().replace(/\.$/, '');
        const scale = GERMAN_SCALES[scaleWord] ?? null;
        const value = parseScaledAmount(match[1], scale);
        if (value !== null && value > 0) {
          amounts.push(value);
        }
      }
    }
    if (amounts.length > 0) {
      // Announcements state the headline total first ("insgesamt X Euro");
      // taking the max within the most authoritative text avoids summing
      // sub-penalties mentioned later in the body.
      return Math.max(...amounts);
    }
  }
  return null;
}

/** Extract an amount only when the surrounding source language explicitly
 * describes a monetary sanction. This prevents accounting balances, tax
 * receivables, turnover and assets from being recorded as BaFin fines. */
export function extractSanctionAmount(texts: string[]): number | null {
  const trailing = /(\d[\d.,]*)(?:-\s*)?\s*(Mio\.?|Mrd\.?|Millionen|Million|Milliarden|Milliarde|Tausend)?\s*(?:Euro|EUR|€)/gi;
  const leading = /(?:€|\bEUR)\s*(\d[\d.,]*)\s*(Mio\.?|Mrd\.?|Millionen|Million|Milliarden|Milliarde|Tausend)?/gi;

  // The first text that states an imposed amount is authoritative (meta description
  // is the headline sentence); later body text may restate ceilings and balances.
  // Exception: a later text that states an explicit operative TOTAL ("insgesamt 400.000
  // Euro") larger than the first text's amount wins, because the headline can quote only
  // one of several penalties.
  let first: number | null = null;
  let laterTotal: number | null = null;
  for (const text of texts) {
    if (!text) continue;
    const verified: number[] = [];
    const totals: number[] = [];
    for (const regex of [trailing, leading]) {
      regex.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = regex.exec(text)) !== null) {
        const start = Math.max(0, match.index - 140);
        const end = Math.min(text.length, match.index + match[0].length + 140);
        if (!MONETARY_SANCTION_CONTEXT.test(text.slice(start, end))) continue;
        if (isStatutoryCapMention(text, match.index, match[0].length)) continue;
        // An order that names the fine to come if it is ignored is not a fine.
        if (/\b(?:threaten(?:s|ed|ing)?|threat|angedroht|droht)\b/i.test(text.slice(Math.max(0, match.index - 260), end))) continue;
        const scaleWord = (match[2] || '').toLowerCase().replace(/\.$/, '');
        const each = /\b(?:je|jeweils|each)\s*$/i.test(text.slice(0, match.index)) || /^\s*each\b/i.test(text.slice(match.index + match[0].length))
          ? HOW_MANY[(text.slice(Math.max(0, match.index - 90), match.index).match(EACH)?.[1] ?? "").toLowerCase()] ?? 1 : 1;
        const one = parseScaledAmount(match[1].replace(/[.,]+$/, ""), GERMAN_SCALES[scaleWord] ?? null);
        const value = one === null ? null : one * each;
        if (value !== null && value > 0) {
          verified.push(value);
          if (/\b(?:insgesamt|totall?ing(?: to)?|gesamtbetrag|gesamthöhe|gesamthoehe|in summe)\s*(?:von|in Höhe von|in Hoehe von)?\s*(?:ca\.\s*)?$/i.test(text.slice(Math.max(0, match.index - 40), match.index))) totals.push(value);
        }
      }
    }
    if (verified.length === 0) continue;
    if (first === null) {
      first = Math.max(...verified);
    } else if (totals.length > 0) {
      laterTotal = Math.max(laterTotal ?? 0, ...totals);
    }
  }
  if (first !== null && laterTotal !== null && laterTotal > first) return laterTotal;
  return first;
}

function germanBreachType(text: string): string {
  const lower = text.toLowerCase();
  if (/geldwäsche|geldwaesche|\bgwg\b/.test(lower)) {
    return 'Anti-Money Laundering (GwG) Violations';
  }
  if (/marktmanipulation/.test(lower)) {
    return 'Market Manipulation';
  }
  if (/insider/.test(lower)) {
    return 'Insider Dealing';
  }
  if (/finanzbericht|rechnungslegung|bilanz|jahresabschluss|ordnungsgeld/.test(lower)) {
    return 'Financial Reporting Failures';
  }
  if (/prospekt/.test(lower)) {
    return 'Prospectus / Disclosure Violations';
  }
  if (/stimmrecht|meldepflicht|beteiligung/.test(lower)) {
    return 'Disclosure of Major Holdings';
  }
  if (/marktmissbrauch|mmvo|\bmar\b/.test(lower)) {
    return 'Market Abuse Regulation Violations';
  }
  return 'Securities / Supervisory Violations';
}

function germanBreachCategories(text: string): string[] {
  const lower = text.toLowerCase();
  const categories: string[] = [];
  if (/geldwäsche|geldwaesche|\bgwg\b/.test(lower)) {
    categories.push('AML');
  }
  if (/marktmanipulation/.test(lower)) {
    categories.push('MARKET_MANIPULATION');
  }
  if (/insider/.test(lower)) {
    categories.push('INSIDER_DEALING');
  }
  if (/marktmissbrauch|mmvo|\bmar\b/.test(lower)) {
    categories.push('MARKET_ABUSE');
  }
  if (/finanzbericht|rechnungslegung|bilanz|jahresabschluss|ordnungsgeld/.test(lower)) {
    categories.push('DISCLOSURE', 'REPORTING');
  }
  if (/prospekt/.test(lower)) {
    categories.push('DISCLOSURE');
  }
  if (/stimmrecht|meldepflicht|beteiligung/.test(lower)) {
    categories.push('DISCLOSURE');
  }
  return [...new Set(categories)];
}

function extractBodyText($: cheerio.CheerioAPI): string {
  const selectors = ['.l-article__content p', '.c-richtext p', '.abstract p', '#content p', 'main p'];
  for (const selector of selectors) {
    const parts = $(selector)
      .map((_, element) => normalizeWhitespace($(element).text()))
      .get()
      .filter((part) => part.length > 30);
    if (parts.length > 0) {
      return normalizeWhitespace(parts.slice(0, 4).join(' '));
    }
  }
  return '';
}

function extractRows($: cheerio.CheerioAPI, pageUrl: string): BaFinRow[] {
  const rows: BaFinRow[] = [];

  // The current official Profisuche uses search-result cards, not the
  // withdrawn `table.textualData.links` archive table. Keep the table parser
  // as a defensive compatibility fallback for previously saved fixtures.
  $('.c-teaser-search-result').each((_, element) => {
    const result = $(element);
    const linkElement = result.find('a.c-teaser-search-result__link-main').first();
    const date = parseGermanDate(
      normalizeWhitespace(result.find('.c-teaser-search-result__topline .is-date').first().text()),
    );
    const title = normalizeWhitespace(linkElement.text());
    const link = absoluteUrl(linkElement.attr('href'));

    if (!date || !title || !link) {
      return;
    }

    rows.push({
      date,
      title,
      firm: extractFirm([title]),
      link,
      listingUrl: pageUrl,
    });
  });

  if (rows.length > 0) {
    return rows;
  }

  const table = $('table.textualData.links').first();
  table.find('tr').each((_, element) => {
    const cells = $(element).find('td');
    if (cells.length < 2) return;
    const date = parseGermanDate(normalizeWhitespace(cells.eq(0).text()));
    const linkElement = cells.eq(1).find('a').first();
    const title = normalizeWhitespace(linkElement.text());
    const link = absoluteUrl(linkElement.attr('href'));
    if (!date || !title || !link) return;
    rows.push({ date, title, link, firm: extractFirm([title]), listingUrl: pageUrl });
  });

  return rows;
}

/** Parse an official BaFin Profisuche/listing response without fetching it. */
export function parseBaFinListingHtml(html: string, pageUrl: string): BaFinRow[] {
  return extractRows(cheerio.load(html), pageUrl);
}

async function enrichRow(row: BaFinRow): Promise<ParsedEnforcementRecord | null> {
  const html = await fetchText(row.link);
  const $ = cheerio.load(html);

  const ogTitle = normalizeWhitespace(
    $('meta[property="og:title"]').attr('content')
      || $('title').first().text().replace(/\s*\|\s*BaFin\s*$/i, '')
      || row.title,
  );
  const metaDescription = normalizeWhitespace(
    $('meta[name="description"]').attr('content')
      || $('meta[property="og:description"]').attr('content')
      || '',
  );
  const bodyText = extractBodyText($);
  const summary = metaDescription || bodyText || row.title;

  // Prefer the og:title grammar; fall back to the listing title, then the
  // description sentence (strict validation rejects sentence fragments).
  const firm = extractFirm([ogTitle, row.title, summary]) || row.firm;
  if (!firm) {
    return null;
  }

  // Stored records are matched by the name as it was first read.
  const identityFirm = extractFirm([ogTitle, row.title, summary], true) || row.firm || firm;
  const canonical = absoluteUrl($('link[rel="canonical"]').attr('href')) || row.link;
  const corpus = `${ogTitle} ${summary}`;
  const amountTexts = [metaDescription, bodyText, ogTitle, row.title];
  const identityAmount = extractReferencedAmount(amountTexts);
  const amount = extractSanctionAmount(amountTexts);

  return {
    regulator: 'BaFin',
    regulatorFullName: 'Federal Financial Supervisory Authority',
    countryCode: 'DE',
    countryName: 'Germany',
    firmIndividual: firm,
    identityFirm,
    firmCategory: classifyFirm(`${firm} ${corpus}`),
    amount,
    identityAmount,
    currency: 'EUR',
    dateIssued: row.date,
    breachType: germanBreachType(corpus),
    breachCategories: germanBreachCategories(corpus),
    summary,
    finalNoticeUrl: canonical,
    sourceUrl: row.listingUrl,
    // Dedupe on the action's identity, not the URL: BaFin republishes some
    // cases (e.g. BfJ reporting penalties) under multiple listing entries.
    dedupeKey: `${identityFirm}|${row.date}|${identityAmount ?? ''}`,
    rawPayload: {
      ...row,
      ogTitle,
      metaDescription: metaDescription.slice(0, 500),
      monetaryReference: identityAmount,
      monetarySanctionVerified: amount !== null,
    },
  };
}

async function collectRows(): Promise<BaFinRow[]> {
  const rows: BaFinRow[] = [];
  const seen = new Set<string>();

  for (let page = 1; page <= BAFIN.maxPages && rows.length < BAFIN.maxRecords; page += 1) {
    const pageUrl = listingPageUrl(page);
    console.log(`📄 Fetching BaFin listing page ${page}: ${pageUrl}`);

    const html = await fetchText(pageUrl);
    const $ = cheerio.load(html);
    const pageRows = extractRows($, pageUrl);

    let added = 0;
    for (const row of pageRows) {
      const key = `${row.link}|${row.date}`;
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      rows.push(row);
      added += 1;
    }

    console.log(`   Found ${pageRows.length} rows (${added} new)`);

    // BaFin clamps out-of-range pages back to the last page, so a page that
    // adds nothing new means we have reached the end of the archive.
    if (added === 0) {
      break;
    }
  }

  return rows;
}

async function loadBaFinLiveRecords(): Promise<DbReadyRecord[]> {
  const flags = getCliFlags();

  const rows = await collectRows();
  const limited = flags.limit && flags.limit > 0 ? rows.slice(0, flags.limit) : rows;
  console.log(`\n🔎 Enriching ${limited.length} BaFin case pages...`);

  const enriched = await mapWithConcurrency(limited, BAFIN.detailConcurrency, async (row) => {
    try {
      const record = await enrichRow(row);
      if (record) {
        console.log(`   ✓ ${record.firmIndividual} — €${record.amount?.toLocaleString() ?? 'N/A'} (${record.dateIssued})`);
      }
      return record;
    } catch {
      console.log(`   ✗ Failed to enrich ${row.link}`);
      return null;
    }
  });

  const deduped = new Map<string, ParsedEnforcementRecord>();
  for (const record of enriched) {
    if (!record) {
      continue;
    }
    const key = `${record.firmIndividual}|${record.dateIssued}|${record.amount ?? ''}`;
    if (!deduped.has(key)) {
      deduped.set(key, record);
    }
  }

  const records = [...deduped.values()].map(buildEuFineRecord);

  if (records.length === 0) {
    throw new Error('BaFin: no enforcement records were extracted from the live listing.');
  }

  console.log(`\n📊 Prepared ${records.length} unique BaFin records (from ${enriched.filter(Boolean).length} parsed).`);
  return records;
}

export async function main() {
  await runScraper({
    name: '🇩🇪 BaFin Enforcement Actions Scraper',
    regulatorCode: 'BaFin',
    region: 'Europe',
    liveLoader: loadBaFinLiveRecords,
    testLoader: loadBaFinLiveRecords,
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((error) => {
    console.error('❌ BaFin scraper failed:', error);
    process.exit(1);
  });
}

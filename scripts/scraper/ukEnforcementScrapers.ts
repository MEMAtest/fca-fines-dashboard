import * as cheerio from "cheerio";
import { classifyBlocked, SourceBlockedError } from "./lib/sourceFetchGuard.js";
import type { UKEnforcementDomain } from "../../src/data/ukEnforcement.js";
import {
  extractPdfTextFromUrl,
  fetchText,
  makeAbsoluteUrl,
  mapWithConcurrency,
  normalizeWhitespace,
  parseMonthNameDate,
  parsePlainAmount,
} from "./lib/euFineHelpers.js";
import type { UKEnforcementSeedRecord } from "./data/ukEnforcementSeed.js";
import { REGULATORS, toRecord, cleanFirmName, parseGbpAmount, parseGbpAmounts, parseContextualGbpAmount, parseIsoFromDateText, dedupeRecords } from "./lib/ukEnforcementCommon.js";
import { scrapeCmaEnforcement } from "./lib/cmaCases.js";
import { frcSanction } from "./lib/frcSanction.js";
import { scrapeIcoEnforcement } from "./lib/icoCases.js";
import { scrapePsrEnforcement, scrapeTprEnforcement } from "./lib/reviewedUkCases.js";
import { unnamedParty, UNNAMED_PARTY_CATEGORY } from "./lib/entityName.js";

const GBP = "GBP";

const SOURCE_URLS = {
  praEnforcement:
    "https://www.bankofengland.co.uk/prudential-regulation/the-bank-of-england-enforcement",
  praNewsApi: "https://www.bankofengland.co.uk/_api/News/RefreshPagedNewsList",
  praNews: "https://www.bankofengland.co.uk/news/news",
  ofsiCollection:
    "https://www.gov.uk/government/collections/enforcement-of-financial-sanctions",
  frcCases: "https://www.frc.org.uk/library/enforcement/enforcement-cases/",
};

function parsePraAmount(title: string, summary: string) {
  const titleAmount = parseGbpAmount(title);
  if (titleAmount !== null) return titleAmount;

  const beforeCounterfactual = summary.split(/without which/i)[0] || summary;
  const firstFineSentence = beforeCounterfactual.slice(0, 700);
  const amounts = parseGbpAmounts(firstFineSentence);

  if (amounts.length > 1 && /(?:and|,)/i.test(firstFineSentence)) {
    return amounts.reduce((total, amount) => total + amount, 0);
  }

  return amounts[0] ?? parseGbpAmount(summary);
}

function parsePraEnforcementAmount(value: string) {
  const amounts = parseGbpAmounts(value);
  if (amounts.length === 0) return null;

  if (amounts.length > 1 && /\b(?:penalties|respectively|and)\b/i.test(value)) {
    return amounts.reduce((total, amount) => total + amount, 0);
  }

  return amounts[0];
}

function parsePenaltyCell(value: string) {
  const normalized = normalizeWhitespace(value);
  if (!normalized || /disclosure|none|n\/a/i.test(normalized)) return null;
  return parseGbpAmount(normalized) ?? parsePlainAmount(normalized);
}

function textFromHtml(html: string) {
  return cheerio.load(html).text();
}

function detailSummary(html: string) {
  const $ = cheerio.load(html);
  return normalizeWhitespace(
    $('meta[name="description"]').attr("content") ||
      $("main p").first().text() ||
      $("p").first().text(),
  );
}

function detailBody(html: string) {
  const $ = cheerio.load(html);
  return normalizeWhitespace($("main").text() || $("body").text());
}

function extractPraFirm(title: string) {
  let firm = normalizeWhitespace(title)
    .replace(/^The\s+Prudential\s+Regulation\s+Authority\s+\(PRA\)\s+fines\s+/i, "")
    .replace(/^The\s+PRA\s+fines\s+/i, "")
    .replace(/^PRA\s+fines\s+and\s+bans\s+/i, "")
    .replace(/^PRA\s+fines\s+/i, "")
    .replace(/^FCA\s+and\s+PRA\s+fine\s+/i, "")
    .replace(/^FCA\s+and\s+PRA\s+jointly\s+fine\s+/i, "")
    .replace(/^PRA\s+imposes\s+fines?\s+on\s+/i, "")
    .replace(/^The\s+PRA\s+imposes\s+record\s+fine\s+of\s+£?[\d.,]+\s*(?:m|million)?\s+on\s+/i, "")
    .replace(/^PRA\s+takes\s+action\s+against\s+/i, "");

  firm = firm
    .replace(/\s+£[\d.,]+\s*(?:m|million)?\b.*$/i, "")
    .replace(/\s+\d+(?:\.\d+)?\s*(?:m|million)\b.*$/i, "")
    .replace(/\s+for\s+.*$/i, "")
    .replace(/\s+dated\s+\d{1,2}\s+[A-Za-z]+\s+\d{4}.*$/i, "");

  return firm || title;
}

function extractFrcDateFromRow(rowText: string) {
  const labelledDate = rowText.match(
    /(?:Imposed Sanctions|Settlement Agreement|Tribunal Report|Final Decision|Sanctions|Outcome)[^:]*:\s*(\d{1,2}\s+[A-Za-z]+\s+\d{4})/i,
  );
  return parseIsoFromDateText(labelledDate?.[1] ?? rowText);
}

export function parseBoeNewsResults(resultsHtml: string) {
  const $ = cheerio.load(resultsHtml);
  const items: Array<{ title: string; href: string; dateIssued: string }> = [];

  $("a.release[href]").each((_, element) => {
    const title = normalizeWhitespace(
      $(element).find("h3.list").text() || $(element).find("h3").last().text(),
    );
    const href = $(element).attr("href") || "";
    const dateIssued =
      $(element).find("time[datetime]").attr("datetime") ||
      parseIsoFromDateText($(element).text()) ||
      "";

    if (title && href && dateIssued) {
      items.push({ title, href, dateIssued });
    }
  });

  return items;
}

export function parsePraEnforcementActionsPage(html: string) {
  const mainHtml = cheerio.load(html)("main").html() || html;
  const start = mainHtml.indexOf("How has the Bank used its enforcement powers");
  const end = start >= 0 ? mainHtml.indexOf("Open investigations", start) : -1;
  const scopedHtml =
    start >= 0 && end > start ? mainHtml.slice(start, end) : mainHtml;
  const $ = cheerio.load(scopedHtml);
  const records: UKEnforcementSeedRecord[] = [];

  $("tr").each((_, row) => {
    const cells = $(row).find("td");
    if (cells.length < 3) return;

    const dateIssued = parseIsoFromDateText($(cells[0]).text());
    const link = $(cells[1]).find("a[href]").first();
    const href = link.attr("href");
    const firmIndividual = cleanFirmName(link.text() || $(cells[1]).text());
    const penaltyText = normalizeWhitespace($(cells[2]).text());
    const amount = parsePraEnforcementAmount(penaltyText);

    if (!dateIssued || !href || !firmIndividual || !penaltyText) {
      return;
    }

    const breachType = amount === null ? "PRA public censure" : "PRA financial penalty";
    const summary = normalizeWhitespace(`${firmIndividual}: ${penaltyText}`);

    records.push(
      toRecord({
        ...REGULATORS.PRA,
        firmIndividual,
        firmCategory: null,
        amount,
        dateIssued,
        breachType,
        summary,
        noticeUrl: makeAbsoluteUrl("https://www.bankofengland.co.uk", href),
        sourceUrl: SOURCE_URLS.praEnforcement,
        sourceWindowNote:
          "Scraped from the official Bank of England enforcement actions table.",
      }),
    );
  });

  return dedupeRecords(records);
}

async function fetchPraSearchPage(term: string, page: number) {
  const body = new URLSearchParams();
  body.set("SearchTerm", term);
  body.set("Id", "{CE377CC8-BFBC-418B-B4D9-DBC1C64774A8}");
  body.set("PageSize", "30");
  body.append("NewsTypes[]", "09f8960ebc384e3589da5349744916ae");
  body.append("NewsTypesAvailable[]", "09f8960ebc384e3589da5349744916ae");
  body.set("Page", String(page));
  body.set("Direction", "1");
  body.set("Grid", "false");
  body.set("InfiniteScrolling", "false");

  const response = await fetch(SOURCE_URLS.praNewsApi, {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded; charset=UTF-8",
      "x-requested-with": "XMLHttpRequest",
      "user-agent":
        "Mozilla/5.0 (compatible; MEMA-Regulatory-Scraper/1.0; +https://regactions.com)",
    },
    body,
  });

  if (!response.ok) {
    throw new Error(`PRA news API failed with ${response.status}`);
  }

  return (await response.json()) as { Results?: string };
}

async function scrapePraNewsSearchEnforcement() {
  const searchTerms = ["PRA fines", "PRA takes action", "PRA imposes fine"];
  const found = new Map<string, { title: string; href: string; dateIssued: string }>();

  for (const term of searchTerms) {
    for (let page = 1; page <= 3; page += 1) {
      const response = await fetchPraSearchPage(term, page);
      const items = parseBoeNewsResults(response.Results || "");
      if (items.length === 0) break;

      for (const item of items) {
        const title = item.title;
        if (
          /\b(PRA|Prudential Regulation Authority)\b/i.test(title) &&
          /\b(fines?|penalty|imposes|takes action|sanction)\b/i.test(title) &&
          !/^PRA takes action(?! against\b)/i.test(title) &&
          !/annual fees|policy statement|consults|consultation|approach to enforcement/i.test(
            title,
          )
        ) {
          found.set(makeAbsoluteUrl("https://www.bankofengland.co.uk", item.href), item);
        }
      }
    }
  }

  const records = await mapWithConcurrency([...found.entries()], 4, async ([url, item]) => {
    let summary = item.title;

    try {
      const html = await fetchText(url);
      summary = detailSummary(html) || item.title;
    } catch {
      // Listing data is sufficient if a detail page has a transient issue.
    }

    const amount = parsePraAmount(item.title, summary);
    return toRecord({
      ...REGULATORS.PRA,
      firmIndividual: extractPraFirm(item.title),
      firmCategory: null,
      amount,
      dateIssued: item.dateIssued,
      breachType: "PRA enforcement action",
      summary: summary || item.title,
      noticeUrl: url,
      sourceUrl: SOURCE_URLS.praNews,
      sourceWindowNote: "Scraped from official Bank of England news API and PRA announcement pages.",
    });
  });

  return records;
}

export async function scrapePraEnforcement() {
  const html = await fetchText(SOURCE_URLS.praEnforcement);
  const records = parsePraEnforcementActionsPage(html);

  if (records.length > 0) {
    return records;
  }

  return scrapePraNewsSearchEnforcement();
}

export function parseOfsiCollection(html: string) {
  const $ = cheerio.load(html);
  const records: UKEnforcementSeedRecord[] = [];

  $(".govspeak h3").each((_, heading) => {
    const firm = normalizeWhitespace($(heading).text());
    const link = $(heading).find("a[href]").first().attr("href");
    const table = $(heading).nextAll("table").first();
    if (!firm || table.length === 0) return;

    const rows = new Map<string, string>();
    table.find("tr").each((__, row) => {
      const key = normalizeWhitespace($(row).find("th").first().text()).toLowerCase();
      const value = normalizeWhitespace($(row).find("td").first().text());
      if (key && value) rows.set(key, value);
    });

    const dateIssued = parseIsoFromDateText(rows.get("date") || "");
    if (!dateIssued) return;

    const penalty = rows.get("penalty") || "";
    const reason = rows.get("reason") || "Financial sanctions enforcement";
    const regulations = rows.get("regulations") || "";

    records.push(
      toRecord({
        ...REGULATORS.OFSI,
        firmIndividual: firm,
        firmCategory: rows.get("sector") || null,
        amount: parsePenaltyCell(penalty),
        dateIssued,
        breachType:
          /disclosure/i.test(penalty) ? "Financial sanctions disclosure" : "Financial sanctions penalty",
        summary: normalizeWhitespace([reason, regulations].filter(Boolean).join(" ")),
        noticeUrl: link ? makeAbsoluteUrl(SOURCE_URLS.ofsiCollection, link) : SOURCE_URLS.ofsiCollection,
        sourceUrl: SOURCE_URLS.ofsiCollection,
        sourceWindowNote: "Scraped from official GOV.UK OFSI enforcement collection.",
        aliases: /wise/i.test(firm)
          ? ["Wise", "Wise Payments", "TransferWise", "Kristo Kaarmann", "Kristo Käärmann"]
          : undefined,
      }),
    );
  });

  return dedupeRecords(records);
}

export async function scrapeOfsiEnforcement() {
  return parseOfsiCollection(await fetchText(SOURCE_URLS.ofsiCollection));
}

/** FRC register rows whose respondent is a role ("Accountant") rather than a named party. */
export function isGenericFrcRespondent(respondent: string) {
  return /^(?:an?\s+)?(?:accountants?|actuar(?:y|ies)|auditors?|individual accountants?|members?|individuals?)$/i.test(normalizeWhitespace(respondent));
}

export function parseFrcEnforcementCases(html: string) {
  const $ = cheerio.load(html);
  const records: Array<UKEnforcementSeedRecord & { rawDetailUrl?: string }> = [];

  $("table tbody tr").each((_, row) => {
    const cells = $(row)
      .find("td")
      .map((__, cell) => normalizeWhitespace($(cell).text()))
      .get();
    if (cells.length < 5) return;

    const respondent = cells[0];
    const entity = cells[1];
    const scheme = cells[2];
    const matter = cells[3];
    const milestones = cells[4];
    const status = cells[5] || "";
    const link =
      $(row)
        .find("a[href]")
        .filter((__, anchor) =>
          /imposed sanctions|settlement agreement|tribunal report|outcome|sanction/i.test(
            normalizeWhitespace($(anchor).parent().text()),
          ),
        )
        .first()
        .attr("href") || $(row).find("a[href]").first().attr("href");

    const dateIssued = extractFrcDateFromRow(milestones);
    if (!respondent || !dateIssued || !link) return;

    const noticeUrl = makeAbsoluteUrl(SOURCE_URLS.frcCases, link);
    const base = toRecord({
        ...REGULATORS.FRC,
        firmIndividual: respondent,
        firmCategory: [scheme, matter].filter(Boolean).join(" / ") || null,
        amount: parseGbpAmount(milestones),
        dateIssued,
        breachType: "Audit and accountancy enforcement outcome",
        summary: normalizeWhitespace(
          [respondent, entity, scheme, matter, status].filter(Boolean).join(" - "),
        ),
        noticeUrl,
        sourceUrl: SOURCE_URLS.frcCases,
        sourceWindowNote: "Scraped from official FRC enforcement cases table.",
      });
    // 'Accountant' / 'Actuary' is the respondent TYPE (the individual is not named in the
    // register), not a party. Label it honestly; identity keeps the stored name/category.
    const unnamed = isGenericFrcRespondent(respondent);
    records.push({
      ...base,
      ...(unnamed
        ? {
            firmIndividual: unnamedParty("FRC", "individual").name,
            identityFirm: base.firmIndividual,
            identityFirmCategory: base.firmCategory,
            firmCategory: UNNAMED_PARTY_CATEGORY,
          }
        : {}),
      rawDetailUrl: noticeUrl,
    });
  });

  return dedupeRecords(records);
}

export async function scrapeFrcEnforcement() {
  const parsed = parseFrcEnforcementCases(await fetchText(SOURCE_URLS.frcCases));
  const enriched = await mapWithConcurrency(parsed, 4, async (record) => {
    if (record.amount !== null || !record.noticeUrl) return record;
    try {
      const isPdf = /\.pdf(?:$|\?)/i.test(record.noticeUrl);
      const html = isPdf ? "" : await fetchText(record.noticeUrl);
      const text = isPdf ? await extractPdfTextFromUrl(record.noticeUrl) : detailBody(html);
      const intro = isPdf ? "" : detailSummary(html);
      return {
        ...record,
amount: frcSanction(text, !isGenericFrcRespondent(record.identityFirm ?? record.firmIndividual)),
        // Some pages open with their tags ("News types: Investigations") instead of a sentence.
        summary: intro && !/^News types:/i.test(intro) ? intro : record.summary,
      };
    } catch {
      return record;
    }
  });

  return dedupeRecords(enriched);
}

export async function scrapeAllUKEnforcementSources() {
  const groups = await Promise.all([
    scrapePraEnforcement(),
    scrapePsrEnforcement(),
    scrapeOfsiEnforcement(),
    scrapeIcoEnforcement(),
    scrapeCmaEnforcement(),
    scrapeFrcEnforcement(),
    scrapeTprEnforcement(),
  ]);

  return dedupeRecords(groups.flat());
}

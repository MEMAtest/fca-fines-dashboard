// Compare the public, dated register indexes. A matching index says nothing about
// API ingestion, the contents of a linked PDF or the completeness of a regulator.
import { createHash } from "node:crypto";
import { load } from "cheerio";
import archive from "../../src/pages/countryHub/register.json" with { type: "json" };

export const sources = {
  PA: "https://www.superbancos.gob.pa/sanciones?field_year_sancion_value=All",
  VG: "https://www.bvifsc.vg/alerts/enforcement-actions",
  MU: "https://www.fscmauritius.org/enforcement/enforcement-actions",
  SC: "https://fsaseychelles.sc/media-corner/regulatory-updates",
  BS: "https://scb.gov.bs/enforcement/settlements/",
  BZ: "https://www.belizefsc.org.bz/suspension-revocation-notice/",
  BM: "https://www.bma.bm/enforcement-action",
  KY: "https://www.cima.ky/enforcement-notices",
} as const;
export type Country = keyof typeof sources;
export type ReadPage = (url: string) => Promise<string>;
const clean = (text: string) => text.normalize("NFC").replace(/\s+/g, " ").trim();
const key = (...parts: (string | number | null)[]) => JSON.stringify(parts);
const fingerprint = (keys: string[]) => createHash("sha256").update(JSON.stringify([...keys].sort())).digest("hex");

/** Order independent but preserves multiplicity: similar rows are not proof of one decision. */
export function compareRegister(expected: string[], observed: string[]) {
  if (!expected.length || !observed.length) throw new Error("Empty register or baseline");
  const balance = new Map<string, number>();
  for (const k of expected) balance.set(k, (balance.get(k) ?? 0) - 1);
  for (const k of observed) balance.set(k, (balance.get(k) ?? 0) + 1);
  const added = [...balance.values()].reduce((n, d) => n + Math.max(0, d), 0);
  const missing = [...balance.values()].reduce((n, d) => n + Math.max(0, -d), 0);
  return {
    status: added || missing ? "changed" : "matched", expected: expected.length, observed: observed.length,
    added, missing, expectedSha256: fingerprint(expected), observedSha256: fingerprint(observed),
    // Bounded review pointers; never log party names or summaries for register-only rows.
    changedLinks: [...balance].filter(([id, delta]) => delta && id.startsWith("https://")).slice(0, 8)
      .map(([url, delta]) => ({ url: url.split(/[?#]/)[0].slice(0, 300), delta })),
  };
}

export function checkPage(html: string) {
  if (/_Incapsula_Resource|additional security check is required|<title>[^<]*(?:Access Denied|Just a moment|Attention Required|Forbidden)/i.test(html)) {
    throw new Error("Access challenge");
  }
  return load(html);
}

function money(raw: string) {
  const text = clean(raw).replace(/^(?:B\/\.?|\$)\s*/i, "");
  if (!/^(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{2})?$/.test(text)) throw new Error("Unrecognised register amount");
  const amount = Number(text.replaceAll(",", ""));
  if (amount <= 0 || !Number.isSafeInteger(Math.round(amount * 100))) throw new Error("Invalid register amount");
  return amount;
}

// SBP combines different tables, including a NON-fines register of named people.
// Match only the monetary table by its headers; rowspan may cover year, bank,
// and a court outcome. Never infer an amount by scanning the narrative.
export function parsePanama(html: string) {
  const $ = checkPage(html);
  const rows: string[] = [];
  $("table").each((_, table) => {
    const carry: { left: number; text: string }[] = [];
    let monetary = false;
    $(table).find("tr").each((_, tr) => {
      if ($(tr).closest("table")[0] !== table) return;
      const cells = $(tr).children("td,th");
      if (!cells.length) return;
      const labels = cells.toArray().map(c => clean($(c).text()).toLowerCase());
      if (labels[0] === "fecha" && labels[1] === "entidad" && labels[2]?.startsWith("monto") && labels[3] === "concepto") {
        monetary = true;
        return;
      }
      if (!monetary) return;
      const fields: string[] = [];
      carry.forEach((span, column) => {
        if (span.left > 0) { fields[column] = span.text; span.left--; }
      });
      let col = 0;
      cells.each((__, cell) => {
        while (fields[col] !== undefined) col++;
        const span = Number($(cell).attr("rowspan") ?? "1");
        if (!Number.isInteger(span) || span < 1 || span > 500 || Number($(cell).attr("colspan") ?? "1") !== 1) {
          throw new Error("Unexpected SBP table span");
        }
        const text = clean($(cell).text());
        fields[col] = text;
        carry[col++] = { left: span - 1, text };
      });
      const [yearCell, name, value, narrative, ...outcomes] = fields;
      // "2024 (*)" is the register's footnote mark for a decision that became final in an earlier year.
      const year = yearCell?.replace(/^(20\d\d) ?\(\*\)$/, "$1");
      if (!/^20\d\d$/.test(year) || !name || !value || !narrative) {
        throw new Error("Incomplete SBP monetary row: " + JSON.stringify([yearCell, name, value, narrative].map(field => (field ?? "(none)").slice(0, 30))));
      }
      const annulled = /\b(?:nula|anulada|anulaci[oó]n|devolver)\b/i.test([narrative, ...outcomes].join(" "));
      const amount = money(value);
      if (amount <= 5000) throw new Error("SBP register scope changed");
      rows.push(key(year, name, annulled ? "Annulment noted" : "Fine", annulled ? null : amount));
    });
    if (carry.some(span => span.left)) throw new Error("Incomplete SBP rowspan");
  });
  if (!rows.length) throw new Error("Missing SBP sanctions table");
  const pages = $("a[href*='page=']").toArray().map(a => new URL($(a).attr("href")!, sources.PA))
    .filter(url => url.origin === new URL(sources.PA).origin && url.pathname === "/sanciones")
    .map(url => Number(url.searchParams.get("page")));
  return { rows, last: Math.max(0, ...pages) };
}

function bvi(html: string) {
  const $ = checkPage(html);
  const range = clean($("body").text()).match(/Results:\s*([\d,]+)\s*[-–]\s*([\d,]+)\s*of\s*([\d,]+)/i);
  if (!range) throw new Error("Missing BVI register range");
  const [start, end, total] = range.slice(1).map(n => Number(n.replaceAll(",", "")));
  const rows: string[] = [];
  $("table tr").each((_, tr) => {
    const fields = $(tr).children("td").toArray().map(c => clean($(c).text()));
    if (!fields.length) return;
    const [date, action, name] = fields;
    const match = date.match(/^(\d\d)\/(\d\d)\/(\d{4})\b/);
    if (!match || !name || !action) throw new Error("Invalid BVI register row");
    const amount = action.match(/\$\s*[\d,]+(?:\.\d+)?/g);
    if (amount && amount.length !== 1) throw new Error("Ambiguous BVI penalty");
    rows.push(key(`${match[3]}-${match[1]}-${match[2]}`, name, amount ? money(amount[0]) : null));
  });
  if (!rows.length || end - start + 1 !== rows.length || end > total) throw new Error("Incomplete BVI register page");
  return { start, end, total, rows };
}

// Partial names in the dated Mauritius archive: compare publication dates only,
// preserving undated entries and multiple publications on the same date.
function mauritius(html: string) {
  const $ = checkPage(html);
  const dates: string[] = [];
  $("a[href]").each((_, el) => {
    if (!/^download$/i.test(clean($(el).text()))) return;
    const item = $(el).parents().toArray().find(parent => {
      const text = clean($(parent).text());
      return /^Enforcement\s.+/i.test(text) && text.length < 1500 && (text.match(/\bdownload\b/gi) ?? []).length === 1;
    });
    if (!item) return;
    const raw = clean($(item).text()).match(/\b(\d{1,2} [A-Za-z]+ \d{4})\s*download$/i)?.[1];
    dates.push(raw ? new Date(raw + " UTC").toISOString().slice(0, 10) : "");
  });
  if (!dates.some(Boolean)) throw new Error("Missing FSC publication dates");
  return dates;
}

function noticeUrl(code: Country, href: string | undefined) {
  if (!href?.trim()) throw new Error("Missing notice URL");
  const url = new URL(href, sources[code]);
  const host = new URL(sources[code]).hostname;
  if (url.username || url.password || url.port || (url.hostname !== host && !(code === "BM" && url.hostname === "cdn.bma.bm"))) {
    throw new Error("Unexpected notice host");
  }
  // One BMA legacy link is still published with http. Compare its HTTPS
  // equivalent only; no notice URLs are fetched.
  if (code === "BM" && url.protocol === "http:") url.protocol = "https:";
  if (url.protocol !== "https:") throw new Error("Insecure register link");
  return url.href;
}

function noticePage(code: "BS" | "BZ" | "BM" | "KY" | "SC", html: string) {
  const $ = checkPage(html);
  const selector = {
    BS: ".accordion-content a[href]", BZ: "article.category-suspension-revocation-notice .post_title a[href]",
    BM: "table td a[href]", KY: ".news-item", SC: '.article-header a[href*="/media-corner/regulatory-updates/"]',
  }[code];
  const entries = $(selector).toArray();
  if (!entries.length) throw new Error("Missing official register list");
  const urls: string[] = [];
  let excluded = 0;
  for (const element of entries) {
    const link = code === "KY" ? $(element).find("a[href]").first() : $(element);
    const title = clean((code === "KY" && $(element).find("h1,h2,h3,h4,h5").first().text()) || link.text());
    if (code === "KY" && /^(?:(?:Termination of )?Struck (?:or|and) Dissolved (?:Investments? |Insurance )?Entities|Non-Compliant Directors)$/i.test(title)) {
      excluded++; // Unnamed bulk publications are not individual notice identities.
      continue;
    }
    if (code === "SC" && !/\brevocation\b/i.test(title)) continue;
    // FSA's 8 July 2022 reminder cites the 23 June revocation. It is a
    // website warning, not a second revocation of the same licence.
    if (code === "SC" && /\bwebsite\b.*\bstill live following revocation\b/i.test(title)) {
      excluded++;
      continue;
    }
    urls.push(noticeUrl(code, link.attr("href")));
  }
  const end = $(".pagination a[href]").toArray().find(a => clean($(a).text()) === "End");
  const offset = end ? new URL($(end).attr("href")!, sources.SC).searchParams.get("start") : null;
  return { urls, excluded, offset: offset === null ? null : Number(offset), pageKey: code === "SC"
    ? fingerprint(entries.map(a => noticeUrl(code, $(a).attr("href")))) : "" };
}

export async function monitorRegister(code: Country, read: ReadPage) {
  const source = sources[code];
  const baseline = archive[code];
  let pages = 0;
  const get = async (url: string) => { pages++; return read(url); };
  const result = (scope: string, expected: string[], observed: string[], excluded = 0) => ({
    code, source, scope, pages, excluded, ...compareRegister(expected, observed),
  });
  try {
    const first = await get(source);
    if (code === "PA") {
      const parsed = parsePanama(first);
      // The last known register spans two pages even when Drupal hides the pager.
      let last = Math.max(1, parsed.last);
      for (let page = 1; page <= last; page++) {
        if (!Number.isInteger(last) || last > 10) throw new Error("Unexpected SBP page count");
        const next = parsePanama(await get(source + "&page=" + page));
        parsed.rows.push(...next.rows);
        last = Math.max(last, next.last);
      }
      return result("year, party, outcome and B/. amount", baseline.map(r => key(r[0], clean(String(r[1])), r[2], r[4])), parsed.rows);
    }
    if (code === "VG") {
      const parsed = bvi(first);
      if (parsed.start !== 1 || parsed.total > 1500) throw new Error("Unexpected BVI register range");
      for (let page = 1; parsed.rows.length < parsed.total; page++) {
        if (page >= 100) throw new Error("BVI pagination exceeded limit");
        const next = bvi(await get(source + "?page=" + page));
        if (next.total !== parsed.total || next.start !== parsed.rows.length + 1) throw new Error("BVI pages changed during check");
        parsed.rows.push(...next.rows);
      }
      return result("date, party and amount", baseline.map(r => key(r[0], clean(String(r[1])), r[4])), parsed.rows);
    }
    if (code === "MU") return result("publication dates only", baseline.map(r => String(r[0])), mauritius(first));
    const initial = noticePage(code, first);
    const urls = initial.urls;
    if (code === "SC") {
      const last = initial.offset;
      if (!last || last % 10 || last > 700) throw new Error("Missing or unexpected FSA end page");
      const seen = new Set([initial.pageKey]);
      for (let start = 10; start <= last; start += 10) {
        const next = noticePage(code, await get(source + "?start=" + start));
        if (seen.has(next.pageKey)) throw new Error("Repeated FSA register page");
        seen.add(next.pageKey);
        urls.push(...next.urls);
        initial.excluded += next.excluded;
      }
    }
    if (code === "KY") {
      const fines = noticePage(code, await get("https://www.cima.ky/administrative-fines"));
      if (!fines.urls.length || !urls.length) throw new Error("Empty CIMA notice list");
      // The same fine may also appear on the enforcement page.
      urls.push(...fines.urls.filter(u => !urls.includes(u)));
    }
    return result("notice URLs only", baseline.map(r => noticeUrl(code, String(r[3]))), urls, initial.excluded);
  } catch (error) {
    const reason = error instanceof Error ? error.message : "Unknown source error";
    const status = /Access challenge|HTTP (401|403|429)/.test(reason) ? "blocked" : "unavailable";
    return { code, source, status, pages, expected: baseline.length, observed: null, reason: reason.slice(0, 160) };
  }
}

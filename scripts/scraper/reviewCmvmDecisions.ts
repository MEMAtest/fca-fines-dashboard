/**
 * Read-only supplement to the older institutional search. These are review
 * candidates, not inserts: neither the feed nor the database is called here.
 * Run: node --import tsx/esm scripts/scraper/reviewCmvmDecisions.ts
 */
import { fileURLToPath } from "node:url";
import { load } from "cheerio";
import { assessEntityName } from "./lib/entityName.js";

export const CMVM_DECISIONS_URL =
  "https://www.cmvm.pt/PInstitucional/Content?Input=ABB90A396BAAFACB9C9EA3835DE4D9130659439FE298840C839F93754F7C4C34";

interface Candidate {
  proceeding: string;
  party: string;
  issue: string;
  decisionDate: string;
  outcome: "fine" | "reprimand";
  amountEur: number | null;
  decisionUrl: string;
}

function clean(value: string) {
  return value.replace(/[\u200b-\u200f\ufeff]/g, "").replace(/\s+/g, " ").trim();
}

function officialDecision(href: string) {
  if (!URL.canParse(href, CMVM_DECISIONS_URL)) return null;
  const url = new URL(href, CMVM_DECISIONS_URL);
  if (
    url.origin !== "https://www.cmvm.pt" || url.username || url.password || url.hash ||
    !/^\/CKEditorReactive\/(?:FileDownload|rest\/api\/Download)$/.test(url.pathname) ||
    !/^\?GUID=[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(url.search)
  ) return null;
  return url.href;
}

export function reviewCmvmTables(html: string) {
  const $ = load(html);
  const held = { continuation: 0, anonymous: 0, contested: 0, complex: 0, malformed: 0 };
  const candidates: Candidate[] = [];
  let tables = 0;
  let rows = 0;
  const ids = new Set<string>();
  const documents = new Set<string>();
  $("br, p").after(" ");
  $("table").each((_, table) => {
    const tr = $(table).find("tr");
    const header = tr.first().children("th, td").toArray().map(cell => clean($(cell).text()));
    if (header.length !== 7 || !/Processo/i.test(header[0]) || header[1] !== "Agente" ||
        !/ilícito/i.test(header[2]) || !/Decisão da CMVM/i.test(header[3]) ||
        !/Impugnação judicial/i.test(header[4]) || !/tribunais/i.test(header[5]) || header[6] !== "Recurso") return;
    tables++;
    tr.slice(1).each((_, row) => {
      rows++;
      const cells = $(row).children("td");
      const [proceeding, party, issue, decision, challenged, ruling, appeal] =
        cells.toArray().map(cell => clean($(cell).text()));
      // Older proceedings can take several table rows for court rulings.
      if (cells.length !== 7 || !/^\d+\/\d{4}$/.test(proceeding)) { held.continuation++; return; }
      if (!party || /anonim|\[|\]/i.test(party)) { held.anonymous++; return; }
      if (challenged !== "Não" || ruling || appeal) { held.contested++; return; }

      // Only one clearly named legal entity, with one plain sanction. Do not
      // turn a suspended or shared amount into an unconditional individual fine.
      const match = decision.match(/^(\d{2})\/(\d{2})\/(\d{4}) Decisão (?:Admoestação|Coima:\s*€\s*([1-9]\d{0,2}(?:\.\d{3})*))$/i);
      const firms = party.match(/\b(?:Lda|S\.A)\./gi);
      if (!match || firms?.length !== 1 || !party.endsWith(firms[0]) ||
          /;|\s+e\s+/i.test(party) || !assessEntityName(party).ok ||
          cells.eq(1).find("p, br").length > 1) { held.complex++; return; }

      const decisionDate = `${match[3]}-${match[2]}-${match[1]}`;
      const links = cells.eq(3).find("a[href]");
      const decisionUrl = officialDecision(links.attr("href") ?? "");
      if (!issue || links.length !== 1 || clean(links.text()) !== "Decisão" || !decisionUrl ||
          Number.isNaN(Date.parse(decisionDate)) || new Date(decisionDate).toISOString().slice(0, 10) !== decisionDate ||
          decisionDate > new Date().toISOString().slice(0, 10)) { held.malformed++; return; }

      const id = proceeding.replace(/^0+(?=\d)/, "");
      const guid = new URL(decisionUrl).search.toLowerCase();
      if (ids.has(id) || documents.has(guid)) throw new Error("Duplicate CMVM proceeding or notice; reconcile before review");
      ids.add(id);
      documents.add(guid);
      candidates.push({
        proceeding, party, issue, decisionDate, decisionUrl,
        outcome: match[4] ? "fine" : "reprimand",
        amountEur: match[4] ? Number(match[4].replace(/\./g, "")) : null,
      });
    });
  });
  if (tables !== 2 || rows === 0 || candidates.length === 0) {
    throw new Error("Expected populated CMVM recent and historical decisions tables; source review required");
  }
  return { source: CMVM_DECISIONS_URL, reviewOnly: true, tables, rows, held, candidates };
}

/** A decision the register publishes without naming anyone. */
export interface CmvmUnnamedDecision {
  proceeding: string;
  /** Offence wording as printed in the register. */
  issue: string;
  decisionDate: string;
  outcome: "fine" | "reprimand";
  /** The fine as printed, before any suspension; null for a reprimand. */
  imposedEur: number | null;
  suspended: "no" | "partly" | "fully";
  challenged: boolean;
  decisionUrl: string | null;
}

/**
 * Since 2024 the CMVM withholds the party's name in almost every decision, so these rows are the only
 * public record of its current work. One plain sanction per row; a decision that lists several parties
 * ("Arguida X ... Arguida Y") has no single amount and is counted as held.
 */
export function readCmvmUnnamedDecisions(html: string) {
  reviewCmvmTables(html); // the same layout checks: throws when the register's shape has changed
  const $ = load(html);
  $("br, p").after(" ");
  const decisions = new Map<string, CmvmUnnamedDecision>();
  let held = 0;
  $("table tr").each((_, row) => {
    const cells = $(row).children("td");
    if (cells.length !== 7) return;
    const [proceeding, party, issue, decision, challenged] = cells.toArray().map(cell => clean($(cell).text()));
    if (!/^\d+\/\d{4}$/.test(proceeding) || !/^\[Divulgação em regime de anonimato\]$/i.test(party)) return;
    const match = decision.match(
      /^(\d{1,2})\/(\d{2})\/(\d{4}) Decisão (?:Admoestação|Coimas?:\s*€\s*([1-9]\d{0,2}(?:\.\d{3})*)(?:\s*\((parcialmente )?(suspensa)\))?)$/i,
    );
    const decisionDate = match ? `${match[3]}-${match[2]}-${match[1].padStart(2, "0")}` : "";
    const id = proceeding.replace(/^0+(?=\d)/, "");
    if (!match || !issue || !/^(?:Não|Sim)$/i.test(challenged) || Number.isNaN(Date.parse(decisionDate)) ||
        new Date(decisionDate).toISOString().slice(0, 10) !== decisionDate ||
        decisionDate > new Date().toISOString().slice(0, 10) || decisions.has(id)) { held++; return; }
    decisions.set(id, {
      proceeding, issue, decisionDate,
      outcome: match[4] ? "fine" : "reprimand",
      imposedEur: match[4] ? Number(match[4].replace(/\./g, "")) : null,
      suspended: match[6] ? (match[5] ? "partly" : "fully") : "no",
      challenged: /^Sim$/i.test(challenged),
      decisionUrl: officialDecision(cells.eq(3).find("a[href]").first().attr("href") ?? ""),
    });
  });
  return { decisions: [...decisions.values()], held };
}

async function fetchCmvmRegister() {
  const { default: puppeteer } = await import("puppeteer");
  const browser = await puppeteer.launch({
    headless: true,
    // GitHub's machines refuse Chrome's sandbox; the other browser scrapers start it the same way.
    args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage", "--disable-gpu"],
  });
  try {
    const page = await browser.newPage();
    const response = await page.goto(CMVM_DECISIONS_URL, { waitUntil: "domcontentloaded", timeout: 45_000 });
    if (!response?.ok()) throw new Error(`CMVM decisions unavailable: HTTP ${response?.status() ?? "unknown"}`);
    await page.waitForFunction(() => document.querySelectorAll("table a[href*='GUID=']").length > 1,
      { timeout: 45_000 });
    if (![CMVM_DECISIONS_URL, CMVM_DECISIONS_URL.replace("/Content?", "/ContentDynamic?")].includes(page.url())) {
      throw new Error("CMVM archive redirected away from the decisions page");
    }
    return await page.content();
  } finally {
    await browser.close();
  }
}

export async function loadCmvmDecisionReview() {
  return reviewCmvmTables(await fetchCmvmRegister());
}

/** One read of the register: its unnamed decisions, and the clearly named ones for the review list. */
export async function loadCmvmRegister() {
  const html = await fetchCmvmRegister();
  return { ...readCmvmUnnamedDecisions(html), named: reviewCmvmTables(html).candidates };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log(JSON.stringify(await loadCmvmDecisionReview(), null, 2));
}

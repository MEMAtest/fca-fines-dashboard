import "dotenv/config";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import {
  buildEuFineRecord,
  getCliFlags,
  normalizeWhitespace,
  parseLargestAmountFromText,
  legacyIdentity,
} from "./lib/euFineHelpers.js";
import { runScraper } from "./lib/runScraper.js";
import { assessEntityName, cleanEntityName, unnamedParty } from "./lib/entityName.js";
import { recordRunWarning } from "./lib/runWarnings.js";
import { loadCmvmRegister, type CmvmUnnamedDecision } from "./reviewCmvmDecisions.js";
import {
  CMVM_REGISTER_URL,
  CMVM_REVIEWED_DECISIONS,
  type CmvmReviewedDecision,
} from "./data/cmvmReviewedDecisions.js";

const CMVM_PORTAL_URL = "https://www.cmvm.pt/PInstitucional/PortalInstitucional";
const CMVM_CONTENT_URL = "https://www.cmvm.pt/PInstitucional/Content?Input=";
const CMVM_USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Safari/537.36";

const CMVM_QUERIES = ["contraordenacao", "coima"];
// Bound the nested browser process as well as each network wait. A CMVM
// request that never produces its search response must quarantine this run,
// not leave a GitHub job running until its outer timeout.
export const CMVM_RESPONSE_TIMEOUT_MS = 60_000;
// Results are newest-first 10 per page; a bounded page budget keeps the browser
// worker inside CMVM_PROCESS_TIMEOUT_MS. Raise CMVM_MAX_PAGES for a backfill.
export const CMVM_MAX_PAGES = Number.parseInt(process.env.CMVM_MAX_PAGES || "25", 10);
export const CMVM_NAVIGATION_TIMEOUT_MS = 90_000;
export const CMVM_PROCESS_TIMEOUT_MS = 6 * 60_000;
const CMVM_GENERIC_TITLE_PATTERN =
  /^(CMVM divulgou hoje|Contraordenações graves e muito graves)/i;
const CMVM_CATEGORY_LABELS = [
  "Integridade e Transparência e Equidade do Mercado",
  "Difusão de Informação",
  "Deveres dos Intermediários Financeiros",
  "Supervisão dos Organismos de Investimento Colectivo",
  "Supervisão dos Organismos de Investimento Coletivo",
  "Intermediação Financeira Nao Autorizada",
  "Intermediação Financeira Não Autorizada",
  "Prevenção do Branqueamento de Capitais e Financiamento do Terrorismo",
  "Auditores",
];

const CMVM_STOPPED_EARLY = "CMVM pagination stopped";

const execFileAsync = promisify(execFile);

export interface CmvmSearchResult {
  title: string;
  dateIssued: string;
  area: string;
  encrypted: string;
  highlights: string[];
  sourceUrl: string;
}

interface CmvmElasticResponse {
  data?: {
    Results?: {
      List?: Array<{
        Titulo?: string;
        DataPublicacao?: string;
        Encrypted?: string;
        Ambito?: string;
        Highlight?: {
          Textos?: {
            List?: string[];
          };
        };
      }>;
    };
  };
}

function stripCmvmHtml(input: string) {
  return normalizeWhitespace(
    input
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/gi, " ")
      .replace(/&amp;/gi, "&")
      .replace(/\s+/g, " "),
  );
}

function parseCmvmIsoDate(input: string) {
  const match = normalizeWhitespace(input).match(/^(\d{4}-\d{2}-\d{2})/);
  return match?.[1] || null;
}

function isGenericCmvmTitle(title: string) {
  return CMVM_GENERIC_TITLE_PATTERN.test(normalizeWhitespace(title));
}

/** Corporate forms that appear in Portuguese and EU legal entity names. */
const CMVM_ENTITY_SUFFIX =
  /\b(S\.?A\.?|Lda\.?|L\.?D\.?A\.?|SGPS|S\.?G\.?P\.?S\.?|Unipessoal|SICAV|SCR|SIMFE|Sociedade|Banco|Caixa|Companhia|Seguros|Investimento|Corretora|Financeira|PLC|Limited|Ltd|GmbH|N\.?V\.?|B\.?V\.?)\b/i;

/**
 * Portuguese verbs and nouns that mark a CMVM press-release SENTENCE rather
 * than a party. `divulgou` (disclosed), `proferiu` (issued), `instaurado`
 * (brought against), `aplicou` (applied), `Contraordenaç*` (administrative
 * offence — a section title, not a firm).
 */
const CMVM_SENTENCE_MARKER =
  /\b(divulgou|proferiu|instaurad[oa]s?|aplicad[oa]s?|aplicou|foram|foi|decis(ão|ões)|process[oa]s?|trimestre|comunicado|contraordena|contra-ordena|nos termos|relativo|referente)\b/i;

/**
 * True when a CMVM listing title can stand as a party name.
 *
 * This replaces a two-prefix blocklist (`CMVM divulgou hoje` /
 * `Contraordenações graves e muito graves`). Any other headline shape passed
 * that gate and was written into `firm_individual` verbatim, which is why all
 * 43 CMVM rows in the canonical table are Portuguese headlines rather than
 * firms.
 *
 * Deliberately a POSITIVE test. Enumerating the bad headline shapes is
 * unbounded — the regulator writes new prose every quarter — whereas a party
 * name has a recognisable shape: a corporate suffix, or title-cased words with
 * no sentence verb. Titles that fail fall through to the highlight-based
 * Portuguese patterns below, which extract the party from the decision text.
 */
export function looksLikeCmvmParty(title: string): boolean {
  const value = normalizeWhitespace(title ?? "");
  if (value.length < 7 || value.length > 140) return false;
  if (isGenericCmvmTitle(value)) return false;
  // A title that opens with the regulator's own name is a press-release
  // headline; CMVM is never the party it sanctions. Structural, so it holds for
  // headline shapes nobody has written yet -- "CMVM Aplica Coima à X",
  // "CMVM Informa sobre ...", "CMVM delibera ..." all reached firm_individual
  // in prod because they carried no verb from the marker list below.
  if (/^CMVM\b/i.test(value)) return false;
  if (CMVM_SENTENCE_MARKER.test(value)) return false;
  // Register and disclosure page titles, some of which end in a real issuer's name.
  if (/^(perdas? de qualidade|informa[çc][ãa]o privilegiada|tabela comparativa|composi[çc][ãa]o discriminada|indicadores (mensais|trimestrais|anuais))\b/i.test(value)) return false;
  if (CMVM_ENTITY_SUFFIX.test(value)) return true;

  // Otherwise require title-case shape: at least two capitalised words and no
  // majority-lowercase prose.
  const words = value.split(/\s+/).filter(Boolean);
  if (words.length > 12) return false;
  const capitalised = words.filter((word) => /^[A-ZÀ-Þ]/.test(word));
  return capitalised.length >= 2 && capitalised.length >= words.length / 2;
}

/**
 * Sanction language. A CMVM document is an enforcement action only if it says
 * so: a coima (administrative fine), a contraordenação (administrative offence)
 * or a sanctioning decision.
 */
const CMVM_SANCTION_MARKER =
  /\b(coimas?|contraordena|contra-ordena|decis(ão|ões)\s+sancionat|san(ção|ções)\s+acess|processo\s+de\s+contra)/i;

/**
 * Document classes CMVM publishes that are NOT enforcement actions, even when
 * the word "contraordenação" appears somewhere in their boilerplate: periodic
 * statistics, market reports, and issuer disclosures filed under the SDI.
 */
const CMVM_NON_SANCTION_MARKER =
  /\b(relat(ório|orio)\s+(anual|sobre|de\s+gest)|informa(ção|çoes)\s+privilegiada|demonstra(ções|coes)\s+financeiras|comunicado\s+de\s+mercado|estat(í|i)sticas?|newsletter|consulta\s+p(ú|u)blica|plano\s+de\s+atividades|advert(ê|e)ncia\s+ao\s+p(ú|u)blico)\b/i;

/**
 * True when a CMVM search hit is a genuine enforcement action.
 *
 * The scraper searches for "contraordenacao" and "coima", but CMVM's search
 * returns the whole institutional corpus for those terms — annual reports,
 * climate-disclosure notes, issuer filings. Those were being written to
 * `eu_fines` as enforcement rows, which is why the regulator carried 157 rows
 * of which only 5 had an amount: most were never fines at all.
 *
 * Positive test, deliberately: the qualifying language is a small closed set
 * (a fine, an offence, a sanctioning decision), whereas the set of other
 * documents CMVM publishes is unbounded and grows every quarter. Same reasoning
 * as `looksLikeCmvmParty`.
 */
export function isCmvmSanctionRecord(
  title: string,
  _area: string,
  _highlights: string[] = [],
): boolean {
  const heading = normalizeWhitespace(title ?? "");
  if (!heading) return false;

  // Deliberately TITLE-ONLY. Matching the highlights too was the first attempt
  // and it kept 60 of 157 rows, including register documents like "Perdas de
  // qualidade de sociedade aberta" and "Organismos de investimento coletivo
  // estrangeiros comercializados em Portugal" — those surface in the search
  // because the SEARCH TERM appears somewhere in the indexed body, not because
  // the document is an enforcement action. The title is what the document IS.
  if (!CMVM_SANCTION_MARKER.test(heading)) return false;
  if (CMVM_NON_SANCTION_MARKER.test(heading)) return false;
  return true;
}

function cleanCmvmEntity(input: string) {
  return normalizeWhitespace(
    input
      .replace(/^ao\s+/i, "")
      .replace(/^aos\s+/i, "")
      .replace(/^às\s+/i, "")
      .replace(/^às?\s+/i, "")
      .replace(/\s+\([^)]*\)\s*$/g, "")
      .replace(/[.;,:]+$/g, ""),
  );
}

/** Extractor as stored rows were hashed (including its headline fallback); content-hash identity ONLY. */
export function legacyExtractCmvmFirm(title: string, highlights: string[] = []) {
  const normalizedTitle = normalizeWhitespace(title);
  // Only accept the listing title as a party when it actually looks like one.
  // Otherwise fall through to the Portuguese decision-text patterns below.
  if (looksLikeCmvmParty(normalizedTitle)) {
    return normalizedTitle;
  }

  // "CMVM Aplica Coima à <party>" / "... Coima a <party>" -- the party IS in the
  // headline here, so read it before falling back to the decision text.
  // A trailing role clause ("Accionista Maioritária da Sopragol") describes the
  // party's relationship to a third company and is not part of its name.
  const coimaInTitle = normalizedTitle.match(
    /\bcoima\s+[aà]o?s?\s+(.+)$/i,
  );
  if (coimaInTitle?.[1]) {
    const party = cleanCmvmEntity(
      coimaInTitle[1].replace(
        /\s+(Accionista|Acionista|Sociedade)\s+(Maioritária|Maioritario|Dominante)\b.*$/i,
        "",
      ),
    );
    if (party.length > 3) return party;
  }

  const corpus = highlights.map(stripCmvmHtml).join(" ");
  const patterns = [
    /\bInstaurado ao\s+(.+?)(?=\s+por Factos|\s+-\s+€|$)/i,
    /\binstaurado a\s+(.+?)(?=\s+por Factos|\s+-\s+€|$)/i,
    /\bFoi aplicada(?:\s+a)?(?:\s+cada um dos [^,]+)?\s+coima[^.]*\s+a\s+(.+?)(?=\.|,|$)/i,
    /\bForam aplicadas[^.]*\s+a\s+(.+?)(?=\.|,|$)/i,
  ];

  for (const pattern of patterns) {
    const match = corpus.match(pattern);
    if (match?.[1]) {
      const candidate = cleanCmvmEntity(match[1]);
      if (candidate) {
        return candidate;
      }
    }
  }

  const lines = corpus
    .split(/\n|(?<=\.)\s+/)
    .map((line) => normalizeWhitespace(line))
    .filter(Boolean);

  for (const line of lines) {
    if (
      line.length < 5
      || /\bcoima|contraordena|decisão|divulgação|anonimato|pdf|kb|não|sim\b/i.test(line)
      || CMVM_CATEGORY_LABELS.some((label) => line.toLowerCase() === label.toLowerCase())
    ) {
      continue;
    }

    if (/[A-ZÀ-Ý]/.test(line[0] || "")) {
      return cleanCmvmEntity(line);
    }
  }

  return normalizedTitle;
}

/**
 * Party named by a CMVM document, or null. Unlike the legacy extractor this never
 * falls back to the document headline: a row with no readable party is not
 * published (the repair script retires the legacy headline rows).
 */
export function extractCmvmParty(title: string, highlights: string[] = []): string | null {
  const normalizedTitle = normalizeWhitespace(title);
  const legacy = legacyExtractCmvmFirm(title, highlights);
  if (legacy === normalizedTitle && !looksLikeCmvmParty(normalizedTitle)) {
    // The headline carries the party after "Instaurado ao ..." in formal decision titles.
    const inTitle = normalizedTitle.match(/\binstaurado\s+(?:ao|a|\u00e0)\s+(.+?)(?=\s+por\s+|\s+-\s+\u20ac|$)/i)?.[1];
    const party = inTitle ? closeAbbreviation(cleanEntityName(cleanCmvmEntity(inTitle))) : "";
    return party && assessEntityName(party).ok ? party : null;
  }
  const candidate = cleanEntityName(legacy);
  if (!candidate || candidate.split(/\s+/).length > 14) return null;
  const closed = closeAbbreviation(candidate);
  return assessEntityName(closed).ok ? closed : null;
}

/** The name cleaners strip a trailing full stop, which truncates "S.A." / "S.p.A." to "S.A". */
function closeAbbreviation(name: string): string {
  return /\b(?:S\.A|S\.p\.A|L\.d\.a|S\.r\.l|N\.V|B\.V)$/i.test(name) ? `${name}.` : name;
}

export function extractCmvmFirm(title: string, highlights: string[] = []) {
  return extractCmvmParty(title, highlights);
}

export function parseCmvmAmount(text: string) {
  const normalized = normalizeWhitespace(text).replace(
    /(\d[\d.,\s]*)\s+euros?\b/gi,
    "€$1",
  );

  return parseLargestAmountFromText(normalized, {
    currency: "EUR",
    symbols: ["€"],
    keywords: ["coima", "coimas", "multa", "sanção", "sanções"],
  });
}

function categorizeCmvmRecord(text: string) {
  const normalized = stripCmvmHtml(text).toLowerCase();
  const categories: string[] = [];

  if (
    normalized.includes("branqueamento de capitais")
    || normalized.includes("financiamento do terrorismo")
    || normalized.includes("money laundering")
  ) {
    categories.push("AML");
  }
  if (
    normalized.includes("difusão de informação")
    || normalized.includes("divulgação")
    || normalized.includes("informação")
  ) {
    categories.push("DISCLOSURE");
  }
  if (
    normalized.includes("intermediários financeiros")
    || normalized.includes("investimento colectivo")
    || normalized.includes("investimento coletivo")
    || normalized.includes("mercado")
  ) {
    categories.push("MARKETS_SUPERVISION");
  }
  if (
    normalized.includes("auditores")
    || normalized.includes("dever de documentação")
    || normalized.includes("ceticismo profissional")
  ) {
    categories.push("GOVERNANCE");
  }

  return categories.length > 0 ? [...new Set(categories)] : ["MARKETS_SUPERVISION"];
}

export function parseCmvmElasticResponse(
  json: CmvmElasticResponse,
): CmvmSearchResult[] {
  const list = json.data?.Results?.List || [];
  const entries = new Map<string, CmvmSearchResult>();

  for (const item of list) {
    const encrypted = normalizeWhitespace(item.Encrypted || "");
    const title = normalizeWhitespace(item.Titulo || "");
    const dateIssued = parseCmvmIsoDate(item.DataPublicacao || "");
    if (!encrypted || !title || !dateIssued) {
      continue;
    }

    const highlights = (item.Highlight?.Textos?.List || [])
      .map((entry) => stripCmvmHtml(entry))
      .filter(Boolean);

    entries.set(encrypted, {
      title,
      dateIssued,
      area: normalizeWhitespace(item.Ambito || ""),
      encrypted,
      highlights,
      sourceUrl: `${CMVM_CONTENT_URL}${encrypted}`,
    });
  }

  return [...entries.values()];
}

/** What one browser session brought back, and whether it gave up before the last page. */
export interface CmvmWorkerRun {
  stdout: string;
  stoppedEarly: boolean;
}

async function runCmvmWorker(query: string, limit: number | null): Promise<CmvmWorkerRun> {
  const browserScript = `
    const puppeteer = require("puppeteer");
    const portalUrl = ${JSON.stringify(CMVM_PORTAL_URL)};
    const userAgent = ${JSON.stringify(CMVM_USER_AGENT)};
    const query = process.argv[1];
    const limit = process.argv[2] ? Number.parseInt(process.argv[2], 10) : null;
    const maxPages = ${CMVM_MAX_PAGES};

    async function waitForElasticResponse(page) {
      const response = await page.waitForResponse(
        (candidate) => candidate.url().includes("DataActionGetElastic"),
        { timeout: ${CMVM_RESPONSE_TIMEOUT_MS} },
      );
      return response.text();
    }

    async function submitSearch(page, searchQuery) {
      await page.focus("#b2-Search");
      await page.keyboard.down("Control");
      await page.keyboard.press("A");
      await page.keyboard.up("Control");
      await page.keyboard.press("Backspace");
      await page.keyboard.type(searchQuery);

      for (let attempt = 1; attempt <= 3; attempt += 1) {
        const responseTextPromise = waitForElasticResponse(page);
        await page.keyboard.press("Enter");
        try {
          const responseText = await responseTextPromise;
          await new Promise((resolve) => setTimeout(resolve, 800));
          return responseText;
        } catch (error) {
          if (attempt === 3) throw error;
          await new Promise((resolve) => setTimeout(resolve, 3000 * attempt));
          await page.focus("#b2-Search");
          // A stalled Elastic call leaves the search box unsubmitted; clear and retype.
          await page.keyboard.down("Control");
          await page.keyboard.press("A");
          await page.keyboard.up("Control");
          await page.keyboard.press("Backspace");
          await page.keyboard.type(searchQuery);
        }
      }

      throw new Error("CMVM search did not return a response");
    }

    async function advancePage(page) {
      const canAdvance = await page.evaluate(() => {
        const nextButton = document.querySelector(
          '#b2-b13-PaginationContainer button[aria-label*="seguinte"]',
        );
        return Boolean(nextButton && !nextButton.disabled && nextButton.getAttribute("aria-disabled") !== "true");
      });
      if (!canAdvance) return null;

      const responseTextPromise = waitForElasticResponse(page);
      await page.evaluate(() => {
        const nextButton = document.querySelector(
          '#b2-b13-PaginationContainer button[aria-label*="seguinte"]',
        );
        if (nextButton && !nextButton.disabled) {
          nextButton.click();
        }
      });
      const responseText = await responseTextPromise;
      await new Promise((resolve) => setTimeout(resolve, 800));
      return responseText;
    }

    (async () => {
      const browser = await puppeteer.launch({
        headless: true,
        args: [
          "--no-sandbox",
          "--disable-setuid-sandbox",
          "--disable-dev-shm-usage",
          "--disable-gpu",
        ],
      });

      try {
        const page = await browser.newPage();
        await page.setUserAgent(userAgent);
        await page.setExtraHTTPHeaders({ "accept-language": "pt-PT,pt;q=0.9,en;q=0.8" });
        await page.goto(portalUrl, { waitUntil: "domcontentloaded", timeout: ${CMVM_NAVIGATION_TIMEOUT_MS} });
        await page.waitForSelector("#b2-Search", { visible: true, timeout: ${CMVM_RESPONSE_TIMEOUT_MS} });
        await new Promise((resolve) => setTimeout(resolve, 2000));

        // Stream one JSON-encoded payload per line so a later timeout or kill
        // still leaves the parent every page fetched so far (newest first).
        let pages = 0;
        process.stdout.write(JSON.stringify(await submitSearch(page, query)) + "\\n");
        pages += 1;

        while (pages < maxPages) {
          if (limit && pages * 10 >= limit) {
            break;
          }
          let nextPayload = null;
          try {
            nextPayload = await advancePage(page);
          } catch (error) {
            console.error(${JSON.stringify(CMVM_STOPPED_EARLY)} + " after " + pages + " page(s): " + (error && error.message));
            break;
          }
          if (!nextPayload) break;
          process.stdout.write(JSON.stringify(nextPayload) + "\\n");
          pages += 1;
        }
      } finally {
        await browser.close();
      }
    })().catch((error) => {
      console.error(error);
      process.exit(1);
    });
  `;

  const args = ["-e", browserScript, query];
  if (limit) {
    args.push(String(limit));
  }

  try {
    const { stdout, stderr } = await execFileAsync(process.execPath, args, {
      cwd: process.cwd(),
      maxBuffer: 20 * 1024 * 1024,
      timeout: CMVM_PROCESS_TIMEOUT_MS,
      killSignal: "SIGTERM",
    });
    if (stderr.trim()) console.warn(`⚠️ "${query}": ${stderr.trim().split("\n")[0]}`);
    return { stdout, stoppedEarly: stderr.includes(CMVM_STOPPED_EARLY) };
  } catch (error) {
    // The worker streams pages as it goes; keep whatever arrived before the
    // timeout instead of discarding the run.
    const partial = (error as { stdout?: string | Buffer }).stdout?.toString() ?? "";
    if (!partial.trim()) throw error;
    console.warn(
      `⚠️ CMVM browser worker ended early (${error instanceof Error ? error.message.split("\n")[0] : String(error)}); using the pages already fetched.`,
    );
    // Already spent the whole time budget, so it is not repeated.
    return { stdout: partial, stoppedEarly: false };
  }
}

/**
 * Every page of one search. The CMVM's search sometimes stalls after the first page. That used to end
 * the search without a word, so a run read 20 documents where a healthy one reads over 100. A stalled
 * search is now repeated once in a fresh session, and the pages from both are kept.
 */
export async function collectCmvmSearchResults(
  query: string,
  limit: number | null,
  worker: (query: string, limit: number | null) => Promise<CmvmWorkerRun> = runCmvmWorker,
) {
  const first = await worker(query, limit);
  let stdout = first.stdout;
  if (first.stoppedEarly) {
    console.warn(`   Repeating the search for "${query}" once`);
    try {
      stdout += `\n${(await worker(query, limit)).stdout}`;
    } catch (error) {
      console.warn(`⚠️ The repeat also failed (${error instanceof Error ? error.message.split("\n")[0] : String(error)}); using the pages already fetched.`);
    }
  }

  const payloads = stdout
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .flatMap((line) => {
      try {
        return [JSON.parse(line) as string];
      } catch {
        return []; // truncated final line from a killed worker
      }
    });
  const entries = new Map<string, CmvmSearchResult>();
  for (const payloadText of payloads) {
    const parsed = parseCmvmElasticResponse(
      JSON.parse(payloadText) as CmvmElasticResponse,
    );
    for (const entry of parsed) {
      entries.set(entry.encrypted, entry);
      if (limit && entries.size >= limit) {
        return [...entries.values()];
      }
    }
  }

  return [...entries.values()];
}

export async function loadCmvmLiveRecords() {
  const flags = getCliFlags();
  const limit = flags.limit && flags.limit > 0 ? flags.limit : null;
  const entries = new Map<string, CmvmSearchResult>();

  for (const query of CMVM_QUERIES) {
    const results = await collectCmvmSearchResults(query, limit);
    for (const result of results) {
      entries.set(result.encrypted, result);
      if (limit && entries.size >= limit) {
        break;
      }
    }
    if (limit && entries.size >= limit) {
      break;
    }
  }

  const all = [...entries.values()];
  const sanctions = all.filter((entry) =>
    isCmvmSanctionRecord(entry.title, entry.area, entry.highlights),
  );
  const dropped = all.length - sanctions.length;
  if (dropped > 0) {
    console.log(
      `   Filtered out ${dropped} non-sanction document(s); ${sanctions.length} enforcement action(s) remain`,
    );
  }

  const named = sanctions.flatMap((entry) => {
    const party = extractCmvmParty(entry.title, entry.highlights);
    return party === null ? [] : [{ entry, party }];
  });
  if (named.length < sanctions.length) {
    console.log(`   Dropped ${sanctions.length - named.length} sanction document(s) with no readable party (no headline fallback)`);
  }

  return named.map(({ entry, party }) => {
    const summary = entry.highlights[0] || entry.title;
    const textCorpus = `${entry.title} ${entry.area} ${entry.highlights.join(" ")}`;

    return buildEuFineRecord({
      regulator: "CMVM",
      regulatorFullName: "Comissão do Mercado de Valores Mobiliários",
      countryCode: "PT",
      countryName: "Portugal",
      firmIndividual: party,
      identityFirm: legacyExtractCmvmFirm(entry.title, entry.highlights),
      firmCategory: isGenericCmvmTitle(entry.title) ? "Anonymous Decision Bulletin" : "Financial Entity",
      amount: parseCmvmAmount(textCorpus),
      legacyAmountIdentity: legacyIdentity(() => parseCmvmAmount(textCorpus)),
      currency: "EUR",
      dateIssued: entry.dateIssued,
      breachType: entry.title,
      breachCategories: categorizeCmvmRecord(textCorpus),
      summary,
      finalNoticeUrl: entry.sourceUrl,
      sourceUrl: entry.sourceUrl,
      rawPayload: entry,
    });
  });
}

const CMVM_DUTIES: Record<CmvmReviewedDecision["duties"], { breach: string; text: string; categories: string[] }> = {
  aml: {
    breach: "Anti-money laundering duties",
    text: "breaching duties to prevent money laundering and terrorist financing",
    categories: ["AML"],
  },
  "aml-audit": {
    breach: "Anti-money laundering and auditor duties",
    text: "breaching auditor duties and duties to prevent money laundering and terrorist financing",
    categories: ["AML", "GOVERNANCE"],
  },
  intermediary: {
    breach: "Financial intermediary duties",
    text: "breaching the duties of a financial intermediary",
    categories: ["MARKETS_SUPERVISION"],
  },
};

/** Approved register decisions, as records. No network: the list is checked in. */
export function buildCmvmReviewedRecords() {
  return CMVM_REVIEWED_DECISIONS.map((decision) => {
    const duties = CMVM_DUTIES[decision.duties];
    const action = decision.amountEur === null
      ? `The CMVM reprimanded ${decision.party}`
      : `The CMVM fined ${decision.party} €${decision.amountEur.toLocaleString("en-GB")}`;
    return buildEuFineRecord({
      regulator: "CMVM",
      regulatorFullName: "Comissão do Mercado de Valores Mobiliários",
      countryCode: "PT",
      countryName: "Portugal",
      firmIndividual: decision.party,
      firmCategory: "Financial Entity",
      amount: decision.amountEur,
      currency: "EUR",
      dateIssued: decision.decisionDate,
      breachType: duties.breach,
      breachCategories: duties.categories,
      summary: `${action} for ${duties.text} (case ${decision.proceeding}).`,
      finalNoticeUrl: decision.decisionUrl,
      sourceUrl: CMVM_REGISTER_URL,
      dedupeKey: `cmvm-register:${decision.proceeding}`,
      rawPayload: { ...decision, register: "CMVM decisions register", reviewedAt: "2026-12-26" },
    });
  });
}

/** Register offence wording, in English. Anti-money laundering is read first: auditors can breach both. */
function cmvmDuty(issue: string): { breach: string; text: string; categories: string[] } {
  const aml = /branqueamento de capitais/i.test(issue);
  if (/auditores/i.test(issue)) return aml ? CMVM_DUTIES["aml-audit"] : { breach: "Auditor duties", text: "breaching auditor duties", categories: ["GOVERNANCE"] };
  if (aml) return CMVM_DUTIES.aml;
  if (/interm[eé]dia[cç][aã]o financeira n[aã]o autorizada/i.test(issue)) return { breach: "Financial intermediation without authorisation", text: "providing financial intermediation without authorisation", categories: ["LICENSING"] };
  if (/intermedi[aá]rios financeiros/i.test(issue)) return CMVM_DUTIES.intermediary;
  if (/organismos de investimento cole/i.test(issue)) return { breach: "Investment fund duties", text: "breaching investment fund rules", categories: ["MARKETS_SUPERVISION"] };
  if (/difus[aã]o d[ea] informa/i.test(issue)) return { breach: "Disclosure of information", text: "breaching rules on disclosing information", categories: ["DISCLOSURE"] };
  if (/mercado/i.test(issue)) return { breach: "Market integrity and transparency", text: "breaching market integrity and transparency rules", categories: ["MARKETS_SUPERVISION"] };
  return { breach: "Serious securities offence", text: "a serious or very serious securities offence", categories: ["MARKETS_SUPERVISION"] };
}

/**
 * Decisions the register publishes without a name. A fine that is suspended or challenged in court is
 * described in full but carries no amount, so it never counts as money paid. Only the case number and
 * date decide which stored row a decision belongs to, so a later correction updates it in place.
 */
export function buildCmvmUnnamedRecords(decisions: CmvmUnnamedDecision[]) {
  return decisions.map((decision) => {
    // "Unnamed party (CMVM-12-2025)". The site ignores a link's ?GUID= when it looks for copies of a case,
    // so without the case number 21 separate same-day decisions would be merged away.
    const party = unnamedParty(`CMVM-${decision.proceeding.replace("/", "-")}`);
    const duty = cmvmDuty(decision.issue);
    const action = decision.imposedEur === null
      ? "The CMVM reprimanded an unnamed party"
      : `The CMVM fined an unnamed party €${decision.imposedEur.toLocaleString("en-GB")}`;
    const notes = [
      decision.suspended === "fully" ? " The whole fine is suspended." : decision.suspended === "partly" ? " The fine is partly suspended." : "",
      decision.challenged ? " The decision was challenged in court." : "",
    ].join("");
    return buildEuFineRecord({
      regulator: "CMVM",
      regulatorFullName: "Comissão do Mercado de Valores Mobiliários",
      countryCode: "PT",
      countryName: "Portugal",
      firmIndividual: party.name,
      identityFirm: unnamedParty("CMVM").name,
      firmCategory: party.category,
      amount: decision.suspended === "no" && !decision.challenged ? decision.imposedEur : null,
      legacyAmountIdentity: null,
      currency: "EUR",
      dateIssued: decision.decisionDate,
      breachType: duty.breach,
      breachCategories: duty.categories,
      summary: `${action} for ${duty.text} (case ${decision.proceeding}).${notes}`,
      finalNoticeUrl: decision.decisionUrl ?? CMVM_REGISTER_URL,
      identityFinalNoticeUrl: null,
      sourceUrl: CMVM_REGISTER_URL,
      dedupeKey: `cmvm-register:${decision.proceeding}`,
      rawPayload: { ...decision, register: "CMVM decisions register" },
    });
  });
}

/**
 * The register is the CMVM's own full list of decisions, so it must be read or the run fails. The site
 * search only adds older named cases; when it is down the run says so and carries on.
 */
export async function loadCmvmRecords(
  readRegister: typeof loadCmvmRegister = loadCmvmRegister,
  readSearch: typeof loadCmvmLiveRecords = loadCmvmLiveRecords,
) {
  const register = await readRegister();
  const known = new Set(CMVM_REVIEWED_DECISIONS.map((decision) => decision.proceeding));
  const toReview = register.named.filter((decision) => !known.has(decision.proceeding));
  console.log(`   Register: ${register.decisions.length} unnamed decision(s), ${register.held} held`);
  if (toReview.length > 0) {
    recordRunWarning(`CMVM register names ${toReview.length} decision(s) not yet reviewed: ${toReview.map((d) => d.proceeding).join(", ")}`);
  }
  let searched: Awaited<ReturnType<typeof loadCmvmLiveRecords>> = [];
  try {
    searched = await readSearch();
  } catch (error) {
    recordRunWarning(`CMVM website search failed, so older named cases were not refreshed (${error instanceof Error ? error.message.split("\n")[0].slice(0, 120) : String(error)})`);
  }
  return [...searched, ...buildCmvmReviewedRecords(), ...buildCmvmUnnamedRecords(register.decisions)];
}

export async function main() {
  await runScraper({
    name: "🇵🇹 CMVM Sanctions Search Scraper",
    liveLoader: () => loadCmvmRecords(),
    testLoader: () => loadCmvmRecords(),
    // The browser worker has its own bounded retry and process timeout. An
    // additional runner retry only repeats a multi-minute browser hang.
    retryOnTransientFailure: false,
    // The register held 99 unnamed decisions in December 2026. Far fewer means it was not read properly.
    // The checked-in decisions are always present, so they are added on top of the minimum.
    qualityContract: { minimumPreparedRecords: 70 + CMVM_REVIEWED_DECISIONS.length, preparedBatchScope: 'incremental' },
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((error) => {
    console.error("❌ CMVM scraper failed:", error);
    process.exit(1);
  });
}

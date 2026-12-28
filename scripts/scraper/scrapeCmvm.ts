import "dotenv/config";
import { fileURLToPath } from "node:url";
import type postgres from "postgres";
import {
  buildEuFineRecord,
  type DbReadyRecord,
  normalizeWhitespace,
} from "./lib/euFineHelpers.js";
import { buildCmvmRegisterRecords, cmvmProceedings, parseCmvmRegister } from "./lib/cmvmRegister.js";
import { loadCmvmRegisterHtml } from "./reviewCmvmDecisions.js";
import { runScraper } from "./lib/runScraper.js";
import { assessEntityName, cleanEntityName } from "./lib/entityName.js";
import {
  CMVM_REGISTER_URL,
  CMVM_REVIEWED_DECISIONS,
  type CmvmReviewedDecision,
} from "./data/cmvmReviewedDecisions.js";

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

function stripCmvmHtml(input: string) {
  return normalizeWhitespace(
    input
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/gi, " ")
      .replace(/&amp;/gi, "&")
      .replace(/\s+/g, " "),
  );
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
export function buildCmvmReviewedRecords(decisions = CMVM_REVIEWED_DECISIONS) {
  return decisions.map((decision) => {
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

/** Records from the register page, under the identity of the ten cases stored before it was read automatically. */
export function cmvmRecordsFrom(html: string) {
  const listed = cmvmProceedings(html);
  const cases = parseCmvmRegister(html);
  const records = buildCmvmRegisterRecords(cases, CMVM_REGISTER_URL);
  CMVM_REVIEWED_DECISIONS.forEach((decision, n) => {
    const at = cases.findIndex((item) => item.proceeding === decision.proceeding && item.date === decision.decisionDate);
    if (at >= 0) records[at].contentHash = buildCmvmReviewedRecords()[n].contentHash;
  });
  // Reviewed cases that have since left the register are kept. One still on it is shown only as it reads now.
  return { listed, records: [...records, ...buildCmvmReviewedRecords(CMVM_REVIEWED_DECISIONS.filter((item) => !listed.has(item.proceeding)))] };
}

let onRegister = new Set<string>();
async function loadCmvmRecords() {
  const { listed, records } = cmvmRecordsFrom(await loadCmvmRegisterHtml());
  onRegister = listed;
  return records;
}

const WITHDRAWN = "The CMVM's register still lists this case, but no longer shows this sanction for this party.";

/** Stored sanctions the register has taken back, for example because a court cleared the party. */
export function withdrawnCmvmRows(stored: Array<{ id: string; hash: string; proceeding: string | null }>, current: Set<string>, listed: Set<string>) {
  return stored.filter((row) => row.proceeding !== null && listed.has(row.proceeding) && !current.has(row.hash)).map((row) => row.id);
}

/** Hides withdrawn sanctions, and shows one again if the register brings it back. */
async function hideWithdrawn(sql: postgres.Sql, records: DbReadyRecord[]) {
  const rows = await sql<{ id: string; hash: string; proceeding: string | null }[]>`
    SELECT id::text AS id, content_hash AS hash, raw_payload->>'proceeding' AS proceeding FROM eu_fines WHERE regulator = 'CMVM' AND source_url = ${CMVM_REGISTER_URL}`;
  const current = new Set(records.map((record) => record.contentHash));
  const gone = withdrawnCmvmRows(rows, current, onRegister);
  if (gone.length) console.log(`🙈 ${gone.length} stored sanction(s) no longer on the register are hidden`);
  await sql`INSERT INTO regulatory_case_suppressions (source_row_id, regulator, reason, reviewed_at)
    SELECT id, 'CMVM', ${WITHDRAWN}, now() FROM unnest(${gone}::text[]) AS id
    WHERE NOT EXISTS (SELECT 1 FROM regulatory_case_suppressions s WHERE s.source_row_id = id)`;
  const back = rows.filter((row) => current.has(row.hash)).map((row) => row.id);
  await sql`DELETE FROM regulatory_case_suppressions WHERE regulator = 'CMVM' AND reason = ${WITHDRAWN} AND source_row_id = ANY(${back})`;
}

export async function main() {
  await runScraper({
    name: "🇵🇹 CMVM Decisions Register Scraper",
    liveLoader: loadCmvmRecords,
    testLoader: loadCmvmRecords,
    // The register held about 130 cases in December 2026. Far fewer means the page did not load fully.
    qualityContract: { minimumPreparedRecords: 90, preparedBatchScope: 'incremental' },
    matchStored: hideWithdrawn,
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((error) => {
    console.error("❌ CMVM scraper failed:", error);
    process.exit(1);
  });
}

#!/usr/bin/env npx tsx
/**
 * The evidence shown inside Research articles: cases with their official notices, how each month
 * compares, how penalties were spread by size, and what drives each country score.
 * Read-only. Without a database (or with a near-empty one, as in tests) the committed file stays.
 *
 *   npx tsx scripts/generate-article-evidence.ts [--write]
 */
import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import "dotenv/config";
import { resolveConnectionString } from "../server/db.js";
import { COUNTRIES, countrySlug, getCountryByIso2 } from "../src/data/countries.js";
import { buildCountryRiskV3PublicExplanation, countryRiskV3BandLabel } from "../src/data/countryRiskV3Presentation.js";
import { buildCountryHubView } from "../src/data/countryView.js";
import { getFatfStatus } from "../src/data/fatfStatus.js";
import { CYBER_OPERATIONAL_RESILIENCE_ALIASES } from "../src/data/enforcementConcepts.js";
import { BLOG_REGULATOR_CODES, PUBLIC_REGULATOR_CODES, REGULATOR_COVERAGE } from "../src/data/regulatorCoverage.js";
import { THEME_GROUPS } from "../src/data/themeGroups.js";
import type { ArticleCase, ArticleCountry, ArticleEvidence, ArticleMonth } from "../src/data/articleEvidenceTypes.js";
import { COUNTRY_STUDIES } from "../src/data/articleTemplates.js";
import { buildFcaFineCasePath } from "../src/utils/fcaFineCasePath.js";
import { displayPartyName } from "../src/utils/firmName.js";
import { bankGroup, isInsurance, isPerson } from "./generate-fca-chart-data.js";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "src", "data", "articleEvidence.ts");
const MIN_ROWS = 10_000;
const FIRST_MONTH = "2025-07";
const CASES = 6;
export const PENALTY_BANDS = ["Under £100k", "£100k to £1m", "£1m to £10m", "£10m and over"] as const;

export interface EvidenceRow {
  id: string; firm: string; category: string | null; type: string | null; regulator: string; date: string;
  amount: number | null; original: number | null; currency: string | null; themes: string[]; notice: string | null; cyber: boolean;
}

const SYMBOLS: Record<string, string> = { GBP: "£", EUR: "€", USD: "$" };
/** £13.0m, €45m, HK$ and others by their code. */
export function money(value: number, currency: string): string {
  const mark = SYMBOLS[currency] ?? `${currency} `;
  const short = (size: number, unit: string) => `${mark}${(value / size).toFixed(value / size >= 100 ? 0 : 1).replace(/\.0$/, "")}${unit}`;
  if (value >= 999_500_000) return short(1e9, "bn");
  if (value >= 999_500) return short(1e6, "m");
  return `${mark}${Math.round(value).toLocaleString("en-GB")}`;
}

/** Links that open nothing about the case. */
const DEAD_LINK = /ws\.spk\.gov\.tr\/help|\/404$|bafin\.de\/.*meldung_21(?:0721_jpmorgan|1229_deutsche)/;
/** Registers and open-data pages: real sources, but one page for many cases. */
const REGISTER = /dados\.cvm\.gov\.br|dadosabertos\.bcb|apps\.occ\.gov\/EASearch|gfsc\.gg\/commission\/enforcement\/public-statements/;

/** Page furniture saved with a name: "Aktuelles & Presse - flatexDEGIRO SE", "Frank Breuer 2026". */
const NAME_NOISE = /^aktuelles & presse - |^notice of decision \d{4}: | \((?:mr|mrs|ms|dr) [^)]*\)\.?$| (?:19|20)\d{2}$/i;
const NOT_A_NAME = /^unnamed|\b(?:launches|affirms|reprimands?|fines|charges)\b|^netherlands b\.v\.$/i;

const SHORT_WORDS = new Set(["and", "cem", "corp", "co", "de", "e", "ege", "en", "la", "ltd", "ltda", "mac", "motor", "of", "y"]);
const JOINERS = new Set(["and", "de", "e", "en", "of", "y"]);

/** Names a register prints in capitals, in ordinary case. Initials such as UBS or S.A. stay as they are. */
export function ordinaryCase(name: string): string {
  if (name !== name.toUpperCase() || !name.includes(" ")) return name;
  const locale = /[İĞŞ]/.test(name) ? "tr" : "en";
  return name.split(" ").map((word, index) => {
    const bare = word.toLocaleLowerCase(locale).replace(/[^\p{L}]/gu, "");
    if (/[0-9&]|\p{L}\.\p{L}/u.test(word) || (bare.length <= 3 && !SHORT_WORDS.has(bare)) || bare === "sofom" || bare === "paymentsmb") return word;
    if (index && JOINERS.has(bare)) return word.toLocaleLowerCase(locale);
    return word.toLocaleLowerCase(locale).replace(/\p{L}/u, (letter) => letter.toLocaleUpperCase(locale));
  }).join(" ");
}

/** A notice against several firms lists them all. Keep the group's name or the first firm, never drop the case. */
export function shortParty(name: string): string {
  if (name.length <= 90) return name;
  const group = name.match(/\(together (?:the )?([^"“”()]+?)\s*["“(]/)?.[1];
  if (group) return group;
  const first = name.split(/,\s|;\s|\s&\s|\s(?:and|y|e)\s/)[0].trim();
  return first.length >= 6 && first.length <= 80 && /^\p{Lu}/u.test(first) ? `${first} and others` : name;
}

/** Our search reads "cyber" as a subject, and does not know "and others". */
const searchName = (name: string) => name.replace(/ and others$/, "").replace(/^Cyber (?=Quote\b)/, "");

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function toCase(row: EvidenceRow): ArticleCase | null {
  const party = displayPartyName(row.firm, row.category, row.type);
  const name = ordinaryCase(shortParty(party.name.replace(NAME_NOISE, "").trim()));
  // Headlines, cut-off names and names an English reader cannot read do not work as a case name.
  if (party.fromHeadline || name.length < 4 || name.length > 90 || NOT_A_NAME.test(name) || !/[a-z]{2}/i.test(name)) return null;
  const amount = row.amount ?? 0;
  const link = row.notice && /^https?:/.test(row.notice) && !DEAD_LINK.test(row.notice) ? row.notice : "";
  const own = row.original && row.currency ? money(row.original, row.currency) : amount ? money(amount, "GBP") : "";
  return {
    name, regulator: row.regulator, date: row.date, gbp: Math.round(amount), penalty: amount > 0 ? own : "",
    href: row.regulator === "FCA" && amount > 0 && UUID.test(row.id) // older ids have no page of their own
      ? buildFcaFineCasePath({ year: Number(row.date.slice(0, 4)), firm: row.firm, caseId: row.id })
      : `/search?q=${encodeURIComponent(searchName(name))}&regulator=${encodeURIComponent(row.regulator)}`,
    // OCC links carry another bank's name as their search, so point at the search page itself.
    notice: link.includes("apps.occ.gov/EASearch") ? "https://apps.occ.gov/EASearch" : link,
    ...(REGISTER.test(link) ? { register: true } : {}),
  };
}

function pick(rows: EvidenceRow[], limit = CASES): ArticleCase[] {
  const seen = new Set<string>();
  const ordered = [...rows].sort((a, b) => (b.amount ?? 0) - (a.amount ?? 0) || b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
  const cases: ArticleCase[] = [];
  for (const row of ordered) {
    const item = toCase(row);
    if (!item) continue;
    // The same case is sometimes stored twice: under two spellings of a name, or once per notice.
    const keys = [`${item.name.toLowerCase()}|${item.date.slice(0, 7)}`, `${item.date}|${item.gbp}|${item.notice}`].map((key) => `${item.regulator}|${key}`);
    if (keys.some((key) => seen.has(key))) continue;
    keys.forEach((key) => seen.add(key));
    cases.push(item);
    if (cases.length === limit) break;
  }
  return cases;
}

const top = (counts: Map<string, number>, limit: number) =>
  [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, limit);
const tally = (values: string[]) => values.reduce((map, value) => map.set(value, (map.get(value) ?? 0) + 1), new Map<string, number>());

const groupOf = (row: EvidenceRow) => THEME_GROUPS.filter((group) => row.themes.some((theme) => (group.categories as readonly string[]).includes(theme)));

export function buildMonth(rows: EvidenceRow[], month: string): ArticleMonth {
  const inMonth = rows.filter((row) => row.date.startsWith(month));
  const priced = inMonth.filter((row) => (row.amount ?? 0) > 0);
  const bands = [0, 0, 0, 0];
  for (const { amount } of priced) bands[amount! < 1e5 ? 0 : amount! < 1e6 ? 1 : amount! < 1e7 ? 2 : 3] += 1;
  return {
    actions: inMonth.length,
    priced: priced.length,
    bands,
    regulators: top(tally(inMonth.map((row) => row.regulator)), 6) as Array<[string, number]>,
    themes: top(tally(inMonth.flatMap((row) => groupOf(row).map((group) => group.label))), 5) as Array<[string, number]>,
    noTheme: inMonth.filter((row) => !groupOf(row).length).length,
    cases: pick(inMonth),
    fca: pick(inMonth.filter((row) => row.regulator === "FCA"), 40),
  };
}

export function buildCountry(iso2: string): ArticleCountry | null {
  const country = getCountryByIso2(iso2);
  if (!country) return null;
  const { riskV3 } = buildCountryHubView(country);
  if (riskV3.score === null || !riskV3.band) return null;
  const { pillars, minimumNote } = buildCountryRiskV3PublicExplanation(riskV3);
  return {
    name: country.name, slug: countrySlug(country), score: riskV3.score, band: countryRiskV3BandLabel(riskV3.band),
    drivers: pillars.filter((pillar) => pillar.score !== null).map((pillar) => ({
      label: pillar.label, score: pillar.score!, weight: Math.round(pillar.appliedWeight * (pillar.appliedWeight <= 1 ? 100 : 1)), points: pillar.contribution ?? 0,
    })),
    fatf: getFatfStatus(iso2)?.listing ?? null,
    minimum: minimumNote,
  };
}

export interface RecordCount { code: string; count: number; first: number; last: number }

export function buildArticleEvidence(rows: EvidenceRow[], today: string, counts: RecordCount[] = []): ArticleEvidence {
  const fca = rows.filter((row) => row.regulator === "FCA" && (row.amount ?? 0) > 0);
  const since = `${Number(today.slice(0, 4)) - 1}-01-01`;
  const recent = rows.filter((row) => row.date >= since);
  const has = (theme: string) => (row: EvidenceRow) => row.themes.includes(theme);
  const customers = THEME_GROUPS.find((group) => group.key === "customers")!.categories as readonly string[];
  const months: string[] = [];
  for (let month = FIRST_MONTH; month <= today.slice(0, 7);) {
    months.push(month);
    const [year, value] = month.split("-").map(Number);
    month = new Date(Date.UTC(year, value, 1)).toISOString().slice(0, 7);
  }
  const years = [...new Set(fca.map((row) => row.date.slice(0, 4)))].filter((year) => year >= "2013").sort();
  const asFine = (row: EvidenceRow) => ({ firm: row.firm, amount: row.amount!, date: row.date, theme: row.type, themes: row.themes, sector: row.category });
  const isos = [...new Set([...BLOG_REGULATOR_CODES.map((code) => REGULATOR_COVERAGE[code]?.countryCode).filter(Boolean) as string[], ...COUNTRY_STUDIES.flatMap((study) => study.countries)])].sort();
  return {
    updated: today,
    counts: Object.fromEntries([...counts].sort((a, b) => a.code.localeCompare(b.code)).map((row) => [row.code, [row.count, row.first, row.last] as [number, number, number]])),
    regulators: Object.fromEntries(BLOG_REGULATOR_CODES.map((code) => [code, pick(rows.filter((row) => row.regulator === code && (row.amount ?? 0) > 0))])),
    themes: {
      AML: pick(recent.filter(has("AML"))),
      MARKET_ABUSE: pick(recent.filter(has("MARKET_ABUSE"))),
      SANCTIONS: pick(rows.filter((row) => ["OFAC", "OFSI"].includes(row.regulator))),
      CUSTOMERS: pick(recent.filter((row) => row.themes.some((theme) => customers.includes(theme)))),
      CYBER: pick(rows.filter((row) => row.cyber && (row.amount ?? 0) > 0)),
    },
    fca: {
      largest: pick(fca, 20),
      aml: pick(fca.filter(has("AML")), 10),
      banks: pick(fca.filter((row) => !isPerson(row.firm) && bankGroup(row.firm)), 10),
      people: pick(fca.filter((row) => isPerson(row.firm)), 10),
      insurance: pick(fca.filter((row) => isInsurance(asFine(row))), 10),
      conduct: pick(fca.filter((row) => row.date >= "2022-01-01" && row.themes.some((theme) => customers.includes(theme))), 6),
      years: Object.fromEntries(years.map((year) => [year, pick(fca.filter((row) => row.date.startsWith(year)), 8)])),
    },
    months: Object.fromEntries(months.map((month) => [month, buildMonth(rows, month)])),
    countries: Object.fromEntries(isos.map((iso2) => [iso2, buildCountry(iso2)]).filter(([, value]) => value)),
    countryAverage: Number((COUNTRIES.map((country) => buildCountryHubView(country).riskV3).filter((risk) => risk.status === "complete" && risk.score !== null)
      .reduce((sum, risk, _, all) => sum + risk.score! / all.length, 0)).toFixed(1)),
  };
}

/** One line per entry, two levels down: readable in a diff, small in the bundle. */
export function renderArticleEvidence(evidence: ArticleEvidence) {
  const line = (key: string, value: unknown, pad = " ") => `${pad}${JSON.stringify(key)}: ${JSON.stringify(value)},`;
  const body = Object.entries(evidence).map(([key, value]) => typeof value === "object" && value && !Array.isArray(value)
    ? ` ${JSON.stringify(key)}: {\n${Object.entries(value).map(([inner, item]) => line(inner, item, "  ")).join("\n")}\n },`
    : line(key, value)).join("\n");
  return `/** GENERATED from the enforcement record and country ratings by scripts/generate-article-evidence.ts. Do not edit by hand. */\nimport type { ArticleEvidence } from "./articleEvidenceTypes.js";\n\nexport const articleEvidence: ArticleEvidence = {\n${body}\n};\n`;
}

async function loadRows(today: string): Promise<{ rows: EvidenceRow[]; counts: RecordCount[] }> {
  const url = resolveConnectionString();
  if (!url) return { rows: [], counts: [] };
  const sql = postgres(url, { ssl: url.includes("sslmode=") ? { rejectUnauthorized: false } : undefined, max: 1, connect_timeout: 15 });
  const categories = `CASE WHEN jsonb_typeof(breach_categories) = 'string' THEN (breach_categories #>> '{}')::jsonb ELSE breach_categories END`;
  try {
    // The same record the yearly charts count, over every year we hold.
    const counts = [...await sql.unsafe<RecordCount[]>(
      `SELECT regulator AS code, COUNT(*)::int AS count, MIN(EXTRACT(YEAR FROM date_issued)) FILTER (WHERE date_issued >= '1980-01-01')::int AS first, MAX(EXTRACT(YEAR FROM date_issued))::int AS last
       FROM all_regulatory_fines_trusted WHERE regulator = ANY($1) AND date_issued <= $2::date GROUP BY 1`,
      [BLOG_REGULATOR_CODES, today],
    )];
    const rows = [...await sql.unsafe<EvidenceRow[]>(
      `SELECT public_case_id::text AS id, trim(firm_individual) AS firm, firm_category AS category, breach_type AS type, regulator,
         to_char(date_issued, 'YYYY-MM-DD') AS date, trusted_amount_gbp::float8 AS amount, amount_original::float8 AS original, currency,
         COALESCE(${categories}, '[]'::jsonb) AS themes,
         COALESCE(NULLIF(notice_url, ''), NULLIF(source_resolved_url, '')) AS notice,
         (summary ILIKE ANY($3::text[]) OR breach_type ILIKE ANY($3::text[])) AS cyber
       FROM all_regulatory_fines_trusted
       WHERE regulator = ANY($1) AND date_issued <= $2::date AND COALESCE(requires_amount_review, FALSE) = FALSE
         AND (date_issued >= '${FIRST_MONTH}-01' OR trusted_amount_gbp > 0)`,
      [PUBLIC_REGULATOR_CODES, today, CYBER_OPERATIONAL_RESILIENCE_ALIASES.map((alias) => `%${alias}%`)],
    )];
    return { rows, counts };
  } finally {
    await sql.end({ timeout: 5 });
  }
}

async function main() {
  const today = new Date().toISOString().slice(0, 10);
  const { rows, counts } = await loadRows(today).catch((error) => {
    console.warn(`Article evidence: database not available (${error instanceof Error ? error.message : "unknown"}).`);
    return { rows: [] as EvidenceRow[], counts: [] as RecordCount[] };
  });
  if (rows.length < MIN_ROWS) {
    console.log(`Article evidence: ${rows.length} cases available, keeping the committed file.`);
    return;
  }
  const next = renderArticleEvidence(buildArticleEvidence(rows, today, counts));
  const undated = (text: string) => text.replace(/ "updated": "[^"]*",\n/, "");
  const changed = undated(next) !== undated(await readFile(OUT, "utf8").catch(() => ""));
  if (process.argv.includes("--write") && changed) await writeFile(OUT, next, "utf8");
  console.log(`Article evidence: ${rows.length} cases, ${changed ? "changed" : "up to date"}.`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((error) => { console.error("Article evidence failed:", error instanceof Error ? error.message : error); process.exit(1); });
}

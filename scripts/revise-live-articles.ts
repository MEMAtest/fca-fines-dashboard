/**
 * Replaces published articles with a rewritten version, after checking each one against today's record.
 *
 *   npx tsx scripts/revise-live-articles.ts 2026-12-29            check only
 *   npx tsx scripts/revise-live-articles.ts 2026-12-29 --write    check, then update the site's files
 *
 * A batch is a folder in scripts/data/revisions: articles.json (titles and the cases used), one Markdown file
 * per article, and qa.json, which says who compared every claim with the official notices and what was changed.
 * The address and first publication date never change. Nothing is written unless every article passes all 18 checks.
 */
import "dotenv/config";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import pg from "pg";
import { buildPgPoolConfig, resolveConnectionString } from "../server/db.js";
import type { ArticleRevisionManifest, RevisionSource } from "../src/types/articleRevision.js";
import type { EnforcementRecord } from "./lib/articleData.js";
import { buildArticleEvidenceContract } from "./lib/articleEvidenceContract.js";
import { getArticleQualityWordRange, runQualityGate } from "./lib/articleQuality.js";
import {
  contentHashFromMeta, readArticleMetaFromSource, replaceReviewedArticleSourceEntry, sha256, stableJsonHash,
} from "./lib/articleRevisionPublisher.js";
import { isOfficialRegulatorySource } from "./lib/editorialWorkflow.js";

interface CaseSpec {
  regulator: string;
  date: string;
  /** Pattern for the name in our record. */
  name?: string;
  /** The name used in the article. */
  as?: string;
  /** Part of the notice's address, when one party has several records on one day. */
  notice?: string;
  /** The penalty the official notice states, when our record has none or counts it differently. */
  amount?: number;
  currency?: string;
  paid?: boolean;
  /** The record's amount comes from an earlier decision than its date, so the list of cases leaves it out. */
  olderAmount?: boolean;
  /** A record the article was first written from, which has since left our database. */
  fromOriginal?: string;
}
interface Candidate { slug: string; title: string; seoTitle: string; excerpt: string; keywords: string[]; records: CaseSpec[] }

const REGULATORS: Record<string, string> = {
  BDI: "the Bank of Italy", CBI: "the Central Bank of Ireland", CBUAE: "the Central Bank of the UAE", FINCEN: "FinCEN", FMAAT: "Austria's FMA",
  FMANZ: "New Zealand's FMA", FRB: "the Federal Reserve", AMF: "the AMF", CSSF: "the CSSF", DFSA: "the DFSA", DNB: "DNB", FCA: "the FCA", OCC: "the OCC",
  OFAC: "OFAC", OFSI: "OFSI", SEC: "the SEC", SFC: "the SFC", ASIC: "ASIC", BaFin: "BaFin", FINRA: "FINRA",
};
const root = resolve(import.meta.dirname, "..");
const batch = process.argv[2];
const write = process.argv.includes("--write");
if (!/^\d{4}-\d{2}-\d{2}$/.test(batch ?? "")) throw new Error("Give the batch folder, such as 2026-12-29");
const folder = resolve(root, "scripts/data/revisions", batch);
const read = (path: string) => readFileSync(path, "utf8");
const { completedAt, articles } = JSON.parse(read(resolve(folder, "articles.json"))) as { completedAt: string; articles: Candidate[] };
const qaPath = resolve(folder, "qa.json");
if (write && !existsSync(qaPath)) throw new Error("qa.json is missing: have every claim compared with its notice before writing");

const day = (iso: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`));
const list = (items: string[]) => items.length > 1 ? `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}` : items[0]!;

/** The closing note is counted from the records, never typed. */
function aboutTheData(records: EnforcementRecord[]) {
  const contract = buildArticleEvidenceContract(records);
  const names = contract.regulators.map((code) => REGULATORS[code] ?? code);
  const { start, end } = contract.dateWindow;
  const paid = contract.verifiedAmountRecordCount;
  return `This article draws on ${records.length} official records from ${names.length} regulators: ${list(names)}. They are dated ${day(start)} to ${day(end)}. `
    + `${paid === 0 ? "None of them carries a confirmed penalty amount." : `${paid === records.length ? "All" : paid} of them carry a confirmed penalty amount.`} `
    + "The cases were chosen because they fit the subject, so this is not a full list of what these regulators did.";
}

const pool = new pg.Pool({ ...buildPgPoolConfig(resolveConnectionString()!), max: 2 });

async function findRecord(spec: CaseSpec, slug: string): Promise<{ record: EnforcementRecord; source: RevisionSource }> {
  const label = `${slug}: ${spec.regulator} ${spec.as ?? spec.name} ${spec.date}`;
  let rows: Array<Record<string, unknown>>;
  if (spec.fromOriginal) {
    const original = JSON.parse(read(resolve(root, "scripts/data/published", `${slug}.json`))) as { sourceRecords: Array<Record<string, unknown>> };
    rows = original.sourceRecords.filter((row) => String(row.firm_individual).startsWith(spec.fromOriginal!) || row.firm_individual === spec.as);
  } else {
    rows = (await pool.query(
      `SELECT id::text, regulator, firm_individual, COALESCE(NULLIF(amount_original,'NaN'::numeric),0)::float AS amount, COALESCE(currency,'') AS currency,
              COALESCE(NULLIF(amount_gbp,'NaN'::numeric),0)::float AS amount_gbp, date_issued::text, COALESCE(breach_type,'') AS breach_type,
              COALESCE(summary,'') AS summary, COALESCE(notice_url,'') AS notice_url, COALESCE(source_url,'') AS source_url
         FROM all_regulatory_fines_canonical
        WHERE regulator = $1 AND date_issued = $2 AND ($3::text IS NULL OR firm_individual ~ $3) AND ($4::text IS NULL OR notice_url LIKE '%' || $4 || '%')
        ORDER BY amount_original DESC NULLS LAST, id`,
      [spec.regulator, spec.date, spec.name ?? null, spec.notice ?? null],
    )).rows;
  }
  if (spec.paid) rows = rows.filter((row) => Number(row.amount) > 0);
  if (rows.length === 0) throw new Error(`${label}: no record found`);
  if (rows.length > 1) {
    const kept = rows.filter((row) => row.notice_url === rows[0]!.notice_url);
    // Two links to one document are one record; two different notices are not.
    if (kept.length !== rows.length && new Set(rows.map((row) => decodeURIComponent(String(row.notice_url)).split("/").pop())).size > 1) throw new Error(`${label}: ${rows.length} records match`);
  }
  const row = rows[0]!;
  const held = String(row.firm_individual);
  const url = String(row.notice_url || row.source_url);
  if (!isOfficialRegulatorySource(url)) throw new Error(`${label}: ${url} is not an official source`);
  const amount = spec.amount ?? Number(row.amount);
  if (spec.amount && Number(row.amount) > 0 && spec.amount !== Number(row.amount)) console.warn(`  note  ${label}: notice ${spec.amount}, record ${row.amount}`);
  const currency = spec.currency ?? String(row.currency);
  const name = spec.as ?? held;
  const record = {
    ...row, firm_individual: name, raw_firm_individual: held, amount, currency,
    amount_gbp: spec.amount && spec.amount !== Number(row.amount) ? 0 : Number(row.amount_gbp), amount_verified: amount > 0,
  } as unknown as EnforcementRecord;
  return {
    record,
    source: {
      id: String(row.id), regulator: String(row.regulator), url, name, date: String(row.date_issued).slice(0, 10),
      ...(amount > 0 && !spec.olderAmount ? { amount, currency } : {}), ...(/^(?:Unnamed party|Hearing adjourned)/.test(held) || spec.fromOriginal ? {} : { record: held }),
    },
  };
}

/** The catalogue file that holds an article. */
const cataloguePath = (slug: string) => [
  // New articles are added to the main file and later moved to a part.
  { path: resolve(root, "src/data/blogArticles.ts"), array: "baseBlogArticles" },
  ...["04", "05", "06", "07", "08"].map((part) => ({ path: resolve(root, `src/data/blogCatalogue/part${part}.ts`), array: `blogCataloguePart${part}` })),
]
  .find(({ path }) => new RegExp(`slug: ?"${slug}"`).test(read(path)));

const outputs = new Map<string, string>();
let failed = 0;
const qaHash = existsSync(qaPath) ? sha256(read(qaPath)) : "0".repeat(64);

for (const candidate of articles) {
  const { slug, title, seoTitle, excerpt, keywords } = candidate;
  const found = [];
  for (const spec of candidate.records) found.push(await findRecord(spec, slug));
  const records = found.map((item) => item.record);
  const content = read(resolve(folder, `${slug}.md`)).trim().replace("{{data}}", aboutTheData(records));
  const article = { title, excerpt, content, keywords };
  const contract = buildArticleEvidenceContract(records);
  const quality = runQualityGate(article, records, getArticleQualityWordRange("evidence-brief"), contract);
  const problems = quality.checks.filter((check) => !check.passed).map((check) => `${check.name}: ${check.message}`);
  if (seoTitle.length > 58) problems.push(`Search title is ${seoTitle.length} characters (max 58)`);
  if (/\{\{/.test(content)) problems.push("A placeholder was left in the text");
  for (const { source } of found) if (!content.includes(source.name!)) problems.push(`${source.name} is listed as a case but never named`);
  console.log(`${problems.length ? "FAIL" : "ok  "} ${slug} (${content.split(/\s+/).length} words, ${records.length} records)`);
  for (const problem of problems) console.log(`      ${problem}`);
  if (problems.length) { failed += 1; continue; }

  const home = cataloguePath(slug);
  if (!home) throw new Error(`${slug}: not in the catalogue`);
  const before = outputs.get(home.path) ?? read(home.path);
  const published = readArticleMetaFromSource(before, slug, home.array);
  const artifactPath = resolve(root, "scripts/data/published", `${slug}.json`);
  const artifactText = read(artifactPath);
  const artifact = JSON.parse(artifactText) as Record<string, any>;
  // A second run of the same batch keeps the history of the first.
  const earlier = artifact.revisionManifest as ArticleRevisionManifest | undefined;
  const previousContentHash = earlier?.previousContentHash ?? contentHashFromMeta(published);
  const revisionManifest: ArticleRevisionManifest = {
    version: 1, slug, revisedAt: completedAt,
    operatorRecord: { identity: "root-primary-qa", completedAt, result: "passed" },
    previousContentHash, contentHash: contentHashFromMeta(article), sourceContractHash: stableJsonHash(contract),
    sourceRecordIds: records.map((record) => record.id).sort(), approvalManifestSha256: qaHash,
    checks: quality.checks.map(({ id }) => ({ id, passed: true as const })),
    sources: found.map((item) => item.source),
    publicationHistory: earlier?.publicationHistory ?? [{
      dateISO: String(published.dateISO), publishedAt: artifact.publicationManifest?.publishedAt, publishedBy: artifact.publicationManifest?.publishedBy,
      liveUrl: artifact.publicationManifest?.liveUrl, originalContentHash: previousContentHash, originalArtifactSha256: sha256(artifactText),
    }],
  };
  const values = {
    title, seoTitle, excerpt, content, keywords, readTime: `${Math.ceil(content.split(/\s+/).length / 200)} min read`,
    articleType: "evidence-brief", updatedAt: completedAt.slice(0, 10), dateModified: completedAt, revisionManifest,
  };
  const stale = ["editorialManifest", "publicationManifest", "generatedAt"];
  outputs.set(home.path, replaceReviewedArticleSourceEntry(before, slug, values, new Set(stale), home.array));
  const next: Record<string, unknown> = { ...artifact };
  for (const key of [...stale, "qualityReport", "reviewNotes", "candidateStatus"]) delete next[key];
  Object.assign(next, values, { sourceRecordIds: records.map((record) => record.id), sourceRecords: records, status: "published" });
  outputs.set(artifactPath, `${JSON.stringify(next, null, 2)}\n`);
}
await pool.end();

if (failed) { console.error(`${failed} of ${articles.length} articles need work; nothing was written.`); process.exit(1); }
if (write) { for (const [path, text] of outputs) writeFileSync(path, text); console.log(`Updated ${outputs.size} files.`); }
else console.log("All pass. Nothing was written: add --write.");

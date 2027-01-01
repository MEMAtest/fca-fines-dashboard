import { fillSubjects } from "./lib/fillSubjects.js";
import "dotenv/config";
import { retireStaleRows } from "./lib/retireStaleRows.js";
import { loadVerifiedNameIds, protectVerifiedAmounts } from "./lib/protectVerifiedAmounts.js";
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import {
  convertToEur,
  convertToGbp,
  limitRecords,
} from "./lib/euFineHelpers.js";
import { UK_ENFORCEMENT_SEED_RECORDS, type UKEnforcementSeedRecord } from "./data/ukEnforcementSeed.js";
import { scrapeFcaEnforcement } from "./scrapeFcaEnforcement.js";
import {
  scrapeFrcEnforcement,
  scrapeOfsiEnforcement,
  scrapePraEnforcement,
} from "./ukEnforcementScrapers.js";
import { scrapeCmaEnforcement, unreadCmaItems } from "./lib/cmaCases.js";
import { readIcoCapture } from "./lib/icoCapture.js";
import { scrapeIcoEnforcement } from "./lib/icoCases.js";
import { scrapePsrEnforcement, scrapeTprEnforcement, unreadCases } from "./lib/reviewedUkCases.js";
import { scrapeSraEnforcement, unreadSraDecisions } from "./lib/sraFines.js";
import {
  buildEnforcementContentHash,
  buildEnforcementIdentityKey,
  buildEnforcementSourceIdentityKey,
} from "./lib/ukEnforcementIdentity.js";
import { unreadFcaNotices } from "./lib/fcaFeeds.js";
import { adoptStoredFcaIdentities } from "./lib/fcaStoredIdentity.js";
import { assertExpectedDbTarget, resolveConnectionString } from '../lib/dbTarget.js';
import { refreshAllFinesSerialised } from './lib/refreshViews.js';
import { suppressFcaDuplicateNotices } from './lib/fcaDuplicateNotices.js';
import { scraperDbMaxConnections } from './lib/euFineHelpers.js';

interface DbUKEnforcementRecord extends UKEnforcementSeedRecord {
  id: string;
  contentHash: string;
  sourceIdentityKey: string;
  amountGbp: number | null;
  amountEur: number | null;
  yearIssued: number;
  monthIssued: number;
}

interface UKEnforcementSourceLoader {
  regulator: string;
  load: () => Promise<UKEnforcementSeedRecord[]>;
}

interface SuccessfulSourceRun {
  regulator: string;
  records: UKEnforcementSeedRecord[];
  runId: number | null;
  startedAt: Date;
}

interface FailedSourceRun {
  regulator: string;
  error: Error;
}

const SOURCE_RETRY_ATTEMPTS =
  Number.parseInt(process.env.UK_ENFORCEMENT_SOURCE_RETRY_ATTEMPTS || "", 10) || 2;
const SOURCE_RETRY_DELAY_MS =
  Number.parseInt(process.env.UK_ENFORCEMENT_SOURCE_RETRY_DELAY_MS || "", 10) || 15_000;

/** The FCA has its own rules for old rows. The SRA takes decisions offline after about three years; ours stay. */
// The ICO may pair a fine and a notice on different pages. Never retire its history from a listing.
const KEEPS_OLD_ROWS = new Set(["FCA", "SRA", "ICO"]);

/** What a reviewed list is missing, for the run record. */
function toRead(regulator: string) {
  if (regulator === "SRA") return unreadSraDecisions.length > 0 ? `To read and add to data/sraFines.json: ${unreadSraDecisions.join("; ")}`.slice(0, 1_000) : null;
  const found = regulator === "CMA" ? unreadCmaItems : unreadCases[regulator as keyof typeof unreadCases] ?? [];
  return found.length > 0 ? `To read and add to data/${regulator.toLowerCase()}Cases.json: ${found.join(" ")}`.slice(0, 1_000) : null;
}

const UK_ENFORCEMENT_SOURCE_LOADERS: UKEnforcementSourceLoader[] = [
  { regulator: "FCA", load: scrapeFcaEnforcement },
  { regulator: "PRA", load: scrapePraEnforcement },
  { regulator: "PSR", load: scrapePsrEnforcement },
  { regulator: "OFSI", load: scrapeOfsiEnforcement },
  { regulator: "ICO", load: async () => process.env.REGACTIONS_ICO_CAPTURE
      ? readIcoCapture(process.env.REGACTIONS_ICO_CAPTURE)
      : scrapeIcoEnforcement() },
  { regulator: "CMA", load: scrapeCmaEnforcement },
  { regulator: "FRC", load: scrapeFrcEnforcement },
  { regulator: "TPR", load: scrapeTprEnforcement },
  { regulator: "SRA", load: scrapeSraEnforcement },
];

function getCliFlags() {
  const limitArg = process.argv.find((arg) => arg.startsWith("--limit="));
  const limit = limitArg ? Number.parseInt(limitArg.split("=")[1] || "", 10) : null;

  return {
    dryRun: process.argv.includes("--dry-run"),
    seedOnly: process.argv.includes("--seed-only"),
    limit: Number.isFinite(limit) ? limit : null,
  };
}

function slugify(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 72);
}

export function buildUKEnforcementRecords(
  seeds: UKEnforcementSeedRecord[] = UK_ENFORCEMENT_SEED_RECORDS,
): DbUKEnforcementRecord[] {
  return seeds.map((record) => {
    const issuedAt = new Date(`${record.dateIssued}T00:00:00Z`);
    if (Number.isNaN(issuedAt.getTime())) {
      throw new Error(`Invalid UK enforcement date: ${record.dateIssued}`);
    }

    const contentHash = buildEnforcementContentHash(record);
    return {
      ...record,
      id: `${record.regulator}-${record.dateIssued}-${slugify(record.identityFirm ?? record.firmIndividual)}-${contentHash.slice(0, 8)}`,
      contentHash,
      sourceIdentityKey: buildEnforcementSourceIdentityKey(record),
      amountGbp: convertToGbp(record.amount, record.currency),
      amountEur: convertToEur(record.amount, record.currency),
      yearIssued: issuedAt.getUTCFullYear(),
      monthIssued: issuedAt.getUTCMonth() + 1,
    };
  });
}

export async function upsertUKEnforcementRecords(
  sql: postgres.Sql,
  records: DbUKEnforcementRecord[],
  replaceRegulators: boolean,
) {
  let inserted = 0;
  let updated = 0;
  const byRegulator = new Map<string, { inserted: number; updated: number }>();

  const recordOutcome = (regulator: string, insertedRow: boolean) => {
    const current = byRegulator.get(regulator) ?? { inserted: 0, updated: 0 };
    if (insertedRow) {
      current.inserted += 1;
    } else {
      current.updated += 1;
    }
    byRegulator.set(regulator, current);
  };

  if (replaceRegulators && records.length > 0) {
    const regulators = [
      ...new Set(records.map((record) => record.regulator)),
    ].filter((regulator) => !KEEPS_OLD_ROWS.has(regulator));
    if (regulators.length > 0) {
      // Guarded, reversible: rows missing from this batch move to uk_enforcement_actions_retired
      // (never a blanket DELETE). Rows in the batch are kept and upserted below.
      await retireStaleRows({
        sql,
        table: "uk_enforcement_actions",
        regulators,
        label: `UK enforcement (${regulators.join(", ")})`,
        keepKeys: new Set(records.filter((record) => regulators.includes(record.regulator)).map((record) => record.sourceIdentityKey)),
      });
    }
  }

  await protectVerifiedAmounts(
    sql, "uk_enforcement_actions", records, (r) => r.sourceIdentityKey,
    (r, s) => { r.amount = s.amount; r.amountGbp = s.amountGbp; r.amountEur = s.amountEur; if (s.currency) r.currency = s.currency; },
    undefined, (r) => ({ url: r.noticeUrl || r.sourceUrl || null, firm: r.firmIndividual }),
  );
  await fillSubjects(sql, "uk_enforcement_actions", records, (r) => r.sourceIdentityKey,
    (r) => ({ regulator: r.regulator, firm: r.firmIndividual, breachType: r.breachType, summary: r.summary }));

  const namedByHand = loadVerifiedNameIds("uk_enforcement_actions");
  for (const record of records) {
    const result = await sql`
      INSERT INTO uk_enforcement_actions (
        id,
        content_hash,
        source_identity_key,
        regulator,
        regulator_full_name,
        source_domain,
        country_code,
        country_name,
        firm_individual,
        firm_category,
        amount_original,
        currency,
        amount_gbp,
        amount_eur,
        date_issued,
        year_issued,
        month_issued,
        breach_type,
        breach_categories,
        summary,
        notice_url,
        source_url,
        source_window_note,
        aliases,
        raw_payload
      ) VALUES (
        ${record.id},
        ${record.contentHash},
        ${record.sourceIdentityKey},
        ${record.regulator},
        ${record.regulatorFullName},
        ${record.sourceDomain},
        ${"GB"},
        ${"United Kingdom"},
        ${record.firmIndividual},
        ${record.firmCategory},
        ${record.amount},
        ${record.currency},
        ${record.amountGbp},
        ${record.amountEur},
        ${record.dateIssued},
        ${record.yearIssued},
        ${record.monthIssued},
        ${record.breachType},
        ${sql.json(record.breachCategories)},
        ${record.summary},
        ${record.noticeUrl},
        ${record.sourceUrl},
        ${record.sourceWindowNote},
        ${record.aliases ?? []},
        ${sql.json(JSON.parse(JSON.stringify(record)))}
      )
      ON CONFLICT (source_identity_key)
      DO UPDATE SET
        id = uk_enforcement_actions.id, -- corrections, names and links are held by id, so it never moves
        content_hash = EXCLUDED.content_hash,
        regulator_full_name = EXCLUDED.regulator_full_name,
        source_domain = EXCLUDED.source_domain,
        firm_individual = CASE WHEN uk_enforcement_actions.id = ANY(${namedByHand}::text[]) THEN uk_enforcement_actions.firm_individual ELSE EXCLUDED.firm_individual END,
        firm_category = EXCLUDED.firm_category,
        -- A notice not read this time is not a case without a fine; a wrong fine is taken off through the corrections file.
        amount_original = COALESCE(EXCLUDED.amount_original, uk_enforcement_actions.amount_original),
        currency = CASE WHEN EXCLUDED.amount_original IS NULL AND uk_enforcement_actions.amount_original IS NOT NULL THEN uk_enforcement_actions.currency ELSE EXCLUDED.currency END,
        amount_gbp = CASE WHEN EXCLUDED.amount_original IS NULL THEN uk_enforcement_actions.amount_gbp ELSE EXCLUDED.amount_gbp END,
        amount_eur = CASE WHEN EXCLUDED.amount_original IS NULL THEN uk_enforcement_actions.amount_eur ELSE EXCLUDED.amount_eur END,
        date_issued = EXCLUDED.date_issued,
        year_issued = EXCLUDED.year_issued,
        month_issued = EXCLUDED.month_issued,
        -- The ICO's list does not always say what a case was; once that has been read, it stays.
        breach_type = CASE WHEN EXCLUDED.breach_type LIKE '%outcome not stated' THEN uk_enforcement_actions.breach_type ELSE EXCLUDED.breach_type END,
        breach_categories = EXCLUDED.breach_categories,
        summary = CASE
          -- What a person read the case to have come to stays for as long as the regulator's own text is the same.
          WHEN uk_enforcement_actions.summary ~ ' Outcome in [^:]{3,80}: ' AND starts_with(uk_enforcement_actions.summary, EXCLUDED.summary)
          THEN uk_enforcement_actions.summary ELSE EXCLUDED.summary END,
        source_url = EXCLUDED.source_url,
        source_window_note = EXCLUDED.source_window_note,
        aliases = EXCLUDED.aliases,
        raw_payload = EXCLUDED.raw_payload
      RETURNING (xmax = 0) AS inserted
    `;

    if (result[0]?.inserted) {
      inserted += 1;
      recordOutcome(record.regulator, true);
    } else {
      updated += 1;
      recordOutcome(record.regulator, false);
    }
  }

  return { inserted, updated, byRegulator };
}

function getWorkflowRunUrl() {
  const server = process.env.GITHUB_SERVER_URL;
  const repository = process.env.GITHUB_REPOSITORY;
  const runId = process.env.GITHUB_RUN_ID;

  return server && repository && runId
    ? `${server}/${repository}/actions/runs/${runId}`
    : null;
}

async function insertScraperRun(
  sql: postgres.Sql,
  regulator: string,
  startedAt: Date,
) {
  try {
    const result = await sql`
      INSERT INTO scraper_runs (
        regulator,
        region,
        started_at,
        status,
        source,
        run_url
      )
      VALUES (
        ${regulator},
        ${"UK Enforcement"},
        ${startedAt.toISOString()},
        ${"running"},
        ${process.env.GITHUB_ACTIONS ? "github-actions" : "manual"},
        ${getWorkflowRunUrl()}
      )
      RETURNING id
    `;

    return Number(result[0]?.id ?? null) || null;
  } catch {
    console.warn(`Could not create scraper_runs row for ${regulator}`);
    return null;
  }
}

async function updateScraperRun(
  sql: postgres.Sql,
  runId: number | null,
  {
    status,
    recordsPrepared,
    inserted,
    updated,
    errorMessage,
    startedAt,
  }: {
    status: "success" | "error";
    recordsPrepared: number;
    inserted: number;
    updated: number;
    errorMessage: string | null;
    startedAt: Date;
  },
) {
  if (!runId) return;

  const finishedAt = new Date();

  try {
    await sql`
      UPDATE scraper_runs
      SET
        finished_at = ${finishedAt.toISOString()},
        status = ${status},
        records_prepared = ${recordsPrepared},
        records_inserted = ${inserted},
        records_updated = ${updated},
        errors = ${status === "error" ? 1 : 0},
        error_message = ${errorMessage},
        duration_ms = ${finishedAt.getTime() - startedAt.getTime()}
      WHERE id = ${runId}
    `;
  } catch {
    console.warn(`Could not update scraper_runs row ${runId}`);
  }
}

async function scrapeSourceWithRunTracking(
  sql: postgres.Sql,
  source: UKEnforcementSourceLoader,
): Promise<SuccessfulSourceRun> {
  const startedAt = new Date();
  const runId = await insertScraperRun(sql, source.regulator, startedAt);
  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= SOURCE_RETRY_ATTEMPTS; attempt += 1) {
    try {
      const records = await source.load();
      if (records.length === 0) {
        throw new Error(`${source.regulator} returned zero records`);
      }

      return {
        regulator: source.regulator,
        records,
        runId,
        startedAt,
      };
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));

      if (attempt < SOURCE_RETRY_ATTEMPTS) {
        console.warn(
          `${source.regulator} UK enforcement loader failed on attempt ${attempt}/${SOURCE_RETRY_ATTEMPTS}: ${lastError.message}`,
        );
        await new Promise((resolve) => setTimeout(resolve, SOURCE_RETRY_DELAY_MS));
      }
    }
  }

  const normalizedError = lastError ?? new Error(`${source.regulator} source failed`);

  await updateScraperRun(sql, runId, {
    status: "error",
    recordsPrepared: 0,
    inserted: 0,
    updated: 0,
    errorMessage: normalizedError.message,
    startedAt,
  });

  throw normalizedError;
}

async function scrapeUKEnforcementSourcesWithTracking(sql: postgres.Sql, sources: UKEnforcementSourceLoader[]) {
  const settled = await Promise.allSettled(
    sources.map(async (source) => ({
      source,
      result: await scrapeSourceWithRunTracking(sql, source),
    })),
  );
  const successful: SuccessfulSourceRun[] = [];
  const failures: FailedSourceRun[] = [];

  settled.forEach((outcome, index) => {
    const source = sources[index];
    if (outcome.status === "fulfilled") {
      successful.push(outcome.value.result);
      return;
    }

    failures.push({
      regulator: source.regulator,
      error:
        outcome.reason instanceof Error
          ? outcome.reason
          : new Error(String(outcome.reason)),
    });
  });

  return { successful, failures };
}

async function removeExistingFcaFineDuplicates(
  sql: postgres.Sql,
  records: UKEnforcementSeedRecord[],
) {
  const fcaRecords = records.filter((record) => record.regulator === "FCA");
  if (fcaRecords.length === 0) return records;

  const noticeUrls = fcaRecords.map((record) => record.noticeUrl).filter(Boolean);
  const existingByNoticeUrl =
    noticeUrls.length > 0
      ? await sql`
          SELECT final_notice_url, firm_individual
          FROM fca_fines
          WHERE final_notice_url = ANY(${noticeUrls})
        `
      : [];
  const existingIdentities = new Set(
    existingByNoticeUrl.map((row) =>
      buildEnforcementIdentityKey({
        noticeUrl: String(row.final_notice_url),
        firmIndividual: String(row.firm_individual),
      }),
    ),
  );

  return records.filter((record) => {
    if (record.regulator !== "FCA") return true;
    return !existingIdentities.has(buildEnforcementIdentityKey(record));
  });
}

export async function main() {
  const flags = getCliFlags();
  const icoOnly = process.argv.includes("--ico-only");
  if (icoOnly && flags.seedOnly) throw Error("ICO live collection cannot use seeds");
  const sources = UK_ENFORCEMENT_SOURCE_LOADERS.filter(s => !icoOnly || s.regulator === "ICO");
  let sql: postgres.Sql | null = null;
  let successfulRuns: SuccessfulSourceRun[] = [];
  let failures: FailedSourceRun[] = [];
  const completedRunRegulators = new Set<string>();
  let sourceRecords: UKEnforcementSeedRecord[];

  try {
    console.log(
      flags.seedOnly
        ? `UK Enforcement official-source seed loader`
        : `UK Enforcement official-source scraper`,
    );

  if (flags.seedOnly) {
    sourceRecords = UK_ENFORCEMENT_SEED_RECORDS;
  } else if (flags.dryRun) {
    const loaderRecords = await Promise.all(
      sources.map((source) => source.load()),
    );
    sourceRecords = loaderRecords.flat();
  } else {
    const databaseUrl = resolveConnectionString()?.trim();
    if (!databaseUrl) {
      throw new Error("DATABASE_URL is required unless running with --dry-run");
    }

    assertExpectedDbTarget('scraper');

    sql = postgres(databaseUrl, {
      max: scraperDbMaxConnections(),
      ssl: databaseUrl.includes("sslmode=")
        ? { rejectUnauthorized: false }
        : undefined,
    });

    const scrapeResult = await scrapeUKEnforcementSourcesWithTracking(sql, sources);
    successfulRuns = scrapeResult.successful;
    failures = scrapeResult.failures;
    sourceRecords = successfulRuns.flatMap((run) => run.records);
  }

  // Keep every post-source step inside the lifecycle try/catch. A cleanup or
  // parser failure must close the source rows as error, not leave them running.
  if (!flags.seedOnly && !flags.dryRun && sql && !icoOnly) {
    sourceRecords = await adoptStoredFcaIdentities(sql, await removeExistingFcaFineDuplicates(sql, sourceRecords));
  }

  const records = limitRecords(buildUKEnforcementRecords(sourceRecords), flags.limit);
  console.log(`Prepared ${records.length} records`);

  if (flags.dryRun) {
    records.forEach((record, index) => {
      const amount =
        record.amount === null
          ? "non-monetary"
          : `${record.currency} ${record.amount.toLocaleString("en-GB")}`;
      console.log(
        `${String(index + 1).padStart(2, " ")}. ${record.regulator} | ${record.firmIndividual} | ${amount} | ${record.dateIssued}`,
      );
    });
    return;
  }

    if (!sql) {
      const databaseUrl = resolveConnectionString()?.trim();
      if (!databaseUrl) {
        throw new Error("DATABASE_URL is required unless running with --dry-run");
      }

      assertExpectedDbTarget('scraper');

      sql = postgres(databaseUrl, {
        max: scraperDbMaxConnections(),
        ssl: databaseUrl.includes("sslmode=")
          ? { rejectUnauthorized: false }
          : undefined,
      });
    }

    // Public catalogue captures are additive. Keep earlier readings of the
    // original documents and any author corrections, even if titles change.
    let writable = records;
    if (process.env.REGACTIONS_ICO_CAPTURE && records.some(r => r.regulator === "ICO")) {
      const seen = await sql`SELECT notice_url FROM uk_enforcement_actions WHERE regulator = 'ICO'`;
      const key = (url: string) => url.toLowerCase().replace(/\/+$/, "");
      const existing = new Set(seen.map(r => key(r.notice_url)));
      writable = records.filter(r => r.regulator !== "ICO" || !existing.has(key(r.noticeUrl)));
      if (writable.filter(r => r.regulator === "ICO").length > 25)
        throw Error("Unexpected ICO additions. Check for changed notice addresses.");
    }
    const result = await upsertUKEnforcementRecords(
      sql,
      writable,
      !flags.seedOnly && !flags.limit,
    );
    console.log(`Inserted: ${result.inserted}`);
    console.log(`Updated: ${result.updated}`);

    const duplicates = icoOnly ? [] : await suppressFcaDuplicateNotices(sql);
    if (duplicates.length > 0) {
      console.log(`Suppressed ${duplicates.length} notice(s) already held in the FCA fines table: ${duplicates.map((item) => item.firm).join(", ")}`);
    }

    console.log("Refreshing unified regulatory fines view...");
    await refreshAllFinesSerialised(sql);
    console.log("Unified regulatory fines view refreshed");

    await Promise.all(
      successfulRuns.map(async (run) => {
        const outcome = result.byRegulator.get(run.regulator) ?? {
          inserted: 0,
          updated: 0,
        };

        await updateScraperRun(sql!, run.runId, {
          status: "success",
          recordsPrepared: run.records.length,
          inserted: outcome.inserted,
          updated: outcome.updated,
          errorMessage: run.regulator === "FCA" && unreadFcaNotices.length > 0
            ? `Read by hand, name or date not clear: ${unreadFcaNotices.join(" ")}`.slice(0, 1_000)
            : toRead(run.regulator),
          startedAt: run.startedAt,
        });
        completedRunRegulators.add(run.regulator);
      }),
    );

    if (failures.length > 0) {
      throw new Error(
        `UK enforcement source failures: ${failures
          .map((failure) => `${failure.regulator}: ${failure.error.message}`)
          .join("; ")}`,
      );
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    // A database/upsert/view failure can happen after source loading has
    // succeeded. Close every still-running operational row as an error so
    // health checks cannot mistake an interrupted loader for a live run.
    await Promise.all(
      successfulRuns
        .filter((run) => !completedRunRegulators.has(run.regulator))
        .map((run) =>
          updateScraperRun(sql!, run.runId, {
            status: "error",
            recordsPrepared: run.records.length,
            inserted: 0,
            updated: 0,
            errorMessage,
            startedAt: run.startedAt,
          }),
        ),
    );
    throw error;
  } finally {
    if (sql) {
      await sql.end();
    }
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((error) => {
    console.error("UK enforcement loader failed:", error);
    process.exitCode = 1;
  });
}

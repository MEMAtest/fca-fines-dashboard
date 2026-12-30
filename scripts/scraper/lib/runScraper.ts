import { adoptSameEuFineCases, adoptStoredEuFineRows, alignStoredCopies, type StoredCopy } from "./adoptStoredRows.js";
import { restoreRecorded } from "./outcomeNotes.js";
import { assertExpectedDbTarget } from "../../lib/dbTarget.js";
import { runLoaderWithGuard, SourceBlockedError } from "./sourceFetchGuard.js";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { DbReadyRecord } from "./euFineHelpers.js";
import {
  resolveScraperQualityContract,
  type ResolvedScraperQualityContract,
  type ScraperQualityContractOverride,
} from "./scraperQualityContract.js";
import {
  createSqlClient,
  getCliFlags,
  limitRecords,
  printDryRunSummary,
  requireDatabaseUrl,
  upsertEuFines,
} from "./euFineHelpers.js";
import { drainRunWarnings } from "./runWarnings.js";
import { withUnifiedViewRefreshLock } from "./refreshViews.js";
import { collectAmountReviewFlags, collectSmallAmountWarnings, queueAmountReviews } from "./amountSanity.js";
import {
  persistPreparedDiscoveryCandidates,
  quarantineDroppedRecords,
  validateDiscoveryCandidate,
} from "./coverageDiscoveryCandidates.js";

export interface RunnerOptions {
  /**
   * A latest date an earlier run recorded that has since been found wrong, mapped to the right one.
   * Only these exact dates are excused; any other step backwards still stops the run.
   */
  correctedLatestDates?: Record<string, string>;
  name: string;
  regulatorCode?: string;
  region?: string;
  liveLoader: () => Promise<DbReadyRecord[]>;
  testLoader?: () => Promise<DbReadyRecord[]>;
  /** Runs after validation and before anything is written; throw to refuse the run. */
  beforeUpsert?: (sql: ReturnType<typeof createSqlClient>) => Promise<void>;
  afterUpsert?: (
    sql: ReturnType<typeof createSqlClient>,
    records: DbReadyRecord[],
    scraperRunId: string | number,
  ) => Promise<void>;
  /** Runs after the materialized canonical views have been refreshed. */
  afterRefresh?: (
    sql: ReturnType<typeof createSqlClient>,
    records: DbReadyRecord[],
    scraperRunId: string | number,
  ) => Promise<void>;
  retryOnTransientFailure?: boolean;
  maxRetries?: number;
  /** Optional bounded, read-only connectivity preflight before creating a run row. */
  databaseReadiness?: DatabaseReadinessOptions;
  qualityContract?: ScraperQualityContractOverride;
  /** Keep an earlier evidence-backed amount/summary when this run deliberately skips enrichment. */
  preserveExistingEnrichmentWhenIncomingAmountNull?: boolean;
  /** Update the row already stored for a notice when the record's own hash is new. */
  matchStoredByNotice?: boolean;
  /** For sources with a case number of their own: point records at the rows already stored for the case. */
  matchStored?: (sql: ReturnType<typeof createSqlClient>, records: DbReadyRecord[]) => Promise<void>;
}

interface ScraperRunSummary {
  name: string;
  status: "success" | "error" | "dry-run";
  recordsPrepared: number;
  inserted: number;
  updated: number;
  errors: number;
  startedAt: string;
  finishedAt: string | null;
  errorMessage: string | null;
  /** Non-fatal operational warnings raised by the loader (see runWarnings.ts). */
  warnings: string[];
  durationMs: number | null;
  retryAttempt: number;
  regulatorCode: string;
  contractVersion: string;
  sourceClass: string;
  qualityStatus: "unknown" | "passed" | "quarantined";
  recordsQuarantined: number;
  latestPreparedDate: string | null;
  reconciliation: {
    prepared: number;
    valid: number;
    quarantined: number;
    quarantineReasons: Record<string, number>;
    excludedHeadlineNames?: number;
  };
}

const DEFAULT_RETRY_DELAY_MS = 60_000;
const MAX_DATABASE_READINESS_ATTEMPTS = 5;
const MAX_DATABASE_READINESS_DELAY_MS = 30_000;
const MAX_DATABASE_READINESS_TOTAL_WAIT_MS = 60_000;

export interface DatabaseReadinessOptions {
  /** Total SELECT 1 attempts, including the initial attempt. */
  attempts: number;
  /** One finite delay per retry; must contain exactly attempts - 1 entries. */
  backoffMs: readonly number[];
}

export class DatabaseReadinessError extends Error {
  constructor(attempts: number, code?: string, invalidConfiguration = false) {
    const safeCode = code && /^[A-Z0-9_-]{1,32}$/i.test(code) ? ` (${code})` : "";
    const message = invalidConfiguration
      ? `Database readiness configuration is invalid${safeCode}; use 1-${MAX_DATABASE_READINESS_ATTEMPTS} attempts and finite integer backoff delays totaling at most ${MAX_DATABASE_READINESS_TOTAL_WAIT_MS}ms.`
      : `Database readiness check failed after ${attempts} read-only attempt${attempts === 1 ? "" : "s"}${safeCode}; verify the pinned database is reachable from this runner.`;
    super(message);
    this.name = "DatabaseReadinessError";
  }
}

/** Retry only the caller-supplied read-only readiness query, never the scraper or writes. */
export async function checkDatabaseReadiness(
  check: () => Promise<unknown>,
  options: DatabaseReadinessOptions,
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
) {
  const attempts = options?.attempts;
  const backoffMs = options?.backoffMs;
  const validOptions = Number.isInteger(attempts)
    && attempts >= 1
    && attempts <= MAX_DATABASE_READINESS_ATTEMPTS
    && Array.isArray(backoffMs)
    && backoffMs.length === attempts - 1
    && backoffMs.every((delay) => Number.isInteger(delay) && delay >= 0 && delay <= MAX_DATABASE_READINESS_DELAY_MS)
    && backoffMs.reduce((total, delay) => total + delay, 0) <= MAX_DATABASE_READINESS_TOTAL_WAIT_MS;
  if (!validOptions) throw new DatabaseReadinessError(0, "INVALID_CONFIGURATION", true);
  let lastCode: string | undefined;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      await check();
      return;
    } catch (error) {
      const code = error && typeof error === "object" && "code" in error ? (error as { code?: unknown }).code : undefined;
      lastCode = typeof code === "string" ? code : undefined;
      if (attempt === attempts) break;
      const configuredDelay = backoffMs[attempt - 1];
      await sleep(Math.max(0, configuredDelay));
    }
  }
  throw new DatabaseReadinessError(attempts, lastCode);
}

function isTransientError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  if (error instanceof SourceBlockedError) return false;
  const message = error.message.toLowerCase();
  return (
    message.includes("econnreset") ||
    message.includes("econnrefused") ||
    message.includes("etimedout") ||
    message.includes("eai_again") ||
    message.includes("enotfound") ||
    message.includes("socket hang up") ||
    message.includes("network") ||
    message.includes("timeout") ||
    message.includes("status code 500") ||
    message.includes("status code 504") ||
    message.includes("status code 403") ||
    message.includes("503") ||
    message.includes("502") ||
    message.includes("429")
  );
}

export async function runScraper(options: RunnerOptions) {
  const flags = getCliFlags();
  const startedAt = new Date();
  const maxRetries = options.retryOnTransientFailure === false ? 0 : (options.maxRetries ?? 2);
  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      await runScraperAttempt(options, flags, startedAt, attempt);
      return;
    } catch (error) {
      lastError = error;
      // Readiness retries are separately bounded and read-only. Do not repeat the
      // whole attempt (which would create another run row and reload the source).
      if (error instanceof DatabaseReadinessError) throw error;
      if (attempt < maxRetries && isTransientError(error)) {
        console.warn(
          `\n⚠️ Transient failure on attempt ${attempt + 1}/${maxRetries + 1}: ${error instanceof Error ? error.message : String(error)}`,
        );
        console.warn(`   Retrying in ${DEFAULT_RETRY_DELAY_MS / 1000}s...`);
        await new Promise((resolve) => setTimeout(resolve, DEFAULT_RETRY_DELAY_MS));
      } else {
        throw error;
      }
    }
  }

  throw lastError;
}

async function runScraperAttempt(
  options: RunnerOptions,
  flags: ReturnType<typeof getCliFlags>,
  startedAt: Date,
  attempt: number,
) {
  const regulatorCode = options.regulatorCode ?? extractRegulatorCode(options.name);
  const contract = resolveScraperQualityContract(regulatorCode, options.qualityContract);
  const summary: ScraperRunSummary = {
    name: options.name,
    status: flags.dryRun ? "dry-run" : "success",
    recordsPrepared: 0,
    inserted: 0,
    updated: 0,
    errors: 0,
    startedAt: startedAt.toISOString(),
    finishedAt: null,
    errorMessage: null,
    warnings: [],
    durationMs: null,
    retryAttempt: attempt,
    regulatorCode: contract.regulatorCode,
    contractVersion: contract.version,
    sourceClass: contract.sourceClass,
    qualityStatus: "unknown",
    recordsQuarantined: 0,
    latestPreparedDate: null,
    reconciliation: { prepared: 0, valid: 0, quarantined: 0, quarantineReasons: {} },
  };
  let sql: ReturnType<typeof createSqlClient> | null = null;
  let scraperRunId: string | number | null = null;
  let heartbeatTimer: NodeJS.Timeout | null = null;

  if (attempt === 0) {
    console.log(`${options.name}\n`);
  } else {
    console.log(`\n${options.name} (retry attempt ${attempt})\n`);
  }

  try {
    // Always print the DB host/name (dry-run included) so a host's configuration
    // can be verified without writing; throws on mismatch when not a dry-run.
    assertExpectedDbTarget(options.name);
    if (!flags.dryRun) {
      requireDatabaseUrl();
      sql = createSqlClient();
      if (options.databaseReadiness) {
        await checkDatabaseReadiness(() => sql!`SELECT 1`, options.databaseReadiness!);
      }
      scraperRunId = await insertScraperRun(sql, options, contract, startedAt);
      const heartbeatIntervalMs = Math.min(60_000, Math.max(15_000, Math.floor(contract.runningTimeoutMinutes * 60_000 / 3)));
      heartbeatTimer = setInterval(() => {
        void heartbeatScraperRun(sql, scraperRunId).catch((error) => {
          console.warn(`⚠️ ${options.name} heartbeat failed: ${error instanceof Error ? error.message : String(error)}`);
        });
      }, heartbeatIntervalMs);
      heartbeatTimer.unref?.();
    }

    // Live loads run under the shared source-fetch guard: a refused (403), challenged or
    // maintenance-page source is recorded as a [blocked] error, never as a verified success.
    let records =
      flags.useTestData && options.testLoader
        ? await options.testLoader()
        : (await runLoaderWithGuard(options.liveLoader)).result;

    records = limitRecords(records, flags.limit);
    summary.recordsPrepared = records.length;

    const validation = validatePreparedRecords(records, scraperRunId ?? 0);
    // Second pass: the stricter field checks. Counted together with row validation so the two
    // allowances cannot add up beyond the cap, and every dropped record is queued for review.
    const fieldInvalid = validation.valid
      .map((record) => ({ record, reason: describePreparedRecordFailure(record) }))
      .filter((entry): entry is { record: DbReadyRecord; reason: string } => entry.reason !== null);
    for (const { record, reason } of fieldInvalid.slice(0, 20)) {
      console.error(`   ✗ ${options.name}: invalid record — firm=${JSON.stringify(record.firmIndividual)} date=${JSON.stringify(record.dateIssued)} url=${JSON.stringify(record.sourceUrl)} field=${reason}`);
    }
    const totalInvalid = validation.invalid.length + fieldInvalid.length;
    summary.recordsQuarantined = totalInvalid;
    summary.reconciliation = {
      prepared: records.length,
      valid: validation.valid.length - fieldInvalid.length,
      quarantined: totalInvalid,
      excludedHeadlineNames: validation.excluded.length,
      quarantineReasons: validation.invalid.reduce<Record<string, number>>((counts, item) => {
        for (const issue of item.issues) counts[issue.code] = (counts[issue.code] ?? 0) + 1;
        return counts;
      }, fieldInvalid.length > 0 ? { prepared_batch_validation: fieldInvalid.length } : {}),
    };
    if (validation.excluded.length > 0) {
      console.warn(`⚠️ ${validation.excluded.length} record(s) excluded: entity name looks like a headline (${validation.excluded.slice(0, 5).map((item) => item.record.firmIndividual.slice(0, 60)).join("; ")})`);
    }
    if ((validation.invalid.length > 0 || validation.excluded.length > 0) && sql && scraperRunId !== null) {
      await persistPreparedDiscoveryCandidates(sql, records, scraperRunId);
    }
    if (fieldInvalid.length > 0 && sql && scraperRunId !== null) {
      await quarantineDroppedRecords(sql, fieldInvalid, scraperRunId);
    }
    const batchDecision = assessPreparedBatchValidation(records.length, totalInvalid, contract);
    if (batchDecision.hold) {
      throw new Error(
        `${options.name} quarantined: ${totalInvalid} of ${records.length} prepared records failed validation (held when invalid >= valid, more than one in a batch under ${SMALL_BATCH_SIZE}, or above ${contract.maximumInvalidRecordCount} and ${(contract.maximumInvalidRecordFraction * 100).toFixed(2)}%).`,
      );
    }
    if (totalInvalid > 0) {
      console.warn(`⚠️ ${options.name}: ${totalInvalid} malformed record${totalInvalid === 1 ? "" : "s"} dropped and queued for review.`);
    }
    const droppedFieldRecords = new Set(fieldInvalid.map((entry) => entry.record));
    records = validation.valid.filter((record) => !droppedFieldRecords.has(record));
    summary.latestPreparedDate = records.reduce<string | null>((latest, record) =>
      !latest || record.dateIssued > latest ? record.dateIssued : latest, null);

    records = assertPreparedBatch(options, records, flags, contract);

    console.log(`📊 Prepared ${records.length} records`);

    // Amount guard: records whose parser refused an ambiguous magnitude are
    // kept, flagged for review and withheld from public display. Rows are never
    // dropped. (Very large amounts are already withheld by the canonical view;
    // tiny amounts are only warned about.)
    const amountFlags = collectAmountReviewFlags(records);
    if (amountFlags.length > 0) {
      console.log(`⚠️ ${amountFlags.length} record${amountFlags.length === 1 ? "" : "s"} flagged for amount review (kept, hidden from public display):`);
      for (const flag of amountFlags.slice(0, 10)) {
        const record = records.find((entry) => entry.contentHash === flag.contentHash);
        console.log(`   - ${record?.firmIndividual ?? flag.contentHash}: ${flag.reason}`);
      }
    }

    const smallAmounts = collectSmallAmountWarnings(records);
    if (smallAmounts.length > 0) {
      console.warn(`⚠️ ${smallAmounts.length} record${smallAmounts.length === 1 ? "" : "s"} below £50 (log only, not hidden): ${smallAmounts.slice(0, 5).map((record) => `${record.firmIndividual} ${record.currency} ${record.amount}`).join("; ")}`);
    }

    if (flags.dryRun) {
      printDryRunSummary(records);
      return;
    }

    if (!sql || scraperRunId === null) {
      throw new Error(`${options.name} cannot promote without an operational scraper run record.`);
    }

    await assertPreparedCountContinuity(sql, options, contract, records.length, summary.latestPreparedDate, flags);

    if (options.beforeUpsert) await options.beforeUpsert(sql);
    if (options.matchStored) await options.matchStored(sql, records);

    let copies: StoredCopy[] = [];
    if (options.matchStoredByNotice) {
      const matched = await adoptStoredEuFineRows(sql, contract.regulatorCode, records);
      copies = matched.copies;
      if (matched.adopted > 0) console.log(`🔗 ${matched.adopted} record${matched.adopted === 1 ? '' : 's'} matched to the stored row for the same notice`);
    } else if (!options.matchStored) {
      const adopted = await adoptSameEuFineCases(sql, contract.regulatorCode, records);
      if (adopted > 0) console.log(`🔗 ${adopted} record${adopted === 1 ? '' : 's'} read differently, kept on the row already stored`);
    }

    // Persist the official, prepared source evidence before any public-record
    // upsert. This creates a reviewable discovery queue even if the following
    // upsert fails; it never changes an existing candidate's human status.
    const discoveryCandidates = await persistPreparedDiscoveryCandidates(sql, records, scraperRunId);
    console.log(`🔎 Persisted ${discoveryCandidates} coverage discovery candidate${discoveryCandidates === 1 ? "" : "s"}`);

    const result = await upsertEuFines(sql, records, {
      preserveExistingEnrichmentWhenIncomingAmountNull:
        options.preserveExistingEnrichmentWhenIncomingAmountNull,
    });
    summary.inserted = result.inserted;
    summary.updated = result.updated;
    summary.errors = result.errors;
    console.log(`\n💾 Upsert summary`);
    console.log(`   Inserted: ${result.inserted}`);
    console.log(`   Updated: ${result.updated}`);
    console.log(`   Errors: ${result.errors}`);

    if (result.errors > 0) {
      throw new Error(
        `${options.name} quarantined: ${result.errors} database upsert error${result.errors === 1 ? "" : "s"}. The public view was not refreshed.`,
      );
    }

    if (copies.length > 0) {
      const aligned = await alignStoredCopies(sql, copies, options.preserveExistingEnrichmentWhenIncomingAmountNull === true);
      console.log(`🧾 ${copies.length} older copies checked, ${aligned} brought into line`);
    }

    const amountReviews = await queueAmountReviews(sql, records);
    if (amountReviews.flagged > 0) {
      console.log(`🛡️ Amount review queue: ${amountReviews.queued}/${amountReviews.flagged} flagged rows queued (${amountReviews.skippedVerified} skipped: verified override)`);
    }

    if (options.afterUpsert) {
      await options.afterUpsert(sql, records, scraperRunId);
    }

    console.log("\n🔄 Refreshing unified regulatory fines view...");
    await restoreRecorded(sql);
    await refreshUnifiedView(sql);
    console.log("✅ View refreshed");

    if (options.afterRefresh) {
      await options.afterRefresh(sql, records, scraperRunId);
    }

    summary.qualityStatus = "passed";
    await updateScraperRun(sql, scraperRunId, summary);
  } catch (error) {
    summary.status = "error";
    summary.qualityStatus = "quarantined";
    summary.errorMessage =
      error instanceof Error ? error.message : String(error);

    if (sql && scraperRunId !== null) {
      try {
        await updateScraperRun(sql, scraperRunId, summary);
      } catch {
        // Metrics persistence failure should not mask the original error
      }
    }

    throw error;
  } finally {
    if (heartbeatTimer) clearInterval(heartbeatTimer);
    if (sql) {
      await sql.end();
    }

    summary.warnings = drainRunWarnings();
    summary.finishedAt = new Date().toISOString();
    summary.durationMs = Date.now() - startedAt.getTime();
    await writeScraperRunSummary(summary);
  }
}

export function assertPreparedBatch(
  options: RunnerOptions,
  records: DbReadyRecord[],
  flags: ReturnType<typeof getCliFlags>,
  resolvedContract?: ResolvedScraperQualityContract,
): DbReadyRecord[] {
  const regulatorCode = options.regulatorCode ?? extractRegulatorCode(options.name);
  const contract = resolvedContract ?? resolveScraperQualityContract(regulatorCode, options.qualityContract);

  if (!flags.useTestData && records.length === 0 && !contract.allowZeroRecords) {
    throw new Error(
      `${options.name} quarantined: the official source returned zero records, contrary to its source contract.`,
    );
  }

  const invalid: Array<{ record: DbReadyRecord; reason: string }> = [];
  for (const record of records) {
    const reason = describePreparedRecordFailure(record);
    if (reason) invalid.push({ record, reason });
  }

  if (invalid.length > 0) {
    for (const { record, reason } of invalid.slice(0, 20)) {
      console.error(
        `   ✗ ${options.name}: invalid record — firm=${JSON.stringify(record.firmIndividual)} date=${JSON.stringify(record.dateIssued)} url=${JSON.stringify(record.sourceUrl)} field=${reason}`,
      );
    }
    // Same tolerance as the row-validation pass: a few malformed rows are skipped with a warning;
    // the batch is quarantined only when BOTH the count and the fraction caps are breached.
    const decision = assessPreparedBatchValidation(records.length, invalid.length, contract);
    if (decision.hold || invalid.length === records.length) {
      throw new Error(
        `${options.name} quarantined: ${invalid.length} of ${records.length} records failed required-field or official-source URL validation (maximum ${contract.maximumInvalidRecordCount} and ${(contract.maximumInvalidRecordFraction * 100).toFixed(2)}%).`,
      );
    }
    console.warn(`⚠️ ${options.name}: skipping ${invalid.length} malformed record${invalid.length === 1 ? "" : "s"} (within quarantine tolerance).`);
    const bad = new Set(invalid.map((entry) => entry.record));
    records = records.filter((record) => !bad.has(record));
  }

  const canonicalCode = (value: string) => value.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const mismatched = records.filter((record) => canonicalCode(record.regulator) !== canonicalCode(contract.regulatorCode));
  if (mismatched.length > 0) {
    throw new Error(
      `${options.name} quarantined: ${mismatched.length} record${mismatched.length === 1 ? " has" : "s have"} a regulator code outside the ${contract.regulatorCode} source contract.`,
    );
  }

  const minimum = contract.minimumPreparedRecords;
  if (!flags.useTestData && !flags.limit && records.length < minimum) {
    throw new Error(
      `${options.name} quarantined: ${records.length} records were prepared, below the configured minimum of ${minimum}.`,
    );
  }
  return records;
}

/** The first reason a prepared record is unusable, or null. Names the failing field. */
export function describePreparedRecordFailure(record: DbReadyRecord): string | null {
  if (!record.contentHash) return "contentHash missing";
  if (!record.regulator) return "regulator missing";
  if (!record.firmIndividual) return "firmIndividual missing";
  if (!record.dateIssued) return "dateIssued missing";
  if (!record.sourceUrl) return "sourceUrl missing";
  if (record.amount !== null && (!Number.isFinite(record.amount) || record.amount < 0)) return `amount invalid (${record.amount})`;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(record.dateIssued)) return "dateIssued not YYYY-MM-DD";
  if (/<[^>]+>/.test(record.firmIndividual) || /^(?:navigation|main navigation|read more|cookie policy|page title)$/i.test(record.firmIndividual.trim())) return "firmIndividual contains markup or page chrome";
  if (!record.summary) return "summary missing";
  if (/<\/?(?:html|body|nav|script|style)[^>]*>/i.test(record.summary)) return "summary contains page markup";
  try {
    const source = new URL(record.sourceUrl);
    if (source.protocol !== "https:" && source.protocol !== "http:") return `sourceUrl protocol ${source.protocol}`;
  } catch {
    return "sourceUrl not a valid URL";
  }
  return null;
}

async function assertPreparedCountContinuity(
  sql: ReturnType<typeof createSqlClient>,
  options: RunnerOptions,
  contract: ResolvedScraperQualityContract,
  currentCount: number,
  currentLatestDate: string | null,
  flags: ReturnType<typeof getCliFlags>,
) {
  const maximumDrop = contract.maximumPreparedCountDropFraction;
  // Incremental public feeds are deliberately not complete archive snapshots:
  // comparing their recent-window batch with an earlier historical backfill
  // would quarantine healthy updates. Their non-zero/minimum batch and source
  // evidence gates still apply before any database write.
  if (flags.limit || flags.useTestData || contract.preparedBatchScope === "incremental") return;

  const previous = await sql`
    SELECT records_prepared::int AS count
      , latest_prepared_date::text AS latest_date
    FROM scraper_runs
    WHERE regulator = ${contract.regulatorCode}
      AND status = 'success'
      AND records_prepared IS NOT NULL
    ORDER BY started_at DESC
    LIMIT 1
  `.catch(() => []);
  const previousCount = Number(previous[0]?.count ?? 0);
  if (previousCount <= 0) return;

  const recordedLatestDate = previous[0]?.latest_date ? String(previous[0].latest_date) : null;
  const previousLatestDate = correctLatestDate(recordedLatestDate, options.correctedLatestDates);
  const decision = assessPreparedBatchContinuity(
    previousCount,
    currentCount,
    previousLatestDate,
    currentLatestDate,
    maximumDrop,
  );
  if (decision.dateRegressed) {
    throw new Error(
      `${options.name} quarantined: latest prepared date regressed from ${previousLatestDate} to ${currentLatestDate}.`,
    );
  }

  if (decision.countDropped) {
    throw new Error(
      `${options.name} quarantined: prepared record count fell from ${previousCount} to ${currentCount}, below the configured continuity floor of ${decision.floor}.`,
    );
  }
}

/** The right date for one an earlier run recorded wrongly; any other date is returned unchanged. */
export function correctLatestDate(recorded: string | null, corrections: Record<string, string> = {}): string | null {
  return recorded === null ? null : (corrections[recorded] ?? recorded);
}

/**
 * Pure continuity decision used by the runner before any enforcement upsert.
 * A date regression is always held; a count drop is held only below the
 * configured floor. Keeping this separate makes the data contract testable
 * without opening a database connection.
 */
export function assessPreparedBatchContinuity(
  previousCount: number,
  currentCount: number,
  previousLatestDate: string | null,
  currentLatestDate: string | null,
  maximumDropFraction: number,
) {
  const floor = Math.ceil(previousCount * (1 - maximumDropFraction));
  return {
    floor,
    dateRegressed: Boolean(
      currentLatestDate && previousLatestDate && currentLatestDate < previousLatestDate,
    ),
    countDropped: previousCount > 0 && currentCount < floor,
  };
}

async function insertScraperRun(
  sql: ReturnType<typeof createSqlClient>,
  options: RunnerOptions,
  contract: ResolvedScraperQualityContract,
  startedAt: Date,
): Promise<string | number> {
    const region = options.region ?? "Unknown";
    const runUrl = process.env.GITHUB_SERVER_URL && process.env.GITHUB_REPOSITORY && process.env.GITHUB_RUN_ID
      ? `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}`
      : null;

    const result = await sql`
      INSERT INTO scraper_runs (
        regulator, region, started_at, status, source, run_url,
        contract_version, source_class, feed_cadence, allow_zero_records,
        minimum_prepared_records, maximum_count_drop_fraction, stale_after_days,
        quality_status, heartbeat_at, running_timeout_minutes
      ) VALUES (
        ${contract.regulatorCode}, ${region}, ${startedAt.toISOString()}, 'running', 'github-actions', ${runUrl},
        ${contract.version}, ${contract.sourceClass}, ${contract.cadence}, ${contract.allowZeroRecords},
        ${contract.minimumPreparedRecords}, ${contract.maximumPreparedCountDropFraction}, ${contract.staleAfterDays},
        'unknown', ${startedAt.toISOString()}, ${contract.runningTimeoutMinutes}
      )
      RETURNING id
    `;

    if (result[0]?.id === undefined || result[0]?.id === null) {
      throw new Error(`${options.name} cannot promote because scraper run tracking did not return an id.`);
    }
    return result[0].id as string | number;
}

async function heartbeatScraperRun(
  sql: ReturnType<typeof createSqlClient> | null,
  runId: string | number | null,
) {
  if (!sql || runId === null) return;
  await sql`
    UPDATE scraper_runs
    SET heartbeat_at = now()
    WHERE id = ${runId} AND status = 'running'
  `;
}

async function updateScraperRun(
  sql: ReturnType<typeof createSqlClient>,
  runId: string | number,
  summary: ScraperRunSummary,
) {
  try {
    const finishedAt = new Date().toISOString();
    const durationMs = Date.now() - new Date(summary.startedAt).getTime();

    await sql`
      UPDATE scraper_runs
      SET
        finished_at = ${finishedAt},
        status = ${summary.status},
        records_prepared = ${summary.recordsPrepared},
        records_inserted = ${summary.inserted},
        records_updated = ${summary.updated},
        errors = ${summary.errors},
        records_quarantined = ${summary.recordsQuarantined},
        latest_prepared_date = ${summary.latestPreparedDate},
        reconciliation = ${sql.json(summary.reconciliation)},
        heartbeat_at = now(),
        error_message = ${summary.errorMessage},
        duration_ms = ${durationMs},
        quality_status = ${summary.qualityStatus},
        quarantine_reason = ${summary.qualityStatus === "quarantined" ? summary.errorMessage : null}
      WHERE id = ${runId}
    `;
  } catch (error) {
    console.error("Could not update the operational scraper run record", error);
    throw error;
  }
}

export function validatePreparedRecords(
  records: DbReadyRecord[],
  scraperRunId: string | number,
) {
  const valid: DbReadyRecord[] = [];
  const invalid: Array<{ record: DbReadyRecord; issues: ReturnType<typeof validateDiscoveryCandidate>["issues"] }> = [];
  // Rows whose ONLY problem is a headline-looking name: flagged and left out of the batch,
  // but they never count towards the quarantine/hold decision.
  const excluded: Array<{ record: DbReadyRecord; issues: ReturnType<typeof validateDiscoveryCandidate>["issues"] }> = [];
  for (const record of records) {
    const result = validateDiscoveryCandidate(record, scraperRunId);
    if (result.row) valid.push(record);
    else if (result.issues.every((issue) => issue.code === "headline_entity")) excluded.push({ record, issues: result.issues });
    else invalid.push({ record, issues: result.issues });
  }
  return { valid, invalid, excluded };
}

/** Batches smaller than this hold on a second bad record; a single bad record is persisted for review instead. */
export const SMALL_BATCH_SIZE = 20;

export function assessPreparedBatchValidation(
  prepared: number,
  quarantined: number,
  contract: Pick<ResolvedScraperQualityContract, "maximumInvalidRecordCount" | "maximumInvalidRecordFraction">,
) {
  const fraction = prepared > 0 ? quarantined / prepared : 0;
  const valid = prepared - quarantined;
  return {
    fraction,
    // `quarantined` is the TOTAL dropped by every validation pass, so the allowances never stack.
    // Hold when most of the batch is bad, when a small batch has more than one bad record, or when
    // corruption breaches both the absolute and proportional tolerances. The dropped rows are
    // persisted in the discovery queue for review.
    hold: quarantined > 0 && (
      quarantined >= valid
      || (prepared < SMALL_BATCH_SIZE && quarantined > 1)
      || (quarantined > contract.maximumInvalidRecordCount && fraction > contract.maximumInvalidRecordFraction)
    ),
  };
}

const REGULATOR_CODE_ALIASES: Array<[string, string]> = [
  ["Banca d'Italia", "BDI"],
  ["Czech National Bank", "CNBCZ"],
  ["Finanstilsynet Denmark", "FTDK"],
  ["Finanstilsynet Norway", "FTNO"],
  ["Finansinspektionen", "FISE"],
  ["FMA New Zealand", "FMANZ"],
  ["FMA Austria", "FMAAT"],
  ["ADGM FSRA", "FSRA"],
  ["SC Malaysia", "SC"],
  ["FSC Korea", "FSC-KR"],
];

const KNOWN_REGULATOR_CODES = [
  "AUSTRAC",
  "BaFin",
  "ACPR",
  "ASIC",
  "BCB",
  "BMA",
  "CBI",
  "CBN",
  "CBUAE",
  "CIRO",
  "CIMA",
  "CMVM",
  "CNBCZ",
  "CNMV",
  "CSSF",
  "CVM",
  "CYSEC",
  "DFSA",
  "ECB",
  "FIN-FSA",
  "FINCEN",
  "FINMA",
  "FINRA",
  "FMAAT",
  "FMANZ",
  "FSCA",
  "NGSEC",
  "FSMA",
  "FSRA",
  "GFSC",
  "HKMA",
  "IVASS",
  "JFSC",
  "MAS",
  "MFSA",
  "OCC",
  "OFAC",
  "OSC",
  "SEC",
  "SEBI",
  "SESC",
];

export function extractRegulatorCode(scraperName: string): string {
  for (const [alias, code] of REGULATOR_CODE_ALIASES) {
    if (scraperName.toLowerCase().includes(alias.toLowerCase())) {
      return code;
    }
  }

  for (const code of KNOWN_REGULATOR_CODES) {
    const escapedCode = code.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = new RegExp(`(^|[^A-Za-z0-9-])${escapedCode}([^A-Za-z0-9-]|$)`, "i");
    if (pattern.test(scraperName)) {
      return code === "FIN-FSA" ? "FINFSA" : code;
    }
  }

  const match = scraperName.match(/(?:[\p{Emoji}\s]+)?(\S+)/u);
  return match?.[1]?.replace(/[^A-Za-z-]/g, "") || "UNKNOWN";
}

export function isMissingRefreshFunction(error: unknown) {
  if (typeof error !== "object" || error === null || !("code" in error) || !("message" in error)) return false;
  const pgError = error as { code?: unknown; message?: unknown };
  return pgError.code === "42883"
    && typeof pgError.message === "string"
    && /\bfunction\s+(?:[a-z_][\w$]*\.)?refresh_all_fines\s*\(\)\s+does not exist\b/i.test(pgError.message);
}

async function refreshUnifiedView(sql: ReturnType<typeof createSqlClient>) {
  await withUnifiedViewRefreshLock(sql, async (conn) => {
    try {
      await conn`SELECT refresh_all_fines()`;
    } catch (error) {
      if (!isMissingRefreshFunction(error)) throw error;

      console.warn("⚠️ refresh_all_fines() is unavailable; falling back to an atomic blocking refresh of both views");
      await conn.begin(async (tx) => {
        await tx.unsafe("REFRESH MATERIALIZED VIEW all_regulatory_fines");
        await tx.unsafe("REFRESH MATERIALIZED VIEW all_regulatory_fines_canonical");
      });
    }
  });
}

async function writeScraperRunSummary(summary: ScraperRunSummary) {
  const outputFile = process.env.SCRAPER_RUN_SUMMARY_FILE?.trim();

  if (!outputFile) {
    return;
  }

  await mkdir(dirname(outputFile), { recursive: true });
  await writeFile(outputFile, `${JSON.stringify(summary, null, 2)}\n`, "utf8");
}

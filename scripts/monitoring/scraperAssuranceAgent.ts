import { emailSender } from "../../server/services/emailSender.js";
import { applyVerifiedQuietSources } from "./verifiedQuietSources.js";
import "dotenv/config";
import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import {
  buildLiveRegulatorHealthReport,
  getTargetLiveRegulatorCodes,
  type LiveRegulatorCadence,
  type LiveRegulatorHealthResult,
  type LiveRegulatorHealthSeverity,
} from "../scraper/lib/liveRegulatorHealth.js";
import {
  createSqlClient,
  requireDatabaseUrl,
} from "../scraper/lib/euFineHelpers.js";
import { loadLiveRegulatorStats } from "../scraper/checkLiveRegulatorFreshness.js";
import { resolveConnectionString } from '../lib/dbTarget.js';
import { getReviewedFmanzAmountEvents } from "../scraper/fmanzAmountAttribution.js";

type AssuranceStatus = LiveRegulatorHealthSeverity;
type AiTriageStatus = "skipped" | "success" | "error";

interface CliOptions {
  cadence: LiveRegulatorCadence | "all";
  json: boolean;
  outputFile: string | null;
  sesOutputFile: string | null;
  forceAi: boolean;
  noAi: boolean;
  exitCode: boolean;
}

export interface RecentScraperRun {
  regulator: string;
  status: string;
  startedAt: string;
  errorMessage: string | null;
  runUrl: string | null;
  recordsPrepared: number | null;
  heartbeatAt?: string | null;
}

export interface ScraperRunIssue {
  regulator: string;
  severity: Exclude<AssuranceStatus, "ok">;
  latestStatus: string;
  latestStartedAt: string;
  latestErrorMessage: string | null;
  consecutiveErrors: number;
  runUrl: string | null;
  message: string;
}

export interface AssuranceDecision {
  status: AssuranceStatus;
  alertRequired: boolean;
  shouldCallAi: boolean;
  criticalCount: number;
  actionRequiredCount: number;
  watchCount: number;
}

export interface AiTriageResult {
  status: AiTriageStatus;
  provider: string;
  model: string;
  summary: string;
  likelyCause: string | null;
  impactedRegulators: string[];
  nextAction: string | null;
  confidence: "low" | "medium" | "high" | null;
  usage: {
    inputTokens: number;
    outputTokens: number;
  } | null;
  costEstimateUsd: number;
  errorMessage: string | null;
}

export interface AssuranceReport {
  generatedAt: string;
  status: AssuranceStatus;
  cadence: LiveRegulatorCadence | "all";
  totals: {
    checked: number;
    ok: number;
    watch: number;
    actionRequired: number;
    critical: number;
    scraperRunIssues: number;
    reviewedAmountIssues: number;
  };
  health: LiveRegulatorHealthResult[];
  scraperRunIssues: ScraperRunIssue[];
  reviewedAmountIssues: ReviewedAmountRegressionIssue[];
  aiTriage: AiTriageResult;
  costEstimate: {
    provider: string;
    model: string;
    usd: number;
  };
  workflowUrl: string | null;
}

export interface ReviewedAmountSentinelRow {
  reviewedOrdinal: number;
  reviewedFirm: string;
  reviewedDate: string;
  recordId: string | null;
  publicCaseId: string | null;
  amountOriginal: number | string | null;
  currency: string | null;
  amountQuality: string | null;
  requiresAmountReview: boolean | null;
  trustedAmountGbp: number | string | null;
  amountVerificationUrl: string | null;
  amountOverrideReason: string | null;
}

export type ReviewedAmountRegressionReason =
  | "reviewed_source_identity_missing"
  | "reviewed_source_identity_ambiguous"
  | "reviewed_source_amount_changed"
  | "reviewed_source_currency_changed"
  | "reviewed_positive_amount_withheld";

export interface ReviewedAmountRegressionIssue {
  regulator: "FMANZ";
  reviewedCase: string;
  recordIds: string[];
  publicCaseIds: string[];
  reasonCode: ReviewedAmountRegressionReason;
  message: string;
}

const DEEPSEEK_PROVIDER = "deepseek";
const DEEPSEEK_MODEL = "deepseek-v4-flash";
const DEEPSEEK_BASE_URL = "https://api.deepseek.com";
const DEEPSEEK_INPUT_PER_MILLION_USD = 0.14;
const DEEPSEEK_OUTPUT_PER_MILLION_USD = 0.28;

function parseCliOptions(): CliOptions {
  const cadence = getStringArg("cadence");

  return {
    cadence: cadence === "daily" || cadence === "fragile" ? cadence : "all",
    json: process.argv.includes("--json"),
    outputFile: getStringArg("output"),
    sesOutputFile: getStringArg("ses-output"),
    forceAi: process.argv.includes("--force-ai"),
    noAi: process.argv.includes("--no-ai"),
    exitCode: process.argv.includes("--exit-code"),
  };
}

function getStringArg(name: string) {
  const prefix = `--${name}=`;
  const value = process.argv.find((arg) => arg.startsWith(prefix));
  return value ? value.slice(prefix.length).trim() : null;
}

export async function loadRecentScraperRuns(
  windowDays = 14,
): Promise<RecentScraperRun[]> {
  requireDatabaseUrl();
  const sql = createSqlClient();

  try {
    // A killed GitHub/browser process cannot run its finally block. Convert
    // stale leases to an explicit terminal error so the assurance feed never
    // leaves a regulator looking permanently `running`.
    await sql`
      UPDATE scraper_runs
      SET status = 'timed_out', quality_status = 'quarantined',
          finished_at = NOW(),
          error_message = COALESCE(error_message, 'Scraper run timed out after ' || COALESCE(running_timeout_minutes, 180)::text || ' minutes without a heartbeat.')
      WHERE status = 'running'
        AND COALESCE(heartbeat_at, started_at) < NOW() - make_interval(mins => COALESCE(running_timeout_minutes, 180))
    `;
    const rows = await sql`
      SELECT
        regulator,
        status,
        started_at::text AS "startedAt",
        error_message AS "errorMessage",
        run_url AS "runUrl",
        records_prepared::int AS "recordsPrepared",
        heartbeat_at::text AS "heartbeatAt"
      FROM scraper_runs
      WHERE started_at > NOW() - make_interval(days => ${windowDays})
      ORDER BY regulator ASC, started_at DESC
    `;

    return rows.map((row) => ({
      regulator: String(row.regulator),
      status: String(row.status),
      startedAt: String(row.startedAt),
      errorMessage: row.errorMessage ? redactText(String(row.errorMessage)) : null,
      runUrl: row.runUrl ? String(row.runUrl) : null,
      recordsPrepared:
        row.recordsPrepared === null || row.recordsPrepared === undefined
          ? null
          : Number(row.recordsPrepared),
      heartbeatAt: row.heartbeatAt ? String(row.heartbeatAt) : null,
    }));
  } catch (error) {
    console.warn(
      `Could not load recent scraper_runs data: ${error instanceof Error ? error.message : String(error)}`,
    );
    return [];
  } finally {
    await sql.end();
  }
}

/**
 * Read-only guard for the eight independently reviewed positive FMANZ source
 * events. It deliberately does not baseline other FMANZ rows, held events, or
 * manual/null cases. No source values are written or restored here.
 */
export async function loadReviewedAmountSentinelRows(): Promise<ReviewedAmountSentinelRow[]> {
  const reviewedEvents = getReviewedFmanzAmountEvents();
  const sql = createSqlClient();

  try {
    return await sql.begin("read only", async (tx) => {
      const txSql = tx as unknown as typeof sql;
      await txSql`SET LOCAL statement_timeout = 30000`;
      const reviewedJson = txSql.json(reviewedEvents.map((event, reviewedOrdinal) => ({
        reviewedOrdinal,
        firm: event.firm,
        event_date: event.date,
        amount: event.amount,
        currency: event.currency,
        sourceUrl: event.sourceUrl,
        noticeUrl: event.noticeUrl,
      })));
      const rows = await txSql<ReviewedAmountSentinelRow[]>`
        WITH reviewed AS (
          SELECT *
          FROM jsonb_to_recordset(${reviewedJson}::jsonb) AS item(
            "reviewedOrdinal" integer,
            firm text,
            event_date date,
            amount numeric,
            currency text,
            "sourceUrl" text,
            "noticeUrl" text
          )
        )
        SELECT
          reviewed."reviewedOrdinal" AS "reviewedOrdinal",
          reviewed.firm AS "reviewedFirm",
          reviewed.event_date::text AS "reviewedDate",
          trusted.id::text AS "recordId",
          trusted.public_case_id::text AS "publicCaseId",
          trusted.amount_original::text AS "amountOriginal",
          trusted.currency AS "currency",
          trusted.amount_quality AS "amountQuality",
          trusted.requires_amount_review AS "requiresAmountReview",
          trusted.trusted_amount_gbp::text AS "trustedAmountGbp",
          trusted.amount_verification_url AS "amountVerificationUrl",
          trusted.amount_override_reason AS "amountOverrideReason"
        FROM reviewed
        LEFT JOIN public.all_regulatory_fines_trusted AS trusted
          ON upper(trusted.regulator) = 'FMANZ'
         AND regexp_replace(lower(trim(trusted.firm_individual)), '[[:space:]]+', ' ', 'g')
           = regexp_replace(lower(trim(reviewed.firm)), '[[:space:]]+', ' ', 'g')
         AND trusted.date_issued::date = reviewed.event_date
         AND public.normalise_regulatory_evidence_url(trusted.source_url)
           = public.normalise_regulatory_evidence_url(reviewed."sourceUrl")
         AND public.normalise_regulatory_evidence_url(trusted.notice_url)
           = public.normalise_regulatory_evidence_url(reviewed."noticeUrl")
        ORDER BY reviewed."reviewedOrdinal", trusted.id
      `;

      return rows;
    });
  } finally {
    await sql.end();
  }
}

export function buildReviewedAmountRegressionIssues(
  rows: ReviewedAmountSentinelRow[],
): ReviewedAmountRegressionIssue[] {
  const expected = getReviewedFmanzAmountEvents();
  const rowsByOrdinal = new Map<number, ReviewedAmountSentinelRow[]>();
  for (const row of rows) {
    rowsByOrdinal.set(row.reviewedOrdinal, [
      ...(rowsByOrdinal.get(row.reviewedOrdinal) ?? []),
      row,
    ]);
  }

  const issues: ReviewedAmountRegressionIssue[] = [];
  const addIssue = (
    event: (typeof expected)[number],
    reasonCode: ReviewedAmountRegressionReason,
    currentRows: ReviewedAmountSentinelRow[] = [],
  ) => {
    issues.push({
      regulator: "FMANZ",
      reviewedCase: `${event.firm} (${event.date})`,
      recordIds: currentRows.flatMap((row) => row.recordId ? [row.recordId] : []).slice(0, 3),
      publicCaseIds: currentRows.flatMap((row) => row.publicCaseId ? [row.publicCaseId] : []).slice(0, 3),
      reasonCode,
      message: `${event.firm} (${event.date}) no longer matches its reviewed positive amount contract (${reasonCode}).`,
    });
  };

  expected.forEach((event, reviewedOrdinal) => {
    const matchingRows = (rowsByOrdinal.get(reviewedOrdinal) ?? [])
      .filter((row) => row.recordId !== null);
    if (matchingRows.length === 0) {
      addIssue(event, "reviewed_source_identity_missing");
      return;
    }
    if (matchingRows.length > 1) {
      addIssue(event, "reviewed_source_identity_ambiguous", matchingRows);
      return;
    }

    const [row] = matchingRows;
    if (!row) return;

    const trustedAmount = Number(row.trustedAmountGbp);
    const trustedPositive = Number.isFinite(trustedAmount) && trustedAmount > 0;
    const verifiedManualOverride = row.amountQuality === "verified_override"
      && Boolean(row.amountVerificationUrl?.trim())
      && Boolean(row.amountOverrideReason?.trim())
      && row.requiresAmountReview !== true
      && trustedPositive;
    if (verifiedManualOverride) return;

    // A recorded decision that the sum is not a fine (a payment under an undertaking) is an answer, not drift.
    const decidedNotAFine = row.amountQuality === "not_disclosed"
      && row.amountOriginal === null
      && Boolean(row.amountVerificationUrl?.trim())
      && Boolean(row.amountOverrideReason?.trim());
    if (decidedNotAFine) return;

    if (Number(row.amountOriginal) !== event.amount) {
      addIssue(event, "reviewed_source_amount_changed", matchingRows);
      return;
    }
    if ((row.currency ?? "").trim().toUpperCase() !== event.currency.toUpperCase()) {
      addIssue(event, "reviewed_source_currency_changed", matchingRows);
      return;
    }
    if (row.requiresAmountReview === true || !trustedPositive) {
      addIssue(event, "reviewed_positive_amount_withheld", matchingRows);
    }
  });

  return issues.slice(0, expected.length);
}

export function isStaleRunningRun(
  run: Pick<RecentScraperRun, "status" | "startedAt" | "heartbeatAt">,
  now = Date.now(),
  timeoutMinutes = 180,
) {
  if (run.status !== "running") return false;
  const timestamp = run.heartbeatAt || run.startedAt;
  return now - new Date(timestamp).getTime() > timeoutMinutes * 60_000;
}

export function buildAlertFingerprint(report: Pick<AssuranceReport, "status" | "health" | "scraperRunIssues" | "reviewedAmountIssues">) {
  const health = report.health
    .filter((result) => result.severity !== "ok")
    .map((result) => `${result.regulator}:${result.severity}:${result.message}`)
    .sort();
  const runs = report.scraperRunIssues
    .map((issue) => `${issue.regulator}:${issue.severity}:${issue.latestErrorMessage || issue.message}`)
    .sort();
  const amountIssues = report.reviewedAmountIssues
    .map((issue) => `${issue.regulator}:${issue.reviewedCase}:${issue.reasonCode}:${issue.recordIds.join(",")}`)
    .sort();
  return `${report.status}|${[...health, ...runs, ...amountIssues].join("|")}`;
}

export function shouldSendQuietAlert(input: {
  status: AssuranceStatus;
  fingerprint: string;
  previousStatus: string | null;
  previousFingerprint: string | null;
}) {
  const previousFromFingerprint = input.previousFingerprint?.split("|", 1)[0];
  const normalisePrevious = (status: string | null) =>
    status === "warning" ? "action_required" : status === "healthy" ? "ok" : status;
  const previousStatus = ["critical", "action_required", "watch", "ok"].includes(previousFromFingerprint || "")
    ? previousFromFingerprint
    : normalisePrevious(input.previousStatus);
  const actionable = input.status === "critical" || input.status === "action_required";
  if (!actionable) return previousStatus === "critical" || previousStatus === "action_required";
  return input.fingerprint !== input.previousFingerprint || input.status !== previousStatus;
}

export function buildScraperRunIssues(
  runs: RecentScraperRun[],
  health: LiveRegulatorHealthResult[] = [],
): ScraperRunIssue[] {
  const byRegulator = new Map<string, RecentScraperRun[]>();
  const healthByRegulator = new Map(
    health.map((result) => [result.regulator.toUpperCase(), result]),
  );
  for (const run of runs) {
    const key = run.regulator.toUpperCase();
    byRegulator.set(key, [...(byRegulator.get(key) ?? []), run]);
  }

  const issues: ScraperRunIssue[] = [];

  for (const [regulator, regulatorRuns] of byRegulator.entries()) {
    const ordered = [...regulatorRuns].sort(
      (left, right) =>
        new Date(right.startedAt).getTime() -
        new Date(left.startedAt).getTime(),
    );
    const latest = ordered[0];
    const recentTwo = ordered.slice(0, 2);
    const consecutiveErrors = recentTwo.filter(
      (run) => ["error", "timed_out"].includes(run.status),
    ).length;

    if (!latest || !["error", "timed_out"].includes(latest.status)) {
      continue;
    }

    const isConsecutiveFailure =
      recentTwo.length >= 2 &&
      recentTwo.every((run) => ["error", "timed_out"].includes(run.status));
    const liveHealth = healthByRegulator.get(regulator);
    const liveDataIsHealthy = liveHealth?.severity === "ok";
    // A source that refuses automated visits cannot be repaired here, so it is listed
    // as a watch item for 14 days. After that, or once its data is out of date (checked
    // separately from these runs), someone has to act.
    const blockedSource = /^\[blocked\]/i.test(latest.errorMessage ?? "");
    const answeredRecently = ordered.some((run) => run.status === "success"
      && new Date(latest.startedAt).getTime() - new Date(run.startedAt).getTime() <= 14 * 86_400_000);
    // A recent case is not proof the collector is still reaching the source.
    // Even for a healthy archive, escalate after a full window without a successful run.
    const overdue = isConsecutiveFailure && !answeredRecently;
    const severity =
      overdue || (isConsecutiveFailure && !liveDataIsHealthy && !blockedSource) ? "action_required" : "watch";

    issues.push({
      regulator,
      severity,
      latestStatus: latest.status,
      latestStartedAt: latest.startedAt,
      latestErrorMessage: latest.errorMessage,
      consecutiveErrors,
      runUrl: latest.runUrl,
      message: blockedSource
        ? `${regulator} source is blocked (${severity === "action_required" ? "action required" : "watch item"}): ${(latest.errorMessage ?? "").replace(/^\[blocked\]\s*/i, "").slice(0, 160)}`
        : overdue
        ? `${regulator} has failed its two most recent scraper runs with no success recorded in the last 14 days.`
        : isConsecutiveFailure && !liveDataIsHealthy
        ? `${regulator} has failed its two most recent scraper runs.`
        : isConsecutiveFailure
          ? `${regulator} has failed its two most recent scraper runs, but live data remains inside the source health contract.`
        : `${regulator} failed its latest scraper run but has not yet crossed the consecutive-failure threshold.`,
    });
  }

  return issues.sort((left, right) => {
    const severityRank = { action_required: 0, critical: 0, watch: 1 };
    return (
      severityRank[left.severity] - severityRank[right.severity] ||
      left.regulator.localeCompare(right.regulator)
    );
  });
}

export function buildAssuranceDecision(
  health: LiveRegulatorHealthResult[],
  scraperRunIssues: ScraperRunIssue[],
  options: { forceAi?: boolean; noAi?: boolean } = {},
  reviewedAmountIssues: ReviewedAmountRegressionIssue[] = [],
): AssuranceDecision {
  const criticalCount =
    health.filter((result) => result.severity === "critical").length +
    scraperRunIssues.filter((issue) => issue.severity === "critical").length;
  const actionRequiredCount =
    health.filter((result) => result.severity === "action_required").length +
    scraperRunIssues.filter((issue) => issue.severity === "action_required")
      .length + reviewedAmountIssues.length;
  const watchCount =
    health.filter((result) => result.severity === "watch").length +
    scraperRunIssues.filter((issue) => issue.severity === "watch").length;
  const status: AssuranceStatus =
    criticalCount > 0
      ? "critical"
      : actionRequiredCount > 0
        ? "action_required"
        : watchCount > 0
          ? "watch"
          : "ok";
  const alertRequired = status === "critical" || status === "action_required";
  const aiTriageRequired =
    health.some((result) => result.severity === "critical" || result.severity === "action_required") ||
    scraperRunIssues.some((issue) => issue.severity === "critical" || issue.severity === "action_required");

  return {
    status,
    alertRequired,
    shouldCallAi:
      !options.noAi &&
      (options.forceAi || aiTriageRequired) &&
      getMaxAiCallsPerRun() > 0,
    criticalCount,
    actionRequiredCount,
    watchCount,
  };
}

export function redactText(value: string) {
  return value
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[redacted-email]")
    .replace(/(postgres(?:ql)?:\/\/)[^\s@]+@/gi, "$1[redacted]@")
    .replace(/(api[_-]?key|token|secret|password)=([^&\s]+)/gi, "$1=[redacted]")
    .replace(/\b[A-Za-z0-9_-]{32,}\b/g, "[redacted-token]");
}

export function buildDeepSeekMessages(input: {
  status: AssuranceStatus;
  health: LiveRegulatorHealthResult[];
  scraperRunIssues: ScraperRunIssue[];
  workflowUrl: string | null;
}) {
  const maxInputTokens = getNumberEnv("AI_TRIAGE_MAX_INPUT_TOKENS", 30000);
  const payload = {
    status: input.status,
    workflowUrl: input.workflowUrl,
    actionRequiredHealth: input.health
      .filter((result) =>
        ["critical", "action_required"].includes(result.severity),
      )
      .slice(0, 25)
      .map(compactHealthResult),
    watchHealth: input.health
      .filter((result) => result.severity === "watch")
      .slice(0, 25)
      .map(compactHealthResult),
    scraperRunIssues: input.scraperRunIssues.slice(0, 25),
  };
  const redactedPayload = redactText(JSON.stringify(payload, null, 2));
  const maxChars = Math.max(2000, maxInputTokens * 4);
  const compactPayload =
    redactedPayload.length > maxChars
      ? `${redactedPayload.slice(0, maxChars)}\n[truncated]`
      : redactedPayload;

  return [
    {
      role: "system",
      content:
        "You triage regulator scraper monitoring for RegActions. Return JSON only with keys: summary, likelyCause, impactedRegulators, nextAction, confidence. Keep it operational and concise. Do not invent facts outside the payload.",
    },
    {
      role: "user",
      content: compactPayload,
    },
  ];
}

/**
 * DeepSeek can reject otherwise harmless regulator text when a source error or
 * enforcement title trips its content-risk filter.  A retry must therefore
 * contain only typed monitoring facts, never the rejected free-form strings.
 */
export function buildDeepSeekSafeRetryMessages(input: {
  status: AssuranceStatus;
  health: LiveRegulatorHealthResult[];
  scraperRunIssues: ScraperRunIssue[];
}) {
  const payload = {
    status: input.status,
    health: input.health
      .filter((result) => result.severity !== "ok")
      .slice(0, 25)
      .map((result) => ({
        regulator: result.regulator,
        severity: result.severity,
        cadence: result.cadence,
        records: result.recordCount,
        ageDays: result.ageDays,
        staleAfterDays: result.freshnessWindowDays,
      })),
    scraperRuns: input.scraperRunIssues.slice(0, 25).map((issue) => ({
      regulator: issue.regulator,
      severity: issue.severity,
      consecutiveErrors: issue.consecutiveErrors,
    })),
  };

  return [
    {
      role: "system",
      content:
        "Summarise these typed scraper-health metrics. Return JSON only with keys: summary, likelyCause, impactedRegulators, nextAction, confidence. Do not infer enforcement content.",
    },
    { role: "user", content: JSON.stringify(payload) },
  ];
}

function compactHealthResult(result: LiveRegulatorHealthResult) {
  return {
    regulator: result.regulator,
    status: result.status,
    severity: result.severity,
    cadence: result.cadence,
    records: result.recordCount,
    latest: result.latestRecordDate,
    futureRecordCount: result.futureRecordCount,
    latestFutureRecordDate: result.latestFutureRecordDate,
    ageDays: result.ageDays,
    staleAfterDays: result.freshnessWindowDays,
    minimumHealthyRecords: result.minimumHealthyRecords,
    sourceContract: result.sourceContractSummary,
    operatorAction: result.operatorAction,
    message: result.message,
  };
}

export async function runAiTriage(input: {
  status: AssuranceStatus;
  health: LiveRegulatorHealthResult[];
  scraperRunIssues: ScraperRunIssue[];
  workflowUrl: string | null;
}): Promise<AiTriageResult> {
  const provider = process.env.AI_TRIAGE_PROVIDER?.trim() || DEEPSEEK_PROVIDER;
  const model = process.env.AI_TRIAGE_MODEL?.trim() || DEEPSEEK_MODEL;

  if (provider !== DEEPSEEK_PROVIDER) {
    return skippedAi(provider, model, `Unsupported AI_TRIAGE_PROVIDER: ${provider}`);
  }

  const apiKey = process.env.DEEPSEEK_API_KEY?.trim();
  if (!apiKey) {
    return skippedAi(provider, model, "DEEPSEEK_API_KEY is not configured");
  }

  const messages = buildDeepSeekMessages(input);
  const maxOutputTokens = getNumberEnv("AI_TRIAGE_MAX_OUTPUT_TOKENS", 1200);

  try {
    const request = (requestMessages: ReturnType<typeof buildDeepSeekMessages>) =>
      fetch(`${DEEPSEEK_BASE_URL}/chat/completions`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          messages: requestMessages,
          response_format: { type: "json_object" },
          temperature: 0.1,
          max_tokens: maxOutputTokens,
        }),
        signal: AbortSignal.timeout(30_000),
      });

    let response = await request(messages);

    if (!response.ok) {
      const body = await response.text();
      if (response.status === 400 && /content exists risk/i.test(body)) {
        response = await request(buildDeepSeekSafeRetryMessages(input));
      } else {
        throw new Error(
          `DeepSeek request failed with HTTP ${response.status}: ${redactText(body).slice(0, 500)}`,
        );
      }
    }

    if (!response.ok) {
      const body = await response.text();
      throw new Error(
        `DeepSeek safe retry failed with HTTP ${response.status}: ${redactText(body).slice(0, 500)}`,
      );
    }

    const body = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    const content = body.choices?.[0]?.message?.content?.trim() || "{}";
    const parsed = parseAiJson(content);
    const inputTokens = Number(body.usage?.prompt_tokens ?? 0);
    const outputTokens = Number(body.usage?.completion_tokens ?? 0);

    return {
      status: "success",
      provider,
      model,
      summary: getOptionalString(parsed.summary) || "AI triage completed.",
      likelyCause: getOptionalString(parsed.likelyCause),
      impactedRegulators: Array.isArray(parsed.impactedRegulators)
        ? parsed.impactedRegulators.map(String)
        : [],
      nextAction: getOptionalString(parsed.nextAction),
      confidence: normalizeConfidence(parsed.confidence),
      usage: {
        inputTokens,
        outputTokens,
      },
      costEstimateUsd: estimateDeepSeekCost(inputTokens, outputTokens),
      errorMessage: null,
    };
  } catch (error) {
    return {
      status: "error",
      provider,
      model,
      summary: "AI triage failed; use deterministic findings.",
      likelyCause: null,
      impactedRegulators: [],
      nextAction: null,
      confidence: null,
      usage: null,
      costEstimateUsd: 0,
      errorMessage: error instanceof Error ? error.message : String(error),
    };
  }
}

function parseAiJson(content: string) {
  try {
    return JSON.parse(content) as Record<string, unknown>;
  } catch {
    return {
      summary: redactText(content).slice(0, 1000),
      likelyCause: null,
      impactedRegulators: [],
      nextAction: null,
      confidence: "low",
    };
  }
}

function normalizeConfidence(value: unknown): "low" | "medium" | "high" | null {
  return value === "low" || value === "medium" || value === "high"
    ? value
    : null;
}

function getOptionalString(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function skippedAi(provider: string, model: string, reason: string): AiTriageResult {
  return {
    status: "skipped",
    provider,
    model,
    summary: reason,
    likelyCause: null,
    impactedRegulators: [],
    nextAction: null,
    confidence: null,
    usage: null,
    costEstimateUsd: 0,
    errorMessage: null,
  };
}

export function estimateDeepSeekCost(inputTokens: number, outputTokens: number) {
  return Number(
    (
      (inputTokens / 1_000_000) * DEEPSEEK_INPUT_PER_MILLION_USD +
      (outputTokens / 1_000_000) * DEEPSEEK_OUTPUT_PER_MILLION_USD
    ).toFixed(6),
  );
}

export function buildSesEmailInput(report: AssuranceReport, toAddress: string, options: { recovered?: boolean } = {}) {
  const recovered = options.recovered === true;
  const subjectPrefix =
    recovered ? "RECOVERED" : report.status === "critical" ? "CRITICAL" : "SCRAPER ALERT";
  const findings = [
    ...report.health
      .filter((result) =>
        ["critical", "action_required"].includes(result.severity),
      )
      .map(
        (result) =>
          `- ${result.regulator}: ${result.severity} (${result.message})`,
      ),
    ...report.scraperRunIssues
      .filter((issue) =>
        ["critical", "action_required"].includes(issue.severity),
      )
      .map((issue) => `- ${issue.regulator}: ${issue.message}`),
    ...report.reviewedAmountIssues
      .map((issue) => `- ${issue.reviewedCase} [${issue.recordIds.join(", ") || "identity not found"}]: ${issue.message}`),
  ];

  const body = [
    "RegActions Scraper Assurance Agent",
    "",
    `Status: ${report.status}`,
    `Checked: ${report.totals.checked}`,
    `Action required: ${report.totals.actionRequired}`,
    `Critical: ${report.totals.critical}`,
    `Watch-only: ${report.totals.watch}`,
    "",
    "Deterministic findings:",
    recovered ? "- All previously actionable scraper findings have recovered." : findings.length > 0 ? findings.join("\n") : "- None",
    "",
    "AI triage:",
    `- Status: ${report.aiTriage.status}`,
    `- Summary: ${report.aiTriage.summary}`,
    report.aiTriage.likelyCause
      ? `- Likely cause: ${report.aiTriage.likelyCause}`
      : null,
    report.aiTriage.nextAction
      ? `- Next action: ${report.aiTriage.nextAction}`
      : null,
    report.aiTriage.confidence
      ? `- Confidence: ${report.aiTriage.confidence}`
      : null,
    "",
    `Estimated AI cost this run: $${report.costEstimate.usd.toFixed(6)}`,
    report.workflowUrl ? `Workflow: ${report.workflowUrl}` : null,
    `Generated: ${report.generatedAt}`,
  ]
    .filter((line): line is string => line !== null)
    .join("\n");

  return {
    Source: emailSender(),
    Destination: {
      ToAddresses: [toAddress],
    },
    Message: {
      Subject: {
        Data: recovered
          ? "RECOVERED: RegActions scraper assurance findings cleared"
          : `${subjectPrefix}: RegActions scraper assurance requires action`,
      },
      Body: {
        Text: {
          Data: body,
        },
      },
    },
  };
}

function getMaxAiCallsPerRun() {
  return getNumberEnv(
    "AI_TRIAGE_MAX_CALLS_PER_RUN",
    getNumberEnv("AI_TRIAGE_MAX_CALLS_PER_DAY", 1),
  );
}

function getNumberEnv(name: string, fallback: number) {
  const raw = process.env[name]?.trim();
  if (!raw) {
    return fallback;
  }

  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

async function writeJsonFile(path: string | null, value: unknown) {
  if (!path) {
    return;
  }

  await writeFile(path, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

export async function main() {
  const options = parseCliOptions();
  const rows = await loadLiveRegulatorStats();
  const targetCodes = getTargetLiveRegulatorCodes(options.cadence);
  const recentRuns = await loadRecentScraperRuns(
    options.cadence === "fragile" ? 30 : 14,
  );
  const health = applyVerifiedQuietSources(
    buildLiveRegulatorHealthReport(rows, options.cadence).filter((result) =>
      targetCodes.includes(result.regulator),
    ),
    recentRuns,
  );
  const scraperRunIssues = buildScraperRunIssues(recentRuns, health);
  const reviewedAmountIssues = buildReviewedAmountRegressionIssues(
    await loadReviewedAmountSentinelRows(),
  );
  const decision = buildAssuranceDecision(health, scraperRunIssues, options, reviewedAmountIssues);
  const workflowUrl = process.env.WORKFLOW_URL?.trim() || null;
  const aiTriage = decision.shouldCallAi
    ? await runAiTriage({
        status: decision.status,
        health,
        scraperRunIssues,
        workflowUrl,
      })
    : skippedAi(
        process.env.AI_TRIAGE_PROVIDER?.trim() || DEEPSEEK_PROVIDER,
        process.env.AI_TRIAGE_MODEL?.trim() || DEEPSEEK_MODEL,
        decision.alertRequired
          ? "AI triage disabled by configuration"
          : "No action-required scraper findings",
      );

  const report: AssuranceReport = {
    generatedAt: new Date().toISOString(),
    status: decision.status,
    cadence: options.cadence,
    totals: {
      checked: health.length,
      ok: health.filter((result) => result.severity === "ok").length,
      watch: decision.watchCount,
      actionRequired: decision.actionRequiredCount,
      critical: decision.criticalCount,
      scraperRunIssues: scraperRunIssues.length,
      reviewedAmountIssues: reviewedAmountIssues.length,
    },
    health,
    scraperRunIssues,
    reviewedAmountIssues,
    aiTriage,
    costEstimate: {
      provider: aiTriage.provider,
      model: aiTriage.model,
      usd: aiTriage.costEstimateUsd,
    },
    workflowUrl,
  };

  const alertFingerprint = buildAlertFingerprint(report);
  const previousAlertState = await loadAlertState();
  const sendAlert = shouldSendQuietAlert({
    status: report.status,
    fingerprint: alertFingerprint,
    previousStatus: previousAlertState?.lastStatus ?? null,
    previousFingerprint: previousAlertState?.lastFingerprint ?? null,
  });

  await writeJsonFile(options.outputFile, report);

  const recovered = !decision.alertRequired && sendAlert;
  if (sendAlert && options.sesOutputFile) {
    await writeJsonFile(
      options.sesOutputFile,
      buildSesEmailInput(
        report,
        process.env.ALERT_EMAIL?.trim() || "ademola@memaconsultants.com",
        { recovered },
      ),
    );
  }
  await persistAlertState(report.status, alertFingerprint, sendAlert);

  if (options.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(
      `Scraper assurance status: ${report.status} (${report.totals.checked} checked, ${report.totals.actionRequired} action required, ${report.totals.critical} critical, ${report.totals.watch} watch-only)`,
    );
    console.log(`AI triage: ${report.aiTriage.status}`);
    console.log(`Estimated AI cost: $${report.costEstimate.usd.toFixed(6)}`);
  }

  if (options.exitCode && decision.alertRequired) {
    process.exitCode = 1;
  }
}

async function loadAlertState() {
  if (!resolveConnectionString()?.trim()) return null;
  const sql = createSqlClient();
  try {
    const [row] = await sql`
      SELECT last_status AS "lastStatus", last_fingerprint AS "lastFingerprint"
      FROM public.ops_alert_state WHERE singleton = true
    `;
    return row ? { lastStatus: String(row.lastStatus), lastFingerprint: row.lastFingerprint ? String(row.lastFingerprint) : null } : null;
  } catch {
    return null;
  } finally {
    await sql.end();
  }
}

async function persistAlertState(status: AssuranceStatus, fingerprint: string, sent: boolean) {
  if (!resolveConnectionString()?.trim()) return;
  const sql = createSqlClient();
  try {
    const state = status === "critical" ? "critical" : status === "action_required" || status === "watch" ? "warning" : "healthy";
    await sql`
      INSERT INTO public.ops_alert_state (singleton, last_status, last_fingerprint, last_alerted_at, last_checked_at, last_recovered_at, last_delivery_status)
      VALUES (true, ${state}, ${fingerprint}, ${sent ? new Date().toISOString() : null}, now(), ${state === "healthy" ? new Date().toISOString() : null}, ${sent ? "sent" : "skipped"})
      ON CONFLICT (singleton) DO UPDATE SET
        last_status = EXCLUDED.last_status,
        last_fingerprint = EXCLUDED.last_fingerprint,
        last_alerted_at = COALESCE(EXCLUDED.last_alerted_at, ops_alert_state.last_alerted_at),
        last_checked_at = now(),
        last_recovered_at = CASE WHEN EXCLUDED.last_status = 'healthy' THEN now() ELSE ops_alert_state.last_recovered_at END,
        last_delivery_status = EXCLUDED.last_delivery_status,
        updated_at = now()
    `;
  } catch {
    // Monitoring must remain usable when the optional state table has not yet
    // been migrated; the report and SES artifact still provide evidence.
  } finally {
    await sql.end();
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((error) => {
    console.error(
      `Scraper assurance agent failed: ${error instanceof Error ? error.message : String(error)}`,
    );
    process.exit(1);
  });
}

import { emailSender } from "../../server/services/emailSender.js";
import { sectorSql } from "../../server/services/sectorSql.js";
import { SECTOR_GROUPS } from "../../src/data/sectorGroups.js";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { SESClient, SendEmailCommand } from "@aws-sdk/client-ses";
import { getSqlClient, type SqlClient } from "../../server/db.js";
import { enqueueDigestItem } from "../../server/services/emailDigest.js";
import { FIRST_SEEN_CTE_DEFINITION, freshRowCondition, freshWindowDays } from "../../server/services/freshRows.js";
import { countryWatchFragment, scoreUpdateFragment, monitorResultsFragment, monitorSmokeEmail } from "../../server/services/emailTemplates/alerts.js";
import { resolvePageWatch, watchTopics, type PageWatch, type WatchTopic } from "../../src/data/pageWatch.js";
import { countrySnapshot, explainChanges, nextBaseline, snapshotChanges, type CountrySnapshot } from "../../src/data/countryWatchSnapshot.js";

import { watchlistHref } from "../../src/data/countryList.js";
import { lastFinishedUpdate, scoreUpdateSummary } from "../../src/data/scoreUpdates.js";

interface MonitorRow extends Record<string, unknown> {
  id: string;
  email: string;
  label: string;
  scope: { path?: string; topics?: unknown; baseline?: Record<string, CountrySnapshot>; lastUpdate?: string } | string;
  frequency: "daily" | "weekly" | "monthly";
  management_token: string;
  last_run_at: string | null;
  created_at?: string | Date;
}

interface MonitorResultRow extends Record<string, unknown> {
  canonical_case_id: string;
  regulator: string;
  firm_individual: string;
  date_issued: string;
  breach_type: string | null;
  created_at: string;
}

const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL?.trim() || "https://regactions.com";

export function buildMonitorScopeQuery(path: string, lastRunAt: string | null, monitorCadenceDays = 1) {
  const url = new URL(path, BASE_URL);
  const conditions: string[] = [];
  const values: unknown[] = [];
  const add = (sql: string, value: unknown) => {
    values.push(value);
    conditions.push(sql.replace("?", `$${values.length}`));
  };
  const csv = (name: string) => (url.searchParams.get(name) || "").split(",").map((value) => value.trim()).filter(Boolean);
  const routeRegulator = url.pathname.match(/^\/regulators\/([^/]+)/)?.[1]?.toUpperCase();
  const regulators = [...new Set([
    ...(routeRegulator ? [routeRegulator] : []),
    ...csv("regulator"),
    ...csv("regulators"),
  ].filter((value) => value && value !== "All"))];
  const years = [...new Set([...csv("year"), ...csv("years")].map(Number).filter(Number.isFinite))];
  const themes = [...new Set([...csv("theme"), ...csv("themes"), ...csv("breachCategory")].filter((value) => value !== "All"))];

  // Codes are stored as each source writes them ("BaFin"), so compare in capitals.
  if (regulators.length) add("upper(regulator) = ANY(?::text[])", [...new Set(regulators.map((value) => value.toUpperCase()))]);
  if (years.length) add("year_issued = ANY(?::int[])", years);
  if (themes.length) add(`EXISTS (
    SELECT 1 FROM jsonb_array_elements_text(
      COALESCE(CASE WHEN jsonb_typeof(breach_categories) = 'string' THEN (breach_categories #>> '{}')::jsonb ELSE breach_categories END, '[]'::jsonb)
    ) AS category(value) WHERE category.value = ANY(?::text[])
  )`, themes);

  const scalarFilters: Array<[string, string, (value: string) => unknown]> = [
    ["country", "country_code = ANY(?::text[])", value => value.split(",")],
    ["sector", csv("sector").length > 1 ? `${sectorSql} = ANY(?::text[])` : SECTOR_GROUPS.includes(url.searchParams.get("sector") ?? "") ? `${sectorSql} = ?` : "firm_category = ?", value => value.includes(",") ? value.split(",") : value],
    ["minAmount", "trusted_amount_gbp >= ?", Number],
    ["maxAmount", "trusted_amount_gbp <= ?", Number],
  ];
  for (const [name, condition, transform] of scalarFilters) {
    const raw = url.searchParams.get(name);
    if (raw && raw !== "All") {
      const value = transform(raw);
      if (typeof value !== "number" || Number.isFinite(value)) add(condition, value);
    }
  }

  const query = url.searchParams.get("q")?.trim();
  if (query) {
    values.push(`%${query}%`);
    const parameter = `$${values.length}`;
    conditions.push(`(firm_individual ILIKE ${parameter} OR summary ILIKE ${parameter} OR breach_type ILIKE ${parameter} OR regulator ILIKE ${parameter})`);
  }

  const baseWhere = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  let newWhere = baseWhere;
  const newValues = [...values];
  if (lastRunAt) {
    newValues.push(lastRunAt);
    // Shared "genuinely new" rule: created since the last run AND decided
    // recently AND not part of a regulator's first load (see freshRows.ts).
    newWhere += `${newWhere ? " AND" : "WHERE"} ${freshRowCondition({
      alias: "monitor_rows",
      sinceSql: `$${newValues.length}::timestamptz`,
      windowDays: freshWindowDays(monitorCadenceDays),
    })}`;
  }
  return { baseWhere, values, newWhere, newValues };
}

async function loadMonitorResults(sql: SqlClient, monitor: MonitorRow) {
  const scope = typeof monitor.scope === "string" ? JSON.parse(monitor.scope) : monitor.scope;
  const path = typeof scope?.path === "string" ? scope.path : "/search";
  const query = buildMonitorScopeQuery(path, monitor.last_run_at, { daily: 1, weekly: 7, monthly: 31 }[monitor.frequency] ?? 1);
  const [total] = await sql(
    `SELECT COUNT(*)::int AS count FROM public.all_regulatory_fines_trusted ${query.baseWhere}`,
    query.values,
  );
  const rows = monitor.last_run_at
    ? await sql(
      `WITH ${FIRST_SEEN_CTE_DEFINITION}
       SELECT public_case_id AS canonical_case_id, regulator, firm_individual, date_issued::text, breach_type, created_at::text
       FROM public.all_regulatory_fines_trusted AS monitor_rows ${query.newWhere}
       ORDER BY created_at DESC, date_issued DESC LIMIT 10`,
      query.newValues,
    ) as MonitorResultRow[]
    : [];
  const [newCount] = monitor.last_run_at
    ? await sql(
      `WITH ${FIRST_SEEN_CTE_DEFINITION} SELECT COUNT(*)::int AS count FROM public.all_regulatory_fines_trusted AS monitor_rows ${query.newWhere}`,
      query.newValues,
    )
    : [{ count: 0 }];
  return { path, total: Number(total?.count ?? 0), newCount: Number(newCount?.count ?? 0), rows };
}

async function queueMonitorEmail(sql: SqlClient, monitor: MonitorRow, results: Awaited<ReturnType<typeof loadMonitorResults>>) {
  const manageUrl = `${BASE_URL}/monitor?token=${encodeURIComponent(monitor.management_token)}`;
  const scopeUrl = `${BASE_URL}${results.path}`;
  const fragment = monitorResultsFragment({
    label: monitor.label,
    newCount: results.newCount,
    rows: results.rows.map((row) => ({
      firm: row.firm_individual,
      regulator: row.regulator,
      date: row.date_issued,
      breachType: row.breach_type,
    })),
    scopeUrl,
    manageUrl,
    unsubscribeUrl: `${manageUrl}&action=unsubscribe`,
  });
  const queued = await enqueueDigestItem(sql, {
    recipient: monitor.email,
    audience: "customer",
    cadence: monitor.frequency,
    category: "saved-monitor",
    fingerprint: `${monitor.id}:${results.rows.map((row) => row.canonical_case_id).sort().join(":")}`,
    subject: `${results.newCount} new result${results.newCount === 1 ? "" : "s"}: ${monitor.label}`,
    html: fragment.html,
    text: `${monitor.label}\n\n${fragment.text}`,
  });
  return queued?.id ? String(queued.id) : null;
}

/**
 * Compare the watched country pages with what the watcher was last told. The
 * first run after confirmation only records today's answers.
 */
export function countryWatchResult(watch: PageWatch, baseline: Record<string, CountrySnapshot> | undefined, topics: WatchTopic[] | null = null) {
  const next: Record<string, CountrySnapshot> = {};
  const changes = watch.countries.flatMap((country) => {
    const today = countrySnapshot(country);
    const before = baseline?.[country.iso2];
    next[country.iso2] = before ? nextBaseline(before, today) : today;
    // A change they did not ask about still moves the baseline, so it is never sent late as news.
    if (!before) return [];
    return explainChanges(snapshotChanges(country.name, before, today, country.iso2), country.iso2, before, today)
      .filter((change) => !topics || topics.includes(change.topic));
  });
  return { changes, baseline: next, first: !baseline };
}

async function processCountryWatch(sql: SqlClient, monitor: MonitorRow, watch: PageWatch) {
  const scope = typeof monitor.scope === "string" ? JSON.parse(monitor.scope) : monitor.scope;
  const result = countryWatchResult(watch, scope.baseline, watchTopics(scope.topics));
  let messageId: string | null = null;
  if (result.changes.length) {
    const manageUrl = `${BASE_URL}/monitor?token=${encodeURIComponent(monitor.management_token)}`;
    const fragment = countryWatchFragment({
      label: watch.label,
      changes: result.changes,
      pageUrl: `${BASE_URL}${watchlistHref(watch.path)}`,
      manageUrl,
      unsubscribeUrl: `${manageUrl}&action=unsubscribe`,
      list: watch.kind === "list",
    });
    const [first] = result.changes;
    const queued = await enqueueDigestItem(sql, {
      recipient: monitor.email,
      audience: "customer",
      cadence: monitor.frequency,
      category: "country-watch",
      fingerprint: `${monitor.id}:${result.changes.map((change) => `${change.country}|${change.what}|${change.after}`).join(";")}`.slice(0, 500),
      subject: result.changes.length === 1 ? `${first.country}: ${first.what} changed` : `${watch.label.charAt(0).toUpperCase()}${watch.label.slice(1)}: ${result.changes.length} changes`,
      html: fragment.html,
      text: fragment.text,
    });
    messageId = queued?.id ? String(queued.id) : null;
  }
  const notified = result.changes.length > 0;
  await sql(
    `UPDATE public.monitor_profiles
     SET scope = jsonb_set(scope, '{baseline}', $2::text::jsonb), last_run_at = now(), new_item_count = $3,
         baseline_established_at = COALESCE(baseline_established_at, now()),
         last_notified_at = CASE WHEN $4::boolean THEN now() ELSE last_notified_at END,
         last_notification_message_id = CASE WHEN $4::boolean THEN $5 ELSE last_notification_message_id END,
         last_delivery_status = CASE WHEN $4::boolean THEN 'notification_queued' WHEN $6::boolean THEN 'baseline_set' ELSE last_delivery_status END,
         last_error = NULL, updated_at = now()
     WHERE id = $1::uuid`,
    [monitor.id, JSON.stringify(result.baseline), result.changes.length, notified, messageId, result.first],
  );
  // Logged after the baseline is saved: a logging fault must not repeat the email.
  if (notified) {
    await sql(
      `INSERT INTO public.monitor_delivery_log (monitor_id, delivery_kind, delivery_status, provider, message_id)
       VALUES ($1::uuid, 'notification', 'queued', 'digest_outbox', $2)`,
      [monitor.id, messageId],
    );
  }
  return notified;
}

/**
 * The monthly score update, sent once the month has finished. The first run only
 * notes where we are, so signing up never sends an old month.
 */
async function processScoreUpdate(sql: SqlClient, monitor: MonitorRow, today = new Date().toISOString().slice(0, 10)) {
  const scope = typeof monitor.scope === "string" ? JSON.parse(monitor.scope) : monitor.scope;
  const update = lastFinishedUpdate(today);
  const latest = update?.month ?? "";
  // Someone who joined while that month was still running was promised it, even if this is their first check.
  const seen = scope.lastUpdate ?? (monitor.created_at && today.slice(8) <= "07" && new Date(monitor.created_at).toISOString().slice(0, 7) <= latest ? "" : latest);
  const due = Boolean(update) && seen < latest;
  let messageId: string | null = null;
  if (due && update) {
    const manageUrl = `${BASE_URL}/monitor?token=${encodeURIComponent(monitor.management_token)}`;
    // eligible_local_date participates in the outbox unique key. A retry after
    // midnight (e.g. the profile update failed) must target the very same item.
    const [year, month] = update.month.split("-").map(Number);
    const eligibleLocalDate = new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
    const fragment = scoreUpdateFragment({
      title: update.title, summary: scoreUpdateSummary(update), moves: update.moves,
      pageUrl: `${BASE_URL}${update.path}`, manageUrl, unsubscribeUrl: `${manageUrl}&action=unsubscribe`,
    });
    const queued = await enqueueDigestItem(sql, {
      recipient: monitor.email, audience: "customer", cadence: "daily", category: "country-watch",
      eligibleLocalDate,
      fingerprint: `${monitor.id}:score-update:${update.month}`,
      subject: `Country scores, ${update.title}: ${update.moves.length || "no"} ${update.moves.length === 1 ? "move" : "moves"}`,
      html: fragment.html, text: fragment.text,
    });
    messageId = queued?.id ? String(queued.id) : null;
  }
  await sql(
    `UPDATE public.monitor_profiles
     SET scope = jsonb_set(scope, '{lastUpdate}', to_jsonb($2::text)), last_run_at = now(), new_item_count = $3,
         baseline_established_at = COALESCE(baseline_established_at, now()),
         last_notified_at = CASE WHEN $4::boolean THEN now() ELSE last_notified_at END,
         last_notification_message_id = CASE WHEN $4::boolean THEN $5 ELSE last_notification_message_id END,
         last_delivery_status = CASE WHEN $4::boolean THEN 'notification_queued' ELSE last_delivery_status END,
         last_error = NULL, updated_at = now()
     WHERE id = $1::uuid`,
    [monitor.id, latest, due ? update!.moves.length : 0, due, messageId],
  );
  if (due) {
    await sql(
      `INSERT INTO public.monitor_delivery_log (monitor_id, delivery_kind, delivery_status, provider, message_id)
       VALUES ($1::uuid, 'notification', 'queued', 'digest_outbox', $2)`,
      [monitor.id, messageId],
    );
  }
  return due;
}

export function buildMonitorSmokeMessage(monitor: Pick<MonitorRow, "label"> & { email?: string }) {
  const { subject, html, text } = monitorSmokeEmail({ label: monitor.label, recipient: monitor.email });
  return { subject, text, html };
}

async function sendMonitorSmokeEmail(ses: SESClient, monitor: MonitorRow) {
  const message = buildMonitorSmokeMessage(monitor);
  const delivery = await ses.send(new SendEmailCommand({
    Source: emailSender(),
    Destination: { ToAddresses: [monitor.email] },
    Message: {
      Subject: { Data: message.subject, Charset: "UTF-8" },
      Body: {
        Html: { Data: message.html, Charset: "UTF-8" },
        Text: { Data: message.text, Charset: "UTF-8" },
      },
    },
  }));
  return delivery.MessageId ?? null;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "GET" && req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const expected = process.env.CRON_SECRET?.trim();
  const supplied = req.headers.authorization?.replace(/^Bearer\s+/i, "").trim();
  if (!expected || supplied !== expected) return res.status(401).json({ error: "Unauthorised" });
  if (!process.env.AWS_ACCESS_KEY_ID?.trim() || !process.env.AWS_SECRET_ACCESS_KEY?.trim()) {
    return res.status(503).json({ error: "Monitor email delivery is not configured" });
  }

  const sql = getSqlClient();
  const ses = new SESClient({
    region: process.env.AWS_SES_REGION?.trim() || "eu-west-2",
    credentials: {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID.trim(),
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY.trim(),
    },
  });
  const mode = req.query.mode === "smoke" ? "smoke" : "process";
  const monitorId = typeof req.query.monitorId === "string" ? req.query.monitorId : "";
  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (mode === "smoke") {
    if (!uuidPattern.test(monitorId)) {
      return res.status(400).json({ error: "A valid monitorId is required for smoke delivery" });
    }
    const [monitor] = await sql(
      `SELECT id::text, email, label, scope, frequency, management_token::text, last_run_at::text
       FROM public.monitor_profiles WHERE id = $1::uuid AND status = 'active' LIMIT 1`,
      [monitorId],
    ) as MonitorRow[];
    if (!monitor) return res.status(404).json({ error: "Active monitor not found" });
    try {
      const messageId = await sendMonitorSmokeEmail(ses, monitor);
      await sql(
        `UPDATE public.monitor_profiles SET last_delivery_status = 'smoke_sent', last_error = NULL, updated_at = now()
         WHERE id = $1::uuid`,
        [monitor.id],
      );
      await sql(
        `INSERT INTO public.monitor_delivery_log (
           monitor_id, delivery_kind, delivery_status, provider, message_id
         ) VALUES ($1::uuid, 'smoke', 'sent', 'ses', $2)`,
        [monitor.id, messageId],
      );
      return res.status(200).json({ processed: 1, smokeSent: true, messageId });
    } catch (error) {
      const message = (error instanceof Error ? error.message : String(error)).slice(0, 1000);
      await sql(
        `UPDATE public.monitor_profiles SET last_delivery_status = 'smoke_failed', last_error = $2, updated_at = now()
         WHERE id = $1::uuid`,
        [monitor.id, message],
      );
      await sql(
        `INSERT INTO public.monitor_delivery_log (
           monitor_id, delivery_kind, delivery_status, provider, error_message
         ) VALUES ($1::uuid, 'smoke', 'failed', 'ses', $2)`,
        [monitor.id, message],
      );
      return res.status(502).json({ processed: 1, smokeSent: false, error: "Monitor smoke delivery failed" });
    }
  }

  const monitors = await sql(
    `SELECT id::text, email, label, scope, frequency, management_token::text, last_run_at::text, created_at
     FROM public.monitor_profiles
     WHERE status = 'active'
       AND (last_run_at IS NULL
         OR (frequency = 'daily' AND last_run_at <= now() - interval '20 hours')
         OR (frequency = 'weekly' AND last_run_at <= now() - interval '6 days 20 hours')
         OR (frequency = 'monthly' AND last_run_at <= now() - interval '1 month')
         -- Looked at daily, so it goes out as the month ends and not a month after sign-up.
         OR (scope->>'path' = '/countries/score-updates' AND last_run_at <= now() - interval '20 hours'))
     ORDER BY last_run_at ASC NULLS FIRST LIMIT 500`,
  ) as MonitorRow[];

  let notified = 0;
  let failed = 0;
  for (const monitor of monitors) {
    try {
      const scope = typeof monitor.scope === "string" ? JSON.parse(monitor.scope) : monitor.scope;
      const watch = resolvePageWatch(typeof scope?.path === "string" ? scope.path : "");
      if (watch?.countries.length) {
        if (await processCountryWatch(sql, monitor, watch)) notified += 1;
        continue;
      }
      if (watch?.kind === "scores") {
        if (await processScoreUpdate(sql, monitor)) notified += 1;
        continue;
      }
      const results = await loadMonitorResults(sql, monitor);
      let messageId: string | null = null;
      if (monitor.last_run_at && results.newCount > 0) {
        await sql(
          `UPDATE public.monitor_profiles
           SET last_notification_attempt_at = now(), notification_attempts = notification_attempts + 1, updated_at = now()
           WHERE id = $1::uuid`,
          [monitor.id],
        );
        messageId = await queueMonitorEmail(sql, monitor, results);
        await sql(
          `INSERT INTO public.monitor_delivery_log (
             monitor_id, delivery_kind, delivery_status, provider, message_id
           ) VALUES ($1::uuid, 'notification', 'queued', 'digest_outbox', $2)`,
          [monitor.id, messageId],
        );
        notified += 1;
      }
      await sql(
        `UPDATE public.monitor_profiles SET last_run_at = now(), last_result_count = $2, new_item_count = $3,
         last_notified_at = CASE WHEN $3::int > 0 AND $4::boolean THEN now() ELSE last_notified_at END,
         baseline_established_at = CASE WHEN $5::boolean THEN COALESCE(baseline_established_at, now()) ELSE baseline_established_at END,
         last_notification_message_id = CASE WHEN $4::boolean THEN $6 ELSE last_notification_message_id END,
         last_delivery_status = CASE
           WHEN $4::boolean THEN 'notification_queued'
           WHEN $5::boolean THEN 'baseline_set'
           ELSE last_delivery_status
         END,
         last_error = NULL, updated_at = now() WHERE id = $1::uuid`,
        [
          monitor.id,
          results.total,
          results.newCount,
          Boolean(monitor.last_run_at && results.newCount > 0),
          !monitor.last_run_at,
          messageId,
        ],
      );
    } catch (error) {
      failed += 1;
      const message = (error instanceof Error ? error.message : String(error)).slice(0, 1000);
      await sql(
        `UPDATE public.monitor_profiles
         SET last_delivery_status = 'notification_failed', last_error = $2, updated_at = now()
         WHERE id = $1::uuid`,
        [monitor.id, message],
      );
      await sql(
        `INSERT INTO public.monitor_delivery_log (
           monitor_id, delivery_kind, delivery_status, provider, error_message
         ) VALUES ($1::uuid, 'notification', 'failed', 'ses', $2)`,
        [monitor.id, message],
      );
    }
  }
  return res.status(failed ? 207 : 200).json({ processed: monitors.length, notified, failed });
}

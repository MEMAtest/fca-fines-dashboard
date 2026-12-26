// REGACTIONS_EXPECTED_DB_HOST and REGACTIONS_EXPECTED_DB_NAME must both be set.
// Run: node_modules/.bin/tsx scripts/developer-api/commercial-week.ts
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import { describeDbTarget, resolveConnectionString } from "../lib/dbTarget.js";

export function weekBoundaries(now = new Date()) {
  const end = new Date(now);
  end.setUTCHours(0, 0, 0, 0);
  end.setUTCDate(end.getUTCDate() - (end.getUTCDay() + 6) % 7);
  return [14, 7, 0].map(days => new Date(end.getTime() - days * 86400000).toISOString());
}

export function guardedUrl() {
  const url = resolveConnectionString();
  const target = describeDbTarget(url);
  if (!url || !target?.host || !target.database || target.host !== process.env.REGACTIONS_EXPECTED_DB_HOST ||
      target.database !== process.env.REGACTIONS_EXPECTED_DB_NAME) throw new Error("Missing or mismatched DB target");
  return url;
}

// Match the management exclusions, including MEMA's unspaced email domain.
export const exclusions = "(test|rehearsal|internal|example|regactions|demo|synthetic|smoke|sandbox|localhost|mema[. -]?consultants|playwright|headless|selenium|puppeteer|automation|e2e|crawler|spider|bot\\M)";
export const weeklySql = `
WITH apps AS (
  SELECT id, created_at FROM developer_api_applications
  WHERE created_at < $2 AND concat_ws(' ',organisation_name,contact_name,contact_email) !~* $3
), linked AS (
  SELECT a.id AS app_id, k.id AS key_id, k.client_id, k.created_at
  FROM developer_api_keys k JOIN developer_api_clients c ON c.id=k.client_id
  JOIN apps a ON a.id=coalesce(k.application_id,c.application_id)
  WHERE (c.application_id IS NULL OR c.application_id=a.id)
    AND k.created_at >= a.created_at AND k.created_at < $2
    AND concat_ws(' ',c.organisation_name,c.contact_name,c.contact_email,k.label) !~* $3
), calls AS (
  SELECT l.app_id FROM developer_api_usage_events u
  JOIN linked l ON l.key_id=u.api_key_id AND l.client_id=u.client_id
  WHERE u.outcome='allowed' AND u.occurred_at>=l.created_at AND u.occurred_at >= $1
    AND u.occurred_at < $2 AND coalesce(u.user_agent,'') !~* $3
)
SELECT count(*)::int AS applications,
       count(*) FILTER (WHERE id IN (SELECT app_id FROM linked))::int AS with_key,
       count(*) FILTER (WHERE id IN (SELECT app_id FROM calls))::int AS with_allowed_use,
       (SELECT count(*)::int FROM calls) AS allowed_calls_all_linked_cohorts,
       (SELECT count(*)::int FROM board_pack_leads
          WHERE created_at >= $1 AND created_at < $2 AND consent_given
          AND concat_ws(' ',organisation,name,work_email,user_agent) !~* $3) AS separate_board_pack_leads
FROM apps WHERE created_at >= $1`;

async function main() {
  const url = guardedUrl();
  // Preserve the configured transport policy, including certificate checks.
  const db = postgres(url, { max: 1, connect_timeout: 8 });
  try {
    const dates = weekBoundaries();
    const weeks = await db.begin("isolation level repeatable read read only", async tx => {
      if ((await tx.unsafe("SHOW transaction_read_only"))[0].transaction_read_only !== "on") throw new Error("Read guard");
      await tx.unsafe("SET LOCAL statement_timeout = 15000");
      const reports = [];
      for (const i of [0, 1]) {
        const [counts] = await tx.unsafe(weeklySql, [dates[i], dates[i + 1], exclusions]);
        reports.push({ from: dates[i], untilExclusive: dates[i + 1], ...counts });
      }
      return reports;
    });
    console.log(JSON.stringify({
      basis: "Completed UTC weeks, oldest first. New application cohorts measured through their own week end. Total linked calls include older cohorts. Known test/internal traffic filtered; not people, downloads or sales.",
      weeks,
    }, null, 2));
  } finally { await db.end(); }
}
if (fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch(() => { console.error("Report unavailable. Check target, read permissions and connectivity."); process.exitCode = 1; });
}

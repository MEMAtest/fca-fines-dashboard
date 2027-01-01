import crypto from 'node:crypto';
import { getSqlClient } from '../db.js';
import type { PageVisit } from './visitDetails.js';
import { summariseOrigins } from './visitOrigins.js';
import { loadRecentViews } from './visitorSplit.js';

let ensured = false;

function hashText(input: string | undefined | null) {
  return crypto.createHash('sha256').update(input || 'unknown').digest('hex');
}

async function ensureTable() {
  if (ensured) return;
  const sql = getSqlClient();
  await sql`
    CREATE TABLE IF NOT EXISTS fca_pageviews (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      path TEXT NOT NULL,
      user_agent_hash TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_fca_pageviews_created ON fca_pageviews (created_at DESC);`;
  await sql`CREATE INDEX IF NOT EXISTS idx_fca_pageviews_path ON fca_pageviews (path);`;
  ensured = true;
}

export async function recordPageview(path: string, userAgent?: string, visit?: PageVisit) {
  await ensureTable();
  const sql = getSqlClient();
  const uaHash = hashText(userAgent);
  await sql`INSERT INTO fca_pageviews (path, user_agent_hash, country_code, city, source_host, campaign, device, visitor_day, team, network, network_kind)
    VALUES (${path}, ${uaHash}, ${visit?.country ?? null}, ${visit?.city ?? null}, ${visit?.source ?? null}, ${visit?.campaign ?? null}, ${visit?.device ?? null}, ${visit?.visitorDay ?? null}, ${visit?.team ?? false}, ${visit?.network?.name ?? null}, ${visit?.network?.kind ?? null})`;
}

export interface DailySummary {
  /** Views that could be people. Robots and our own testing are counted apart. */
  totalPageviews: number;
  otherPageviews: number;
  topPaths: Array<{ path: string; hits: number }>;
  /** Visits by country and by how they arrived. One visit is one visitor on one day. */
  countries: Array<{ code: string; visits: number }>;
  sources: Array<{ name: string; visits: number }>;
  latestNotice: { firm: string; amount: number; date: string } | null;
}

export async function getDailySummary(since: Date): Promise<DailySummary> {
  await ensureTable();
  const sql = getSqlClient();
  const views = await loadRecentViews(sql, since);
  const people = views.filter((view) => view.kind === 'people');
  const hits = new Map<string, number>();
  for (const view of people) hits.set(view.path, (hits.get(view.path) ?? 0) + 1);

  const origins = summariseOrigins(people, new Set());

  const latestRows = (await sql`
    SELECT firm_individual, amount, date_issued
    FROM fca_fines
    WHERE date_issued >= (NOW() - INTERVAL '1 day')
    ORDER BY date_issued DESC, amount DESC
    LIMIT 1
  `) as any[];
  const latestNotice = latestRows[0];

  return {
    totalPageviews: people.length,
    otherPageviews: views.length - people.length,
    topPaths: [...hits].map(([path, count]) => ({ path, hits: count })).sort((a, b) => b.hits - a.hits).slice(0, 5),
    countries: origins.countries.slice(0, 6).map(({ code, visits }) => ({ code, visits })),
    sources: origins.sources.slice(0, 5).map(({ name, visits }) => ({ name, visits })),
    latestNotice: latestNotice
      ? {
          firm: latestNotice.firm_individual,
          amount: Number(latestNotice.amount) || 0,
          date: new Date(latestNotice.date_issued).toISOString().slice(0, 10),
        }
      : null,
  };
}

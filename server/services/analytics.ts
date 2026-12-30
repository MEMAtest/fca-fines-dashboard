import crypto from 'node:crypto';
import { getSqlClient } from '../db.js';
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

export async function recordPageview(path: string, userAgent?: string) {
  await ensureTable();
  const sql = getSqlClient();
  const uaHash = hashText(userAgent);
  await sql`INSERT INTO fca_pageviews (path, user_agent_hash) VALUES (${path}, ${uaHash})`;
}

export interface DailySummary {
  /** Views that could be people. Robots and our own testing are counted apart. */
  totalPageviews: number;
  otherPageviews: number;
  topPaths: Array<{ path: string; hits: number }>;
  latestNotice: { firm: string; amount: number; date: string } | null;
}

export async function getDailySummary(since: Date): Promise<DailySummary> {
  await ensureTable();
  const sql = getSqlClient();
  const views = await loadRecentViews(sql, since);
  const people = views.filter((view) => view.kind === 'people');
  const hits = new Map<string, number>();
  for (const view of people) hits.set(view.path, (hits.get(view.path) ?? 0) + 1);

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
    latestNotice: latestNotice
      ? {
          firm: latestNotice.firm_individual,
          amount: Number(latestNotice.amount) || 0,
          date: new Date(latestNotice.date_issued).toISOString().slice(0, 10),
        }
      : null,
  };
}

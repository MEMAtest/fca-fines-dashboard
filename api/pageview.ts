import type { VercelRequest, VercelResponse } from '@vercel/node';
import { recordPageview } from '../server/services/analytics.js';
import { isOwnAutomation, isRobot } from '../server/services/ownAutomation.js';
import { getSqlClient } from '../server/db.js';
import { describePageVisit } from '../server/services/visitDetails.js';
import { findNetwork } from '../server/services/visitNetwork.js';
import { canonicalizeAnalyticsPath } from '../src/utils/analyticsPath.js';

function sanitizePath(input: unknown): string {
  let raw = typeof input === 'string' ? input : String(input ?? '');
  raw = raw.trim();
  if (!raw) return '/';

  // If we accidentally receive a full URL, keep only the path component.
  if (/^https?:\/\//i.test(raw)) {
    try {
      raw = new URL(raw).pathname;
    } catch {
      raw = '/';
    }
  }

  // Strip query/hash to avoid persisting PII.
  raw = raw.split('?')[0]?.split('#')[0] ?? '/';
  if (!raw.startsWith('/')) raw = `/${raw}`;

  // Remove control characters and collapse multiple slashes.
  raw = raw.replace(/[\u0000-\u001F\u007F]/g, '').replace(/\/{2,}/g, '/');

  // Keep paths bounded in size.
  if (raw.length > 2048) raw = raw.slice(0, 2048);

  return canonicalizeAnalyticsPath(raw || '/');
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  if (isOwnAutomation(req.headers) || isRobot(req.headers)) return res.status(204).end();

  try {
    // RUNway sends this when one of us opens the visitor report, so our own visits that day are not counted as a visitor's.
    const team = req.query?.team === '1';
    // Anybody could put this address in a page of their own, to have its readers left out of our figures.
    if (team && !/^https:\/\/(www\.)?memaconsultants\.com(\/|$)/.test(String(req.headers.referer ?? ''))) return res.status(204).end();
    const path = team ? '/ops' : sanitizePath(req.query?.path as string);
    const userAgent = req.headers['user-agent'] || '';
    const network = team ? null : await findNetwork(getSqlClient(), req.headers);
    await recordPageview(path, Array.isArray(userAgent) ? userAgent[0] : userAgent, { ...describePageVisit(req.headers, req.query), network, team });
    res.status(204).end();
  } catch (error) {
    console.error('Pageview logging failed', error);
    res.status(500).json({ success: false, error: 'Unable to log pageview' });
  }
}

import type { VercelRequest, VercelResponse } from '@vercel/node';
import { authoriseDeveloperApiRequest, setDeveloperApiCache } from '../../server/services/developerApiAccess.js';
import { listFines } from '../../server/services/fcaFines.js';

/** The whole list in one call, so it needs a registered key. Our own pages use /api/site/fca-fines/list. */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const access = await authoriseDeveloperApiRequest(req, res, '/api/fca-fines/list');
  if (!access) return;
  setDeveloperApiCache(res, access);
  try {
    const year = Number((req.query?.year as string) ?? '0');
    const limit = Math.min(Number((req.query?.limit as string) ?? '500'), 5000);
    const data = await listFines(year, limit);
    res.status(200).json({ success: true, data });
  } catch (error) {
    console.error('Vercel list endpoint error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch fines' });
  }
}

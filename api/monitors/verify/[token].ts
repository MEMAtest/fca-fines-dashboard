import type { VercelRequest, VercelResponse } from "@vercel/node";
import { randomUUID } from "node:crypto";
import { getSqlClient } from "../../../server/db.js";
import { recordProductFunnelEvent } from "../../../server/services/productFunnel.js";
import { buildProductFunnelEvent } from "../../../src/utils/productAnalyticsContract.js";
import { resolvePageWatch } from "../../../src/data/pageWatch.js";

const sql = getSqlClient();
const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL?.trim() || "https://regactions.com";
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });
  const token = String(req.query.token || "");
  if (!UUID_PATTERN.test(token)) return res.redirect(`${BASE_URL}/monitor?status=invalid`);
  const [monitor] = await sql`
    UPDATE public.monitor_profiles
    SET status = 'active', last_delivery_status = 'verified', updated_at = now(),
        scope = CASE WHEN jsonb_typeof(scope->'pendingTopics') = 'array'
            THEN jsonb_set(scope - 'pendingTopics'::text, '{topics}', scope->'pendingTopics')
          WHEN jsonb_typeof(scope->'pendingTopics') = 'null' THEN scope - 'pendingTopics'::text - 'topics'::text
          ELSE scope END
    WHERE verification_token = ${token}::uuid
      AND verification_expires_at > now()
      AND status IN ('pending', 'active', 'paused')
    RETURNING management_token, frequency, scope->>'path' AS path
  `.catch(() => []);
  if (!monitor) return res.redirect(`${BASE_URL}/monitor?status=invalid`);
  const watch = resolvePageWatch(String(monitor.path ?? ""));
  const funnelEvent = buildProductFunnelEvent("monitor_verified", {
    surface: watch ? `watch_${watch.kind}` : "monitor_modal",
    frequency: monitor.frequency,
  }, randomUUID());
  if (funnelEvent) await recordProductFunnelEvent(funnelEvent, sql).catch(() => undefined);
  return res.redirect(`${BASE_URL}/monitor?token=${monitor.management_token}&status=verified`);
}

import { createHash } from "node:crypto";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { getSqlClient } from "../../server/db.js";
import { resolvePageWatch, watchTopics } from "../../src/data/pageWatch.js";

const sql = getSqlClient();
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Swap the countries on a list. The baseline of a country that stays is kept; a new one starts from today. */
async function saveList(res: VercelResponse, token: string, path: string) {
  const watch = resolvePageWatch(path);
  if (watch?.kind !== "list") return res.status(400).json({ error: "Choose at least one country" });
  const [current] = await sql`SELECT id::text, email, scope->>'path' AS path FROM public.monitor_profiles WHERE management_token = ${token}::uuid AND status <> 'unsubscribed'`;
  if (!current) return res.status(404).json({ error: "Monitor not found" });
  if (resolvePageWatch(String(current.path ?? ""))?.kind !== "list") return res.status(400).json({ error: "These emails are not about a list of countries" });
  const scopeHash = createHash("sha256").update(JSON.stringify({ path: watch.path })).digest("hex");
  const [same] = await sql`SELECT id::text, status FROM public.monitor_profiles WHERE email = ${current.email} AND scope_hash = ${scopeHash} AND id <> ${current.id}::uuid`;
  if (same?.status === "active" || same?.status === "paused") return res.status(409).json({ error: "You already have another list with exactly these countries" });
  // A request that was never confirmed, or was stopped, must not hold on to the address of a live list.
  if (same) await sql`UPDATE public.monitor_profiles SET scope_hash = scope_hash || ':' || id::text, status = 'unsubscribed', updated_at = now() WHERE id = ${same.id}::uuid`;
  const [monitor] = await sql`
    UPDATE public.monitor_profiles
    SET scope = jsonb_set(scope, '{path}', to_jsonb(${watch.path}::text)), scope_hash = ${scopeHash}, label = ${watch.label}, updated_at = now()
    WHERE id = ${current.id}::uuid
    RETURNING id, label, scope, frequency, status, last_run_at, last_result_count, new_item_count`;
  return res.status(200).json({ monitor });
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const token = String(req.query.token || req.body?.token || "");
  if (!UUID_PATTERN.test(token)) return res.status(400).json({ error: "A valid management token is required" });
  if (req.method === "GET") {
    const [monitor] = await sql`SELECT id, label, scope, frequency, status, last_run_at, last_result_count, new_item_count, created_at FROM public.monitor_profiles WHERE management_token = ${token}::uuid`;
    return monitor ? res.status(200).json({ monitor }) : res.status(404).json({ error: "Monitor not found" });
  }
  if (req.method === "PATCH") {
    const status = req.body?.status === "paused" ? "paused" : req.body?.status === "active" ? "active" : null;
    const frequency = ["daily", "weekly", "monthly"].includes(req.body?.frequency) ? req.body.frequency : null;
    // "All topics" is stored as no list, so a topic added later is included.
    const choosing = Array.isArray(req.body?.topics) && req.body.topics.length > 0;
    const topics = choosing ? watchTopics(req.body.topics) : null;
    if (typeof req.body?.list === "string") return saveList(res, token, req.body.list);
    if (!status && !frequency && !choosing) return res.status(400).json({ error: "No valid update supplied" });
    const [monitor] = await sql`UPDATE public.monitor_profiles SET status = COALESCE(${status}, status), frequency = COALESCE(${frequency}, frequency), scope = CASE WHEN ${choosing}::boolean THEN (scope - 'topics') || ${JSON.stringify(topics ? { topics } : {})}::jsonb ELSE scope END, updated_at = now() WHERE management_token = ${token}::uuid RETURNING id, label, scope, frequency, status, last_run_at, last_result_count, new_item_count`;
    return monitor ? res.status(200).json({ monitor }) : res.status(404).json({ error: "Monitor not found" });
  }
  if (req.method === "DELETE") {
    const [monitor] = await sql`UPDATE public.monitor_profiles SET status = 'unsubscribed', updated_at = now() WHERE management_token = ${token}::uuid RETURNING id`;
    // An alert already waiting for tomorrow's send must not follow the goodbye.
    if (monitor) await sql`UPDATE public.email_digest_outbox SET status = 'suppressed', updated_at = now() WHERE status = 'pending' AND category IN ('country-watch', 'saved-monitor') AND fingerprint LIKE ${`${monitor.id}:%`}`;
    return monitor ? res.status(200).json({ success: true }) : res.status(404).json({ error: "Monitor not found" });
  }
  return res.status(405).json({ error: "Method not allowed" });
}

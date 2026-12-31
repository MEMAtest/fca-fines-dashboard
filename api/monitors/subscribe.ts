import { emailSender } from "../../server/services/emailSender.js";
import { createHash, randomUUID } from "node:crypto";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { SESClient, SendEmailCommand } from "@aws-sdk/client-ses";
import { getSqlClient } from "../../server/db.js";
import { monitorVerificationEmail } from "../../server/services/emailTemplates/account.js";
import { recordProductFunnelEvent } from "../../server/services/productFunnel.js";
import { describeVisit } from "../../server/services/visitDetails.js";
import { buildProductFunnelEvent } from "../../src/utils/productAnalyticsContract.js";
import { resolvePageWatch, watchTopics } from "../../src/data/pageWatch.js";

const sql = getSqlClient();
const ses = new SESClient({
  region: process.env.AWS_SES_REGION?.trim() || "eu-west-2",
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID?.trim() || "",
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY?.trim() || "",
  },
});
const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL?.trim() || "https://regactions.com";
const FROM_EMAIL = emailSender();

function stableScope(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const scope = value as Record<string, unknown>;
  const path = typeof scope.path === "string" ? scope.path : "";
  if (!path.startsWith("/") || path.startsWith("//") || path.length > 1000) return null;
  return { path, topics: watchTopics(scope.topics) };
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  let monitorId: string | null = null;
  try {
    const body = req.body as Record<string, unknown>;
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const requestedScope = stableScope(body.scope);
    // "Email me when this changes" on a page: the page address decides the name,
    // the timing and the promise, so the email cannot say anything else.
    const watch = body.kind === "page_watch" && requestedScope ? resolvePageWatch(requestedScope.path, requestedScope.topics) : null;
    if (body.kind === "page_watch" && !watch) return res.status(400).json({ error: "This page cannot be watched" });
    const label = watch?.label ?? (typeof body.label === "string" ? body.label.trim().slice(0, 100) : "");
    const frequency = watch?.frequency ?? (["daily", "weekly", "monthly"].includes(String(body.frequency)) ? String(body.frequency) : "weekly");
    const page = watch ? { path: watch.path } : requestedScope && { path: requestedScope.path };
    const topics = watch?.countries.length ? requestedScope?.topics : null;
    const scope = page && topics ? { ...page, topics } : page;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: "A valid email is required" });
    if (!label) return res.status(400).json({ error: "A monitor name is required" });
    if (!page || !scope) return res.status(400).json({ error: "A valid workspace scope is required" });
    if (!process.env.AWS_ACCESS_KEY_ID?.trim() || !process.env.AWS_SECRET_ACCESS_KEY?.trim()) {
      return res.status(503).json({ error: "Monitor email delivery is not configured" });
    }

    const [rate] = await sql`SELECT COUNT(*)::int AS count FROM public.monitor_profiles WHERE email = ${email} AND updated_at > now() - interval '1 hour'`;
    // Asking again updates one row, so the emails themselves are counted too.
    const [mailed] = await sql`
      SELECT COUNT(*)::int AS count
      FROM public.monitor_delivery_log AS delivery
      JOIN public.monitor_profiles AS monitor ON monitor.id = delivery.monitor_id
      WHERE monitor.email = ${email} AND delivery.delivery_kind = 'verification'
        AND delivery.created_at > now() - interval '1 hour'
    `;
    if (Number(rate?.count ?? 0) >= 5 || Number(mailed?.count ?? 0) >= 5) return res.status(429).json({ error: "Too many monitor requests. Try again later." });

    const scopeJson = JSON.stringify(scope);
    // A new choice of topics for a watch already running waits for the link in the email. No list means every topic.
    const pendingJson = JSON.stringify(watch?.countries.length ? { pendingTopics: topics ?? null } : {});
    // One watch per page and address, whichever topics are chosen.
    const scopeHash = createHash("sha256").update(JSON.stringify(page)).digest("hex");
    const verificationToken = randomUUID();
    const managementToken = randomUUID();
    const [monitor] = await sql`
      INSERT INTO public.monitor_profiles (
        email, label, scope, scope_hash, frequency, status,
        verification_token, verification_expires_at, management_token, updated_at
      ) VALUES (
        ${email}, ${label}, ${scopeJson}::jsonb, ${scopeHash}, ${frequency}, 'pending',
        ${verificationToken}::uuid, now() + interval '7 days', ${managementToken}::uuid, now()
      )
      ON CONFLICT (email, scope_hash) DO UPDATE SET
        -- Anyone can type an address here, so asking again never changes or
        -- switches off a monitor its owner has already confirmed.
        label = CASE WHEN monitor_profiles.status IN ('active', 'paused') THEN monitor_profiles.label ELSE EXCLUDED.label END,
        scope = CASE WHEN monitor_profiles.status IN ('active', 'paused') THEN monitor_profiles.scope || ${pendingJson}::jsonb ELSE EXCLUDED.scope END,
        frequency = CASE WHEN monitor_profiles.status IN ('active', 'paused') THEN monitor_profiles.frequency ELSE EXCLUDED.frequency END,
        status = CASE WHEN monitor_profiles.status IN ('active', 'paused') THEN monitor_profiles.status ELSE 'pending' END,
        -- Coming back after unsubscribing starts afresh, not from the old date.
        last_run_at = CASE WHEN monitor_profiles.status IN ('active', 'paused') THEN monitor_profiles.last_run_at ELSE NULL END,
        verification_token = EXCLUDED.verification_token,
        verification_expires_at = EXCLUDED.verification_expires_at,
        verification_message_id = NULL,
        verification_sent_at = NULL,
        last_delivery_status = 'none',
        updated_at = now()
      RETURNING id::text
    `;
    monitorId = String(monitor.id);

    const verifyUrl = `${BASE_URL}/api/monitors/verify/${verificationToken}`;
    const built = monitorVerificationEmail({ verifyUrl, label, frequency, recipient: email, promise: watch?.promise });
    try {
      const delivery = await ses.send(new SendEmailCommand({
        Source: FROM_EMAIL,
        Destination: { ToAddresses: [email] },
        Message: {
          Subject: { Data: built.subject, Charset: "UTF-8" },
          Body: {
            Html: { Data: built.html, Charset: "UTF-8" },
            Text: { Data: built.text, Charset: "UTF-8" },
          },
        },
      }));
      await sql`
        UPDATE public.monitor_profiles
        SET verification_message_id = ${delivery.MessageId ?? null},
            verification_sent_at = now(),
            last_delivery_status = 'verification_sent',
            last_error = NULL,
            updated_at = now()
        WHERE id = ${monitorId}::uuid
      `;
      await sql`
        INSERT INTO public.monitor_delivery_log (
          monitor_id, delivery_kind, delivery_status, provider, message_id
        ) VALUES (
          ${monitorId}::uuid, 'verification', 'sent', 'ses', ${delivery.MessageId ?? null}
        )
      `;
      const funnelEvent = buildProductFunnelEvent("monitor_submitted", {
        surface: watch ? `watch_${watch.kind}` : "monitor_modal",
        frequency,
      }, randomUUID());
      if (funnelEvent) await recordProductFunnelEvent(funnelEvent, sql, describeVisit(req.headers)).catch(() => undefined);
      return res.status(200).json({ success: true, message: "Verification email sent" });
    } catch (deliveryError) {
      const message = deliveryError instanceof Error ? deliveryError.message : String(deliveryError);
      await sql`
        UPDATE public.monitor_profiles
        SET last_delivery_status = 'verification_failed',
            last_error = ${message.slice(0, 1000)},
            updated_at = now()
        WHERE id = ${monitorId}::uuid
      `;
      await sql`
        INSERT INTO public.monitor_delivery_log (
          monitor_id, delivery_kind, delivery_status, provider, error_message
        ) VALUES (
          ${monitorId}::uuid, 'verification', 'failed', 'ses', ${message.slice(0, 1000)}
        )
      `;
      throw deliveryError;
    }
  } catch (error) {
    console.error("Monitor subscribe error", error);
    return res.status(500).json({ error: "Unable to create the monitor" });
  }
}

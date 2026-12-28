import { createHash } from "node:crypto";
import type { Answer } from "../../src/data/ask.js";

/**
 * Broad answers read tens of thousands of records, which takes a second or two.
 * Each one is kept for half an hour, as the list of names already is, and shared
 * between servers. The key is a fingerprint of the exact database question, so a
 * changed rule never finds an old answer, and what was typed is not stored.
 */
const KEEP_SECONDS = 30 * 60;
const MOST = 200;
const near = new Map<string, { answer: Answer; until: number }>();
type Shared = { get(key: string): Promise<unknown>; set(key: string, value: unknown, options?: { ttl?: number }): Promise<void> };

async function sharedCache(): Promise<Shared | undefined> {
  if (!process.env.VERCEL) return undefined;
  const { getCache } = await import("@vercel/functions");
  return getCache({ namespace: "ask" });
}
export const answerKey = (request: { text: string; params: unknown[] }) => createHash("sha256").update(JSON.stringify([request.text, request.params])).digest("hex");

/** The kept answer, or a fresh one. A cache that is down only costs time. */
export async function keptAnswer(key: string, fresh: () => Promise<Answer>, now = Date.now(), shared = sharedCache): Promise<Answer> {
  const held = near.get(key);
  if (held && held.until > now) return structuredClone(held.answer);
  const cache = await shared().catch(() => undefined);
  const stored = (await cache?.get(key).catch(() => undefined)) as { answer: Answer; until: number } | undefined;
  const entry = stored && stored.until > now ? stored : { answer: await fresh(), until: now + KEEP_SECONDS * 1000 };
  near.delete(key);
  near.set(key, entry);
  if (near.size > MOST) near.delete(near.keys().next().value!);
  if (entry !== stored) await cache?.set(key, entry, { ttl: KEEP_SECONDS }).catch(() => undefined);
  return structuredClone(entry.answer);
}
export const forgetAnswers = () => near.clear();

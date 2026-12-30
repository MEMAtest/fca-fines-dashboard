import type { Understanding } from "../../src/data/askUnderstanding.js";
import type { SqlClient } from "../db.js";
import { enqueueDigestItem, londonDate } from "./emailDigest.js";
import { askMissesFragment } from "./emailTemplates/internal.js";
import { isOwnAutomation, isRobot } from "./ownAutomation.js";

/** The privacy notice and the note by the Ask box promise this number. */
export const ASK_MISS_DAYS = 90;
/** A flood of nonsense must not fill the table. Counts carry on. */
const MOST_A_DAY = 500;

export type AskOutcome = "answered" | "partly" | "choice" | "not_answered";
export interface AskMiss { question: string; outcome: "partly" | "not_answered"; why: string; times: number; lastAsked: string }
export interface AskReport { days: number; counts: Record<AskOutcome, number>; misses: AskMiss[] }

/** Notes that own up to something left out. The others only explain the answer. */
const LEFT_OUT = /^(?:I (?:can’t|didn’t|can break this down)|We don’t hold|The only match)/;

/** Whether a question was understood, and what Ask said if it was not. */
export function judge(read: Understanding): { outcome: AskOutcome; why: string } {
  if (read.choices?.length) return { outcome: "choice", why: "" };
  if (read.error) return { outcome: "not_answered", why: read.error };
  if (!read.next && !read.focus) return { outcome: "not_answered", why: "Ask gave no reading." };
  const left = (read.notes ?? []).filter((note) => LEFT_OUT.test(note));
  return left.length ? { outcome: "partly", why: left.join(" ") } : { outcome: "answered", why: "" };
}

const YEARS = /^(?:(?:19|20)\d\d[\s.()/-]*)+$/;
/** Takes out email addresses, links, and phone, account and other long numbers. Sums of money and years stay. */
export function withoutContacts(text: string): string {
  return text
    .replace(/\S+@\S+/g, "[email]")
    .replace(/\b(?:https?:\/\/|www\.)\S+/gi, "[link]")
    .replace(/\b[a-z]{2} ?\d{2} ?\d{2} ?\d{2} ?[a-d]\b/gi, "[number]")
    .replace(/([£$€]\s?)?\+?\(?\d(?:[\s().\/-]*\d){6,}/g, (found, money?: string) => (money || YEARS.test(found) ? found : "[number]"))
    .replace(/\s+/g, " ")
    .trim();
}

/** Counts a question, and keeps its wording only when Ask fell short. */
export async function recordAsk(sql: SqlClient, question: string, read: Understanding, now = new Date()): Promise<void> {
  const { outcome, why } = judge(read), day = londonDate(now);
  await sql(
    `INSERT INTO public.ask_daily_counts (asked_on, outcome, questions) VALUES ($1::date, $2, 1)
     ON CONFLICT (asked_on, outcome) DO UPDATE SET questions = ask_daily_counts.questions + 1`,
    [day, outcome],
  );
  const kept = withoutContacts(question).slice(0, 240);
  if ((outcome !== "partly" && outcome !== "not_answered") || !kept) return;
  await sql(
    `INSERT INTO public.ask_misses (asked_on, question, outcome, why)
     SELECT $1::date, $2, $3, $4 WHERE (SELECT count(*) FROM public.ask_misses WHERE asked_on = $1::date) < $5`,
    [day, kept, outcome, withoutContacts(why).slice(0, 400), MOST_A_DAY],
  );
}

/** Visitors' questions only: not our own checks, and not robots. */
export const isVisitor = (headers: Record<string, string | string[] | undefined>) => !isOwnAutomation(headers) && !isRobot(headers);

export async function deleteOldMisses(sql: SqlClient, now = new Date()): Promise<number> {
  const rows = await sql(`DELETE FROM public.ask_misses WHERE asked_on <= $1::date - $2::int RETURNING id`, [londonDate(now), ASK_MISS_DAYS]);
  return rows.length;
}

/** What Ask missed lately, the same question counted once with how often it came up. */
export async function loadAskReport(sql: SqlClient, days = 7, now = new Date()): Promise<AskReport> {
  const since = [londonDate(now), days];
  const [counted, missed] = await Promise.all([
    sql(`SELECT outcome, sum(questions)::int AS n FROM public.ask_daily_counts WHERE asked_on > $1::date - $2::int GROUP BY 1`, since),
    sql(`SELECT min(question) AS question, outcome, min(why) AS why, count(*)::int AS times, max(asked_on)::text AS last_asked
         FROM public.ask_misses WHERE asked_on > $1::date - $2::int
         GROUP BY lower(question), outcome ORDER BY times DESC, last_asked DESC, question LIMIT 200`, since),
  ]);
  const counts: Record<AskOutcome, number> = { answered: 0, partly: 0, choice: 0, not_answered: 0 };
  for (const row of counted) counts[row.outcome as AskOutcome] = Number(row.n);
  return { days, counts, misses: missed.map((row) => ({ question: String(row.question), outcome: row.outcome as AskMiss["outcome"], why: String(row.why), times: Number(row.times), lastAsked: String(row.last_asked) })) };
}

/** Totals only. The questions stay on the private page, so none outlives its 90 days in an inbox. */
export async function queueWeeklyReport(sql: SqlClient, recipient: string, now = new Date()): Promise<boolean> {
  const { counts } = await loadAskReport(sql, 7, now);
  const total = Object.values(counts).reduce((sum, n) => sum + n, 0);
  if (!total) return false;
  const day = londonDate(now);
  await enqueueDigestItem(sql, { recipient, audience: "internal", cadence: "weekly", category: "ask-misses", fingerprint: day, eligibleLocalDate: day, subject: `Ask: ${total} question${total === 1 ? "" : "s"} this week`, ...askMissesFragment(counts) });
  return true;
}

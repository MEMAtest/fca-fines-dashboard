/**
 * Asks every rehearsed question against the live records, read-only, and checks
 * each answer a second way. Runs weekly and on any change to Ask.
 *
 *   DATABASE_URL=... npx tsx scripts/checkAskAnswers.ts
 */
import { readFileSync, appendFileSync } from "node:fs";
import postgres from "postgres";
import { parseAsk, regionCountries, type Answer } from "../src/data/ask.js";
import { directAnswer } from "../src/data/askAnswer.js";
import { KINDS, type Outcome } from "../src/data/askOutcomes.js";
import { relationship } from "../src/data/askRelationships.js";
import { judge, type Item } from "../src/data/askQuestions/judge.js";
import { understand } from "../src/data/askUnderstanding.js";
import { LEGAL_ENDINGS, nameTokens } from "../src/data/askNames.js";
import { REGULATORY_RULES } from "../src/data/regulatoryRules.js";
import { ASK_REGULATOR_CODES } from "../src/data/askRegulators.js";
import { askNameIndex } from "../server/services/askNameIndex.js";
import { askRun } from "../server/services/askRun.js";
import { FINES_BY_SOURCE, REPEATED_NOTICE_SQL } from "../server/services/askFineSource.js";
import { answerAsk, requestFor, type Run } from "../server/services/askService.js";

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is needed");
const target = new URL(process.env.DATABASE_URL);
for (const [expected, found, what] of [[process.env.REGACTIONS_EXPECTED_DB_HOST, target.hostname, "server"], [process.env.REGACTIONS_EXPECTED_DB_NAME, target.pathname.slice(1), "database"]])
  if (expected?.trim() && expected.trim().toLowerCase() !== found?.toLowerCase()) throw new Error(`This is not the expected ${what}`);
const AT_ONCE = 2;
const SLOW_MS = 8000;
const sql = postgres(process.env.DATABASE_URL, { max: AT_ONCE, connection: { default_transaction_read_only: true, statement_timeout: 30_000 } });
const run: Run = askRun(sql as never);
const problems: string[] = [];
const wrong = (what: string) => { problems.push(what); console.log("PROBLEM " + what); };
const near = (a: number, b: number) => Math.abs(a - b) < 0.5;

async function each<T>(items: T[], work: (item: T) => Promise<void>) {
  const queue = [...items];
  await Promise.all(Array.from({ length: AT_ONCE }, async () => { for (let item = queue.shift(); item !== undefined; item = queue.shift()) await work(item); }));
}

const names = await askNameIndex(run as never);

// 1. Is each question still read as its writer meant, now that new names have arrived?
const talks = JSON.parse(readFileSync(new URL("../src/data/askQuestions/questions.json", import.meta.url), "utf8")) as (Item & { known?: string })[];
const addresses = new Map<string, string>();
let misread = 0;
for (const talk of talks) {
  const fault = judge(talk, names);
  if (fault && !talk.known) { misread++; wrong("Misread: " + fault); }
  let context = new URLSearchParams();
  for (const { q } of talk.turns) {
    const { next } = understand(q, context, names);
    if (next) { context = new URLSearchParams(next); addresses.set(JSON.stringify(requestFor(next)), q); }
  }
}

// 2. Does each answer add up, and match a plain count made without Ask's own query?
let asked = 0, slowest = { ms: 0, q: "" };
// Questions about one firm are quick, so all are asked. Broad ones read everything, so a fifth are asked each week.
const week = Math.floor(Date.now() / 604_800_000);
const due = [...addresses].filter(([address], at) => parseAsk(JSON.parse(address).ask).firm || at % 5 === week % 5);
await each(due, async ([address, q]) => {
  const request = JSON.parse(address) as Record<string, string>, started = Date.now();
  const { status, body } = await answerAsk(run, request).catch((error: Error) => ({ status: 500, body: { error: error.message } }));
  const ms = Date.now() - started;
  if (ms > slowest.ms) slowest = { ms, q };
  if (status !== 200) return wrong(`No answer (${status}) to “${q}”: ${JSON.stringify(body).slice(0, 200)}`);
  asked++;
  const answer = body as Answer, plan = parseAsk(request.ask);
  const sum = (list: { n: number }[]) => list.reduce((all, item) => all + item.n, 0);
  if (sum(answer.regulators) !== answer.n) wrong(`Regulators add up to ${sum(answer.regulators)}, not ${answer.n}: “${q}”`);
  if (!near(answer.regulators.reduce((all, item) => all + Number(item.total), 0), Number(answer.total))) wrong(`Amounts do not add up: “${q}”`);
  if (ms > SLOW_MS) wrong(`Took ${(ms / 1000).toFixed(1)}s: “${q}”`);
  const years = request.askYear ? [Number(request.askYear)] : plan.years;
  if (years.length && answer.records.some((record) => record.day && !years.includes(Number(String(new Date(record.day).toISOString()).slice(0, 4))) && Math.abs(Number(String(new Date(record.day).toISOString()).slice(5, 7)) - 6) < 5)) wrong(`A record from another year: “${q}”`);
  if (request.askKind !== "actions" || plan.topics.length || plan.controlCodes.length || plan.industries.length || plan.minimum || plan.maximum || request.askScope === "verified" || /^tsb\b/i.test(plan.firm)) return;
  const raws = plan.firm ? names.raws(request.askScope === "group" ? relationship(plan.firm)?.family.brand ?? plan.firm : plan.firm, request.askScope) : [];
  if (plan.firm && !raws.length) return;
  const [count] = await sql`SELECT count(DISTINCT (regulator, coalesce(public_case_id::text, id::text)))::int n FROM public.all_regulatory_fines_trusted
    WHERE ${sql.unsafe(REPEATED_NOTICE_SQL)} AND regulator = ANY(${plan.codes.length ? plan.codes : ASK_REGULATOR_CODES}::text[])
    ${plan.countries.length ? sql`AND country_code = ANY(${plan.countries.flatMap(regionCountries)}::text[])` : sql``}
    ${years.length ? sql`AND year_issued = ANY(${years}::int[])` : sql``}
    ${raws.length ? sql`AND lower(trim(firm_individual)) = ANY(${raws}::text[])` : sql``}`;
  // One repeated Federal Reserve entry is held back on purpose.
  if (count.n - answer.n > 1 || count.n < answer.n) wrong(`Counted ${count.n}, Ask said ${answer.n}: “${q}”`);
});

// 3. Bans, suspensions, lost licences, convictions and warnings: different parties each week.
let parties = 0;
for (const [kind, { said, what }] of Object.entries(KINDS).filter(([, about]) => "said" in about) as [Outcome, { said: RegExp; what: string }][]) {
  const pick = (match: boolean) => sql`SELECT min(trim(firm_individual)) name FROM public.all_regulatory_fines_trusted
    WHERE regulator = ANY(${ASK_REGULATOR_CODES}::text[]) AND (summary ~* ${"(" + said.source.replace(/\\b/g, "\\y").replace(/\(\?:/g, "(") + ")"}) = ${match} AND length(trim(firm_individual)) BETWEEN 6 AND 80 AND firm_individual !~* '^(unnamed|unknown)'
    GROUP BY lower(trim(firm_individual)) ORDER BY md5(lower(trim(firm_individual)) || ${String(week) + kind}) LIMIT 30`;
  const chosen = [...(await pick(true)), ...(await pick(false))] as unknown as { name: string }[];
  await each(chosen, async ({ name: recorded }) => {
    // Written as the site writes it: quotation marks inside a name are left out.
    const name = recorded.replace(/["“”]/g, "");
    const request = { ask: `"${name}" actions`, askScope: "company", askKind: kind, askYear: "" };
    const { status, body } = await answerAsk(run, request);
    if (status !== 200) return wrong(`No answer about ${kind} for one party`);
    parties++;
    const answer = body as Answer;
    const reply = directAnswer("whether", answer, { firm: name, fines: false, byValue: false, kind });
    if (/^yes\b/i.test(reply)) wrong(`A bare yes about ${kind}`);
    const [held] = await sql`SELECT count(*) FILTER (WHERE concat_ws(' ', breach_type, breach_categories::text, summary) ~* ${"(" + said.source.replace(/\\b/g, "\\y").replace(/\(\?:/g, "(") + ")"})::int words, count(*)::int n
      FROM public.all_regulatory_fines_trusted WHERE regulator = ANY(${ASK_REGULATOR_CODES}::text[]) AND lower(trim(firm_individual)) = ANY(${names.raws(name, "company")}::text[])`;
    const tagged = /_OR_|PROHIBITION|REVOCATION|CESSATION|DISQUALIFICATION|CENSURE|WARNING/;
    if (answer.n && !held.words && !answer.records.some((record) => (record.topics ?? []).some((topic) => tagged.test(topic)))) wrong(`Said a record mentions ${what}, but no wording does`);
    if (!answer.n && held.n && /^(?:None of|The one)/.test(reply) && held.words > answer.n && answer.wider?.words !== 0) wrong(`Said none mentions ${what}, but one does`);
  });
}

// Fines these regulators publish without the word "fine" in English must still be counted.
for (const code of FINES_BY_SOURCE) {
  const { body } = await answerAsk(run, { ask: `${code} fines`, askScope: "company", askKind: "fines", askYear: "" });
  const [held] = await sql`SELECT count(DISTINCT coalesce(public_case_id::text, id::text))::int n FROM public.all_regulatory_fines_trusted WHERE ${sql.unsafe(REPEATED_NOTICE_SQL)} AND regulator = ${code} AND trusted_amount_gbp > 0 AND requires_amount_review IS NOT TRUE`;
  if ((body as Answer).n < held.n) wrong(`${code} has ${held.n} fines with an amount, but Ask counts ${(body as Answer).n}`);
}

// 4. Does a full name find that very record, never somebody else's? The log is public, so names are only counted.
const plainWords = (value: string) => nameTokens(value.normalize("NFD").replace(/\p{M}/gu, "").replace(/[ßẞ]/g, "ss").toLowerCase());
const fullNames = (await sql`SELECT min(trim(firm_individual)) name FROM public.all_regulatory_fines_trusted WHERE regulator = ANY(${ASK_REGULATOR_CODES}::text[])
  AND trim(firm_individual) ~ '^[A-Za-z''-]{2,} [A-Za-z''-]{2,} [A-Za-z''-]{3,}$' GROUP BY lower(trim(firm_individual)) ORDER BY md5(lower(trim(firm_individual)) || ${String(week)}) LIMIT 1500`) as unknown as { name: string }[];
const swapped = fullNames.filter(({ name }) => {
  const read = understand(`has ${name.toLowerCase()} been fined`, new URLSearchParams(), names);
  const reply = plainWords([new URLSearchParams(read.next ?? "").get("q") ?? "", ...(read.choices ?? []).map(({ label }) => label)].join(" "));
  return !plainWords(name).every((word) => reply.includes(word) || LEGAL_ENDINGS.has(word) || word === "the");
}).length;
if (swapped > fullNames.length / 200) wrong(`${swapped} of ${fullNames.length} full names led to a different name`);

// 5. Is every rule's official page still there? A site that refuses an automated request is not a missing page.
const pages = [...new Set(REGULATORY_RULES.map(({ url }) => url.split("#")[0]))];
let gone = 0;
await each(pages, async (url) => {
  const status = await fetch(url, { signal: AbortSignal.timeout(8000), headers: { "user-agent": "link-check" } }).then(async (page) => { await page.body?.cancel(); return page.status; }, () => 0);
  if (status !== 404 && status !== 410) return;
  gone++;
  wrong(`The page for ${REGULATORY_RULES.find((rule) => rule.url.startsWith(url))!.rule} is gone: ${url}`);
});

const summary = `${talks.length} conversations read, ${misread} misread. ${asked} answers checked. ${parties} parties checked for outcomes. ${fullNames.length - swapped} of ${fullNames.length} full names found. ${pages.length - gone} of ${pages.length} rule pages in place. Slowest ${(slowest.ms / 1000).toFixed(1)}s (“${slowest.q}”). Problems: ${problems.length}.`;
console.log(summary);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## Ask weekly check\n\n${summary}\n\n${problems.slice(0, 60).map((item) => "- " + item).join("\n")}\n`);
await sql.end();
process.exitCode = problems.length ? 1 : 0;

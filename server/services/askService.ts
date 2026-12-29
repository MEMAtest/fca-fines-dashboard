import { CONTROL_TAXONOMY_VERSION } from "../../src/data/controlTaxonomy.js";
import { examples, parseAsk, type Answer } from "../../src/data/ask.js";
import type { NameIndex } from "../../src/data/askNames.js";
import { describe } from "../../src/data/askDialogue.js";
import { isKind } from "../../src/data/askOutcomes.js";
import { understand, type Understanding } from "../../src/data/askUnderstanding.js";
import { askQuery, everyAction, outcomeElsewhere, widerQuestion } from "./ask.js";
import { answerKey, keptAnswer } from "./askAnswerCache.js";
import { contextFor } from "./askContext.js";
import { askNameIndex } from "./askNameIndex.js";
import { UNKNOWN_SECTOR } from "../../src/data/sectorGroups.js";
import { fineWordingReady } from "./fineWordingIndex.js";

/** Runs one read-only database question. */
export type Run = (text: string, params: never[]) => Promise<Iterable<Record<string, never>>>;
type Reply = { status: number; body: unknown };
const rows = async (run: Run, request: { text: string; params: unknown[] }) => [...(await run(request.text, request.params as never[]))] as unknown as { answer: Answer }[];

/** What an ordinary question means. The answer is fetched next. */
export const readAsk = async (run: Run, question: string, context: string): Promise<Understanding> =>
  understand(question, new URLSearchParams(context), await askNameIndex(run as never));

/** Everything the answer page shows for one address. */
export async function answerAsk(run: Run, asked: Record<string, string>): Promise<Reply> {
  const names = await askNameIndex(run as never);
  const indexed = await fineWordingReady(run as never), request = askQuery(asked, names, indexed);
  if (!request) return { status: 400, body: { error: "Please narrow the question." } };
  if (request.controls) {
    const [index] = (await run("SELECT complete FROM public.enforcement_control_summary_index_state_versions WHERE scope_key='public' AND taxonomy_version=$1", [CONTROL_TAXONOMY_VERSION] as never[])) as unknown as { complete?: boolean }[];
    if (!index?.complete) return { status: 503, body: { error: "Control evidence unavailable" } };
  }
  const fresh = async () => {
    const [row] = await rows(run, request);
    await addContext(run, asked, row.answer, names, indexed);
    return row.answer;
  };
  // One firm is quick to look up. Only broad answers are worth keeping.
  const broad = !asked.askRecords && !parseAsk(asked.ask).firm;
  const answer = (broad ? await keptAnswer(answerKey(request), fresh) : await fresh()) as Answer;
  return { status: 200, body: asked.askRecords ? answer : { ...answer, context: contextFor(parseAsk(asked.ask), answer, asked.askRules === "1") } };
}

/** What else is held, so that "none" and "one" are never misleading. */
async function addContext(run: Run, asked: Record<string, string>, answer: Answer, names: NameIndex, indexed: boolean) {
  const look = async (query: Record<string, string>) => {
    const request = askQuery(query, names, indexed);
    return request ? (await rows(run, request))[0]?.answer : undefined;
  };
  const wider = answer.n ? null : widerQuestion(asked);
  if (wider) {
    // Nothing matched every filter: say what is held for the firm itself.
    const all = await look({ ...asked, ...wider });
    if (all?.n) {
      answer.wider = { n: all.n, priced: all.priced, total: all.total, q: wider.ask };
      const again = outcomeElsewhere(asked, wider);
      if (again) [answer.wider.same, answer.wider.words] = (await Promise.all([look(again.same), look(again.words)])).map((found) => found?.n ?? null);
    }
  }
  const plan = parseAsk(asked.ask);
  if (plan.industries.length && !asked.askRecords) {
    // Many registers never say what a firm does, so "none" for a type of firm needs that number beside it.
    const unsure = await look({ ...asked, ask: describe({ ...plan, industries: [] }), askRecords: "1", askLimit: "1", askPage: "1", askSector: UNKNOWN_SECTOR });
    answer.unsectored = unsure?.n ?? 0;
  }
  const every = answer.n && !asked.askRecords ? everyAction(asked) : null;
  if (every) answer.unclear = Math.max(0, ((await look(every))?.n ?? 0) - answer.n);
}

/** The request the page makes for an address that Ask has written. */
export function requestFor(address: string): Record<string, string> {
  const params = new URLSearchParams(address);
  const ask = params.get("q") ?? "", stated = params.get("kind"), plan = parseAsk(ask);
  return { ask, askScope: params.get("scope") || (plan.group ? "verified" : "company"), askKind: isKind(stated) ? stated : plan.allActions ? "actions" : "fines", askYear: params.get("period") ?? "" };
}

const COMMON = [...examples, "FCA fines this year", "FCA fines last year", "biggest fines ever", "biggest fines this year", "Which regulator fines the most?", "UK bank fines", "AML fines", "who has been fined the most?"];
let preparing: Promise<void> | undefined;
/** Gets the broad questions people start with ready while they type, one at a time. */
export function prepareCommon(run: Run): Promise<void> {
  preparing ??= (async () => {
    for (const question of COMMON) {
      const { next } = await readAsk(run, question, "");
      if (next) await answerAsk(run, requestFor(next));
    }
  })().catch(() => undefined).finally(() => { preparing = undefined; });
  return preparing;
}

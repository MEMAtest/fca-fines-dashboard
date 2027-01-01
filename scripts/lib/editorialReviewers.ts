/** The copy editor and head editor. Drafting and evidence checks are in editorialAgents.ts. */
import type { ArticleBrief } from "../../src/data/articleProduct/types.js";
import type { ConfirmedFact } from "./articleAmountStatus.js";
import {
  CopyEditSchema,
  HeadEditorialDecisionSchema,
  type CopyReview,
  type GeneratedArticle,
  type HeadEditorialDecision,
  type RegulatoryReview,
  type VisualReview,
} from "./editorialSchemas.js";
import { settleCopyReview } from "./copyReview.js";
import { EDITORIAL_MODELS, retryStructured, runStructured } from "./editorialRuntime.js";

export async function runCopyEditorAgent({
  title,
  excerpt,
  content,
  minimumWords,
  protectedEntityNames = [],
  mandatoryCorrections = [],
  confirmedFacts = [],
  earlier,
}: {
  title: string;
  excerpt: string;
  content: string;
  /** Below this the article fails its length check. */
  minimumWords: number;
  protectedEntityNames?: string[];
  mandatoryCorrections?: string[];
  confirmedFacts?: ConfirmedFact[];
  /** What the round before could not put right. */
  earlier?: Pick<CopyReview, "issues" | "wordsAtFault">;
}): Promise<CopyReview> {
  return settleCopyReview(await retryStructured(() => runStructured({
    model: EDITORIAL_MODELS.copy,
    name: "regactions_copy_review",
    schema: CopyEditSchema,
    maxTokens: 6_000,
    temperature: 0.1,
    reasoningEffort: "none",
    developer: `You are the independent RegActions Copy Editor. Return the whole article, revised. An independent verifier has already checked every claim against the official notices and will check your version again, so judging whether a fact has a source is not your task.
Facts: confirmedFacts lists each case with its regulator, date, amount and what the official record says. Where two passages disagree, or a sentence has lost its beginning, correct it from that list, and if it cannot be made sound, delete it. Do not add, remove or reinterpret facts, amounts, dates, entities or source claims, and add no new link between a case and a subject its record does not mention. Write each amount with the currency code confirmedFacts uses. Saying a fact once instead of several times does not remove it.
mandatoryCorrections: put every item right by rewording or deleting the words it names, wherever they appear. The list is often empty, which means there is nothing extra to correct.
Repetition: Key Enforcement Actions tells each case in full. Other sections use a case only to make a new point, in a clause, and do not give its amount and date again. The Overview still opens with two or three of the largest cases. After cutting, read the start of every paragraph again: nothing may open with "also", "second" or "by contrast" when what it followed has gone.
Names: preserve every protected firm or individual name verbatim, including long formal entity labels, and call a party by the same name throughout. Call each regulator by the name its readers know, spelt out the first time. Never print a code such as FMAAT or FMANZ, and when two regulators share initials say which country each time. When a record says a court ordered the penalty, say the court ordered it in a case the regulator brought.
Style: use UK English and never an em dash. The voice is 60% senior-regulator restraint and 40% strategy-consulting clarity: precise, sober and evidence-led, with answer-first synthesis, clear structure and actionable implications. Remove filler, generic advice, hype, first person, hedging and American spelling.
Shape: the title is at most 70 characters and names only subjects the article covers. The excerpt is 120 to 220 characters and ends as a complete sentence. Preserve the six section headings, leave About the Data exactly as it is (the system writes it), and keep five or six Markdown bullets under Key Takeaways. The article must stay at ${minimumWords} words or more.
findings: after revising, list only what you looked at and have something to say about; an empty list is the usual answer. Copy the exact words from your revised version into articleWords, without shortening them or using an ellipsis. Use still_wrong only for words that are in your revised version, conflict with confirmedFacts, and that you could neither reword nor delete. Use put_right for what you corrected and not_a_fault for what turned out to be sound. If you leave words that mandatoryCorrections quotes as they were, list them as not_a_fault and say why.`,
    user: JSON.stringify({ title, excerpt, content, protectedEntityNames, mandatoryCorrections, confirmedFacts }),
  }), 4), earlier);
}

export async function runHeadEditorialAgent({
  article,
  regulatoryReview,
  copyReview,
  visualReview,
  brief,
  officialRecords,
  deterministicIssues,
}: {
  article: GeneratedArticle;
  regulatoryReview: RegulatoryReview;
  copyReview: CopyReview;
  visualReview: VisualReview;
  /** The short summary shown at the top of the page. */
  brief: ArticleBrief;
  /** What each official record says, so a true statement is not doubted because no review repeats it. */
  officialRecords: ConfirmedFact[];
  deterministicIssues: string[];
}): Promise<HeadEditorialDecision> {
  return retryStructured(() => runStructured({
    model: EDITORIAL_MODELS.head,
    name: "regactions_head_editorial_decision",
    schema: HeadEditorialDecisionSchema,
    developer: `You are the Head Editorial Agent and final editorial authority for RegActions. Approve only when the regulatory verifier, copy editor, visual editor and deterministic gates all pass. Treat those supplied reviews and deterministic issues as the authoritative gate results; do not invent a new evidence-coverage failure merely because the final regulatory review does not repeat every article sentence as a separate claim. You cannot waive unsupported evidence, ambiguous action types, publication of unverified monetary figures, UK-English failures, em dashes, visual provenance failures or content-hash mismatches when a supplied review or deterministic gate identifies them. A statement that an amount is unavailable or not verified is a transparent missing-data disclosure, not publication of an unverified monetary figure, provided no unverified number is stated. The brief is what readers see first: reject it if it contradicts the article or states a case, figure or outcome the article does not. Its practical suggestions may go further than the article, because they are advice. officialRecords gives what the official notices say, including whether a regulator or a court decided: a statement that agrees with them is supported even if no review lists it, and a statement that links a case to a subject its record does not mention is a genuine fault. If any genuine issue exists, reject, and make each blockingIssues item quote the words at fault and say what they should be, because the copy editor corrects from that list. List every fault now, not one at a time, and nothing that is not a fault. Rules have already measured every length, and the system writes About the Data, so neither is yours to question. A record that ends with "[the record continues]" says more than you can see: do not call a detail unsupported because that record does not show it.`,
    user: JSON.stringify({
      article: headEditorialArticlePayload(article),
      regulatoryReview,
      copyReview,
      visualReview,
      brief,
      officialRecords,
      deterministicIssues,
    }),
  }));
}

export function headEditorialArticlePayload(article: GeneratedArticle) {
  return {
    title: article.title,
    excerpt: article.excerpt,
    keywords: article.keywords,
    content: article.content,
  };
}

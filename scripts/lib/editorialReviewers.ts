/** The copy editor and head editor. Drafting and evidence checks are in editorialAgents.ts. */
import type { ArticleBrief } from "../../src/data/articleProduct/types.js";
import type { ConfirmedFact } from "./articleAmountStatus.js";
import {
  CopyReviewSchema,
  HeadEditorialDecisionSchema,
  type CopyReview,
  type GeneratedArticle,
  type HeadEditorialDecision,
  type RegulatoryReview,
  type VisualReview,
} from "./editorialSchemas.js";
import { EDITORIAL_MODELS, retryStructured, runStructured } from "./editorialRuntime.js";

export async function runCopyEditorAgent({
  title,
  excerpt,
  content,
  protectedEntityNames = [],
  mandatoryCorrections = [],
  confirmedFacts = [],
}: {
  title: string;
  excerpt: string;
  content: string;
  protectedEntityNames?: string[];
  mandatoryCorrections?: string[];
  confirmedFacts?: ConfirmedFact[];
}): Promise<CopyReview> {
  return retryStructured(() => runStructured({
    model: EDITORIAL_MODELS.copy,
    name: "regactions_copy_review",
    schema: CopyReviewSchema,
    maxTokens: 6_000,
    temperature: 0.1,
    reasoningEffort: "none",
    developer: `You are the independent RegActions Copy Editor. An independent verifier has already checked every claim against the official notices and will check your version again, so judging whether a fact has a source is not your task and is never a reason to fail. confirmedFacts lists each case with its regulator, date, amount and what the official record says: where two passages disagree, or a sentence has lost its beginning, correct it from that list. If a passage cannot be made sound from confirmedFacts, delete it. Put right every mandatoryCorrections item by rewording or deleting the words it names, wherever they appear, and add no new link between a case and a subject its record does not mention. Use UK English. Never use an em dash. The revised title must be no more than 70 characters and name only subjects the article covers, and the revised excerpt must be 120 to 220 characters and end as a complete sentence. The voice is 60% senior-regulator restraint and 40% strategy-consulting clarity: precise, sober and evidence-led, with answer-first synthesis, clear structure and actionable implications. Do not add, remove or reinterpret facts, amounts, dates, entities or source claims. Preserve every protected firm or individual name verbatim, including long formal entity labels. Preserve the six section headings and five or six Markdown bullets under Key Takeaways. Remove filler, generic advice, hype, first person, hedging and American spelling. Revise until every safely fixable style issue has been corrected. The passed field and issues list must assess the revised output, not the input. Return passed=true and an empty issues list when the revised output meets this contract. Return passed=false only for an issue that cannot be fixed without changing evidence, and explain only those remaining blockers.`,
    user: JSON.stringify({ title, excerpt, content, protectedEntityNames, mandatoryCorrections, confirmedFacts }),
  }), 4);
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
    developer: `You are the Head Editorial Agent and final editorial authority for RegActions. Approve only when the regulatory verifier, copy editor, visual editor and deterministic gates all pass. Treat those supplied reviews and deterministic issues as the authoritative gate results; do not invent a new evidence-coverage failure merely because the final regulatory review does not repeat every article sentence as a separate claim. You cannot waive unsupported evidence, ambiguous action types, publication of unverified monetary figures, UK-English failures, em dashes, visual provenance failures or content-hash mismatches when a supplied review or deterministic gate identifies them. A statement that an amount is unavailable or not verified is a transparent missing-data disclosure, not publication of an unverified monetary figure, provided no unverified number is stated. The brief is what readers see first: reject it if it contradicts the article or states a case, figure or outcome the article does not. Its practical suggestions may go further than the article, because they are advice. officialRecords gives what the official notices say: a statement that agrees with them is supported even if no review lists it, and a statement that links a case to a subject its record does not mention is a genuine fault. If any genuine issue exists, reject, and make each blockingIssues item quote the words at fault and say what they should be, because the copy editor corrects from that list. List nothing there that is not a fault.`,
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

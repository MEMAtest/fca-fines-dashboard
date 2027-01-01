/**
 * What the copy editor's own remarks are worth.
 * On 1 January 2027 it refused a sound article over words that were not in it and amounts that matched the record.
 * So it no longer marks its own work: it labels each remark and quotes the words, and a remark counts only when
 * those words are in the text it sent back.
 */
import type { EnforcementRecord } from "./articleData.js";
import { contentMentionsFirm } from "./articleAmountStatus.js";
import { extractAmounts } from "./articleAmounts.js";
import { removeSentences, splitSentences, withFollowers } from "./articleSentences.js";
import { splitArticleSections } from "./editorialSections.js";
import type { CopyEdit, CopyReview } from "./editorialSchemas.js";

const plain = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
/** Whether one line of the text has these words. A quotation shortened with an ellipsis counts when all its parts are there. */
const holds = (text: string, words: string) => {
  const parts = words.split(/\.{3}|…/).map(plain).filter(Boolean);
  return parts.length > 0 && text.split("\n").some((line) => parts.every((part) => ` ${plain(line)} `.includes(` ${part} `)));
};

/**
 * The copy editor's answer with a verdict worked out from it, not given by it.
 * What it objected to in the round before stands until the words are gone or it says they are not a fault.
 */
export function settleCopyReview({ findings, ...revision }: CopyEdit, earlier?: Pick<CopyReview, "issues" | "wordsAtFault">): CopyReview {
  const text = [revision.revisedTitle, revision.revisedExcerpt, revision.revisedContent].join("\n");
  const same = (left: string, right: string) => holds(left, right) || holds(right, left);
  const standing = new Map(findings.filter(({ verdict, articleWords }) => verdict === "still_wrong" && holds(text, articleWords))
    .map(({ articleWords, problem }) => [articleWords, `"${articleWords}": ${problem}`]));
  earlier?.wordsAtFault.forEach((words, index) => {
    const answered = findings.some(({ verdict, articleWords }) => verdict !== "put_right" && same(articleWords, words));
    if (!answered && holds(text, words)) standing.set(words, earlier.issues[index] ?? words);
  });
  return { ...revision, passed: standing.size === 0, issues: [...standing.values()], wordsAtFault: [...standing.keys()] };
}

/** Take out the sentences that hold words the copy editor could not put right. Null when some are in no sentence of the article. */
export function cutWordsAtFault(content: string, wordsAtFault: string[]): string | null {
  const found = new Set<string>();
  const unwanted = content.split("\n").flatMap((line, lineNumber) => /^\s*(#|\|)/.test(line) ? [] : splitSentences(line).flatMap((sentence, position) => {
    const held = wordsAtFault.filter((words) => holds(sentence, words));
    held.forEach((words) => found.add(words));
    return held.length > 0 ? withFollowers(line, lineNumber, position) : [];
  }));
  if (!wordsAtFault.every((words) => found.has(words))) return null;
  // A heading or a bullet's label outlives its sentence, so look again.
  const cut = removeSentences(content, unwanted);
  return wordsAtFault.some((words) => holds(cut, words)) ? null : cut;
}

/** The last resort for what two passes could not put right: cut it, unless it is in the title or nothing sound would be left. */
export function withoutWordsAtFault(review: CopyReview, excerptFrom: (content: string) => string | null): CopyReview {
  if (review.passed || review.wordsAtFault.some((words) => holds(review.revisedTitle, words))) return review;
  const inExcerpt = review.wordsAtFault.filter((words) => holds(review.revisedExcerpt, words));
  const revisedContent = cutWordsAtFault(review.revisedContent, review.wordsAtFault.filter((words) => !inExcerpt.includes(words) || holds(review.revisedContent, words)));
  if (revisedContent === null) return review;
  const revisedExcerpt = inExcerpt.length > 0 ? excerptFrom(revisedContent) : review.revisedExcerpt;
  return revisedExcerpt ? { ...review, revisedContent, revisedExcerpt, passed: true, issues: [], wordsAtFault: [] } : review;
}

/** A case is told in full once and may be used once more to make a point. */
const MAX_TELLINGS = 2;
/** Even without its amount, one case in nearly every section reads as padding. */
const MAX_SECTIONS_NAMING = 3;

/**
 * Cases whose penalty is given again in section after section, in words the copy editor can act on.
 * Sections are drafted side by side, so the largest cases tend to be told in all of them.
 */
export function retoldCases(content: string, records: EnforcementRecord[]): string[] {
  const sections = splitArticleSections(content).filter((section) => section.key !== "data");
  const firms = [...new Set(records.filter((record) => record.amount_verified && record.amount > 0).map((record) => record.firm_individual))];
  return firms.flatMap((firm) => {
    const own = records.filter((record) => record.firm_individual === firm && record.amount_verified);
    const tells = (sentence: string) => contentMentionsFirm(firm, sentence)
      && extractAmounts(sentence).some((claim) => own.some((record) => record.currency === claim.currency && record.amount === claim.amount));
    const told = sections.filter((section) => section.markdown.split("\n").some((line) => splitSentences(line).some(tells)));
    const named = sections.filter((section) => contentMentionsFirm(firm, section.markdown));
    if (told.length <= MAX_TELLINGS) return named.length <= MAX_SECTIONS_NAMING ? [] : [
      `${firm} is named in ${named.length} sections (${named.map((section) => section.heading).join(", ")}). Keep it in Overview, Key Enforcement Actions and one other section. In the rest take out the paragraph or sentence that only repeats it, or make the point with another case.`,
    ];
    return [`The penalty on ${firm} is given in ${told.length} sections (${told.map((section) => section.heading).join(", ")}). Give its amount and date in Key Enforcement Actions and at most one other section. Elsewhere name the case only to make a new point, without the amount or date, or take the sentence out.`];
  });
}

const PAYMENT = String.raw`(?:pay|penalt(?:y|ies)|fines?|[$£€]\s?\d)`;
/** A court that ordered a payment, not one that is only mentioned or that ordered something else. */
const COURT_DECIDED = new RegExp([
  String.raw`\bcourt(?: of [^.,;]{1,40}?)? (?:has |had )?(?:order(?:ed|s)|impose[ds]|fine[ds])\b[^.]*${PAYMENT}`,
  String.raw`\border(?:ed|s) by (?:the |a )?[^.]{0,40}\bcourt\b[^.]*${PAYMENT}`,
  String.raw`\bordered to pay\b[^.]*\bproceedings brought by\b`,
].join("|"), "i");
const NAME = String.raw`(?:[A-Z][\w.'’]*(?: (?:of|and|for|the))* )*`;
const REGULATOR = String.raw`${NAME}(?:Authority|Commission|Board|Bank|[A-Z]{2,6})(?: (?:of|for) (?:the )?(?:[A-Z]\w+ ?){1,3})?(?: ?\([A-Z]{2,6}\))?`;
const REGULATOR_DECIDED = new RegExp(String.raw`(?<actor>${REGULATOR}) ?(?:has |had )?(?:ordered|imposed|fined)\b|\b(?:ordered|imposed|fined)\b[^.;]*? by (?:the )?(?<by>${REGULATOR})`, "g");

/** Penalties a court ordered but the article credits to the regulator, which only brought the case. */
export function courtOrderIssues(content: string, records: EnforcementRecord[]): string[] {
  const decidedByCourt = (record: EnforcementRecord) => COURT_DECIDED.test(record.summary ?? "");
  // A firm with a court order and a regulator's own penalty can be written about either way.
  const firms = [...new Set(records.filter(decidedByCourt).map((record) => record.firm_individual))]
    .filter((firm) => records.every((record) => record.firm_individual !== firm || decidedByCourt(record)));
  const sentences = content.split("\n").filter((line) => !/^\s*(#|\|)/.test(line)).flatMap(splitSentences);
  return firms.flatMap((firm) => sentences
    .filter((sentence) => contentMentionsFirm(firm, sentence) && !/\b(?:court|judge|tribunal)\b/i.test(sentence)
      && (/\bfined\b/.test(sentence) || new RegExp(String.raw`\b${PAYMENT}\b`, "i").test(sentence))
      // An acronym can be the firm itself: "ANZ ordered a review".
      && [...sentence.matchAll(REGULATOR_DECIDED)].some(({ groups }) => !contentMentionsFirm(firm, (groups!.actor ?? groups!.by)!) && !holds(firm, (groups!.actor ?? groups!.by)!)))
    .map((sentence) => `A court ordered the penalty on ${firm}, in a case the regulator brought. Say that a court ordered it, not the regulator: "${sentence}"`));
}

/**
 * Splitting article text into sentences, and finding the ones that are said twice.
 * The drafting step and the quality check share these rules, so one never undoes the other.
 */

/** A full stop that belongs to a name or a short form, not to the end of a sentence: "N.V.", "Inc.", "No. 9". */
const SHORT_FORM = /(?:^|[\s("'“‘])(?:(?:[A-Z]\.)+[A-Z]?\.?|(?:Mr|Mrs|Ms|Dr|No|Nos|Art|Arts|Inc|Ltd|Corp|Co|Pty|Bhd|Sdn|Tbk|St|v|vs|e\.g|i\.e|approx)\.)$/;

export function splitSentences(text: string): string[] {
  const sentences: string[] = [];
  for (const piece of text.split(/(?<=[.!?])\s+/)) {
    const previous = sentences[sentences.length - 1];
    const continues = previous !== undefined && (SHORT_FORM.test(previous) || /^\p{Ll}/u.test(piece));
    if (continues) sentences[sentences.length - 1] = `${previous} ${piece}`;
    else sentences.push(piece);
  }
  return sentences;
}

/** Shorter repeats are ordinary phrasing and are left alone. */
const MIN_REPEAT_LENGTH = 45;
/** A repeat that only says an amount is missing adds nothing the second time. */
const STOCK_LINE = /\b(?:not (?:been )?(?:verified|confirmed)|unverified|unconfirmed|no (?:verified|confirmed))\b/i;
/** "The order requires..." means nothing once the sentence naming the order has gone. */
const LEANS_ON_PREVIOUS = /^(?:the|this|that|these|those|it|its|they|their|he|his|she|her|both|each|such|a further|in addition|additionally|as a result)\b/i;

export interface RepeatedSentence {
  text: string;
  line: number;
  position: number;
  /** It opens its paragraph or bullet, or the next sentence depends on it, so it cannot simply be cut. */
  needed: boolean;
}

const sentenceKey = (sentence: string) => sentence.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const isProse = (line: string) => Boolean(line.trim()) && !/^\s*(#|\|)/.test(line);

export function findRepeatedSentences(content: string): RepeatedSentence[] {
  const seen = new Set<string>();
  return content.split("\n").flatMap((line, lineNumber) => {
    if (!isProse(line)) return [];
    const sentences = splitSentences(line);
    return sentences.flatMap((text, position) => {
      const key = sentenceKey(text);
      if (key.length < MIN_REPEAT_LENGTH) return [];
      if (!seen.has(key)) {
        seen.add(key);
        return [];
      }
      const next = sentences[position + 1];
      return [{ text, line: lineNumber, position, needed: Boolean(next) && (position === 0 || leansOnPrevious(next)) && !STOCK_LINE.test(text) }];
    });
  });
}

/**
 * Keep the first copy of any sentence and drop later identical ones. Sections are drafted
 * separately, so stock lines ("The monetary amount for this action is not verified.") recur.
 * A repeat that the next sentence leans on is kept: a section may restate the fact it discusses.
 */
export function dropRepeatedSentences(content: string) {
  return removeSentences(content, findRepeatedSentences(content).filter((item) => !item.needed));
}

const LINE_PREFIX = /^\s*(?:(?:[-*]|\d+\.)\s+)?(?:(?:\*\*[^*]*:\*\*|\*\*[^*]*\*\*:)\s+)?/;

/** Take sentences out by position. A bullet or paragraph left with nothing but its label goes too. */
export function removeSentences(content: string, unwanted: Array<Pick<RepeatedSentence, "line" | "position">>) {
  const dropped = new Set(unwanted.map((item) => `${item.line}:${item.position}`));
  return content.split("\n").flatMap((line, lineNumber) => {
    const sentences = splitSentences(line);
    const kept = sentences.filter((_, position) => !dropped.has(`${lineNumber}:${position}`));
    if (kept.length === sentences.length) return [line];
    // The bullet mark and any "**Label:**" are part of the first sentence, and must outlive it.
    const prefix = dropped.has(`${lineNumber}:0`) ? line.match(LINE_PREFIX)?.[0] ?? "" : "";
    const text = prefix + kept.join(" ");
    return /^\s*(?:[-*]|\d+\.)?\s*(?:\*\*[^*]*\*\*:?)?\s*$/.test(text) ? [] : [text];
  }).join("\n").replace(/\n{3,}/g, "\n\n");
}

/** Whether the sentence after this one only makes sense because of it. */
const leansOnPrevious = (sentence: string | undefined) => Boolean(sentence && LEANS_ON_PREVIOUS.test(sentence));

/** Paragraphs that open mid-sentence, which means the start of the sentence has been lost. */
export function findBrokenOpenings(content: string, names: string[] = []): string[] {
  const known = names.map((name) => name.toLowerCase());
  return content.split("\n").map((line) => line.trim().replace(/^(?:[-*]|\d+\.)\s+/, "")).filter((line) => {
    if (!/^\p{Ll}/u.test(line)) return false;
    const first = line.split(/\s+/)[0]!;
    // Names such as "eToro" or "d.i.e. Bank" really do start with a small letter.
    return !/\p{Lu}/u.test(first) && !known.some((name) => line.toLowerCase().startsWith(name));
  });
}

/** Words that carry no fact, and the words a reviewer uses to talk about the article itself. */
const EMPTY_WORDS = new Set(("the and for that this with from was were are has have had its their which who whom but not into than then also been being only "
  + "article section sentence claim claims says said states stated describes described describe key takeaways overview analysis implications wording phrase").split(" "));
const factWords = (text: string) => new Set(sentenceKey(text).split(" ").filter((word) => (word.length > 2 || /^\d+$/.test(word)) && !EMPTY_WORDS.has(word)));
const quotedPhrases = (text: string) => [...text.matchAll(/["“'‘]([^"”“]{12,}?)["”'’](?=[\s.,;:)]|$)/g)]
  .map((match) => sentenceKey(match[1]!)).filter((phrase) => phrase.split(" ").length >= 3);

export interface ArticleSentence { text: string; line: number; position: number }

/** The sentences a reviewer is talking about: they hold the words it quotes, or at least three quarters of the facts in its remark. */
export function findSentencesAbout(content: string, remark: string): ArticleSentence[] {
  const wanted = factWords(remark);
  const phrases = quotedPhrases(remark);
  return content.split("\n").flatMap((line, lineNumber) => isProse(line)
    ? splitSentences(line).flatMap((text, position) => {
      const key = sentenceKey(text);
      const own = factWords(text);
      const quoted = phrases.some((phrase) => key.includes(phrase));
      const shared = [...wanted].filter((word) => own.has(word)).length;
      return quoted || (wanted.size >= 3 && shared / wanted.size >= 0.75) ? [{ text, line: lineNumber, position }] : [];
    })
    : []);
}

/** "The decision applies immediately." means nothing once the sentence about the decision has gone. */
const DANGLES = /^(?:this|that|these|those|it|its|they|their|he|she|his|her|both|such|the (?:decision|order|action|matter|penalty|fine|notice|sanction|withdrawal|cancellation|case|firm|company))\b/i;

/** The sentence, with those straight after it that only follow on from it. */
export function withFollowers(line: string, lineNumber: number, position: number) {
  const sentences = splitSentences(line);
  const taken = [{ line: lineNumber, position }];
  for (let next = position + 1; next < sentences.length && DANGLES.test(sentences[next]!); next++) taken.push({ line: lineNumber, position: next });
  return taken;
}

/** Take out the sentences that make a claim nobody could support, with any that only follow on from them. */
export function removeClaims(
  content: string,
  claims: string[],
  isAbout: (sentence: string, claim: string) => boolean = () => true,
) {
  const lines = content.split("\n");
  const unwanted = claims.flatMap((claim) => findSentencesAbout(content, claim).filter(({ text }) => isAbout(text, claim))).flatMap(({ line, position }) => withFollowers(lines[line]!, line, position));
  return removeSentences(content, unwanted);
}

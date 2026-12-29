/** Sorts an article's own sections into the five parts every Research article follows. NO React imports here. */
export type ArticlePart = "findings" | "evidence" | "why" | "consider" | "sources" | "data" | "faq";

export interface TextSection {
  part: ArticlePart;
  /** Null for the opening paragraphs. */
  heading: string | null;
  /** Markdown, without its heading. */
  text: string;
}

/** First match wins; anything unmatched is evidence. */
const PARTS: Array<[ArticlePart, RegExp]> = [
  ["findings", /^(key takeaways?|headline findings)$/i],
  ["faq", /^frequently asked questions$/i],
  ["data", /^(about the data|methodology|methodology and licence|data quality\b.*|what is counted, and what is not)$/i],
  ["sources", /^(official (fca )?sources\b.*|sources appendix)$/i],
  ["consider", /questions|should ask|what to do|practical guidance|^avoiding|recommendations|should be doing|board and senior manager use|board pack prompts|turn the examples|translate the cases|search workflows|how to keep|when to use|how to track/i],
  ["why", /^why this|what this means|implications|impact on|what comes next|what['’]s next|looking ahead|future|regulatory context/i],
];

export const partFor = (heading: string): ArticlePart => PARTS.find(([, pattern]) => pattern.test(heading.trim()))?.[0] ?? "evidence";

const plain = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

const LONG_PARAGRAPH = 110;
const ENOUGH = 50;
const SENTENCE_END = /(?<=[a-z0-9)%][.?!])(?<!\b(?:St|Dr|Mr|Mrs|Ms|Ltd|Inc|Co|Corp|No|vs|plc|Art|Sec|Reg|para|approx|cf|e\.g|i\.e)\.)\s+(?=[A-Z])/;

/** Breaks a wall of text into paragraphs at its sentence ends. The words never change. */
export function breakLongParagraphs(text: string): string {
  return text.split(/\n{2,}/).map((block) => {
    if (/^\s*(?:[-*>|#]|\d+\.\s)/.test(block) || /\n/.test(block.trim()) || block.split(/\s+/).length <= LONG_PARAGRAPH) return block;
    const paragraphs: string[] = [];
    let current: string[] = [];
    for (const sentence of block.split(SENTENCE_END)) {
      current.push(sentence);
      if (current.join(" ").split(/\s+/).length >= ENOUGH) { paragraphs.push(current.join(" ")); current = []; }
    }
    // A short tail reads better with the paragraph before it.
    if (current.length) { if (paragraphs.length && current.join(" ").split(/\s+/).length < 20) paragraphs[paragraphs.length - 1] += ` ${current.join(" ")}`; else paragraphs.push(current.join(" ")); }
    return paragraphs.join("\n\n");
  }).join("\n\n");
}

function split(content: string, mark: string) {
  return content.split(new RegExp(`^${mark} (?=\\S)`, "m")).map((chunk, index) => {
    if (index === 0) return { heading: null, text: chunk.trim() };
    const end = chunk.indexOf("\n");
    return end < 0 ? { heading: chunk.trim(), text: "" } : { heading: chunk.slice(0, end).trim(), text: chunk.slice(end + 1).trim() };
  });
}

export function sectionsOf(content: string, title: string): TextSection[] {
  let chunks = split(content.trim(), "##");
  // A guide written under one heading is divided by its sub-headings instead.
  if (chunks.filter((chunk) => chunk.heading).length === 1) {
    chunks = [chunks[0], ...split(chunks[1].text, "###")];
  }
  return chunks
    .map((chunk, index) => {
      const opening = !chunk.heading || /^overview$/i.test(chunk.heading) || (index <= 1 && isTitle(chunk.heading, title));
      return { part: chunk.heading && !opening ? partFor(chunk.heading) : "evidence" as ArticlePart, heading: opening ? null : chunk.heading, text: chunk.text };
    })
    .filter((section) => section.text);
}

/** Many articles repeat their title as the first heading. */
function isTitle(heading: string, title: string) {
  const words = new Set(plain(title).split(" "));
  const own = plain(heading).split(" ");
  return own.filter((word) => words.has(word)).length / own.length >= 0.6;
}

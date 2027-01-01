/**
 * The brief at the top of every research page: the takeaway, three points, why it matters and what to check.
 * Written from the approved article, checked by rule and by a second model, then saved beside the others.
 */
import { z } from "zod";
import { STOCK_HEADINGS, type ArticleBrief } from "../../src/data/articleProduct/types.js";
import type { EnforcementRecord } from "./articleData.js";
import { confirmedAmounts, contentMentionsFirm, describeContradiction, findAmountContradictions } from "./articleAmountStatus.js";
import type { GeneratedArticle } from "./editorialSchemas.js";
import { EDITORIAL_MODELS, retryStructured, runStructured } from "./editorialRuntime.js";
import { getHouseStyleIssues, normaliseToHouseStyle } from "./editorialWorkflow.js";

/** What the writer returns: the brief shown on the page, and the title shown in search results. */
export type WrittenBrief = ArticleBrief & { searchTitle: string };

export const ArticleBriefSchema = z.object({
  searchTitle: z.string().min(20),
  sections: z.object({ actions: z.string().min(8), analysis: z.string().min(8), implications: z.string().min(8) }),
  takeaway: z.string().min(60),
  headings: z.object({ evidence: z.string().min(8), why: z.string().min(8), consider: z.string().min(8) }),
  points: z.array(z.string().min(20)).min(3).max(3),
  why: z.object({ compliance: z.string().min(40), management: z.string().min(40), board: z.string().min(40) }),
  consider: z.array(z.string().min(20)).min(4).max(5),
});

/** Asked only for problems, a model also writes down what it found to be right. So it labels each finding, and we keep the faults. */
const BriefCheckSchema = z.object({
  findings: z.array(z.object({
    briefWords: z.string(),
    articleWords: z.string(),
    verdict: z.enum(["contradicts_article", "not_in_article", "matches_article", "left_out_of_brief"]),
  })),
});

export const briefFaults = ({ findings }: z.infer<typeof BriefCheckSchema>) => findings
  .filter(({ verdict }) => verdict === "contradicts_article" || verdict === "not_in_article")
  .map(({ briefWords, articleWords, verdict }) => verdict === "not_in_article"
    ? `The article does not say "${briefWords}".`
    : `The brief says "${briefWords}", but the article says "${articleWords}".`);

export const MAX_TAKEAWAY = 300;
const MAX_HEADING = 70;
/** A model counts characters badly, so it is asked for less than the page allows. */
const roomy = (limit: number) => Math.round(limit * 0.8);
/** Google cuts a longer one off. */
export const MAX_SEARCH_TITLE = 58;
const STOCK_WORDS = /^(?:(?:key )?enforcement actions|(?:the |our )?analysis|(?:regulatory )?implications|overview|(?:the )?(?:evidence|main finding|key takeaways?)|what (?:the|these) cases show|why (?:it|this|these cases) matters?|what to (?:check|consider|do)(?: now| next)?)$/i;
const MAX_LINE = 260;
/** Kept in step with articleProduct.test.ts, which every brief must also pass. */
const PADDING = /—|\*\*|\b(?:leverage|robust|landscape|crucial|delve|holistic)\b/i;

const SCALE: Array<[RegExp, number]> = [[/^(?:bn|billion)/i, 1e9], [/^(?:m|million)\b/i, 1e6], [/^k/i, 1e3]];
const figuresIn = (text: string) =>
  [...text.matchAll(/(\d[\d,]*(?:\.\d+)?)(?:\s?(bn|billion|m\b|million|k\b))?/gi)].map((match) => {
    const unit = SCALE.find(([pattern]) => pattern.test(match[2] ?? ""))?.[1] ?? 1;
    return { text: match[0].trim(), unit, value: Number(match[1]!.replace(/,/g, "")) * unit, places: (match[1]!.split(".")[1] ?? "").length };
  });

const linesOf = (brief: ArticleBrief) =>
  [brief.takeaway, ...Object.values(brief.headings), ...Object.values(brief.sections ?? {}), ...brief.points, ...Object.values(brief.why), ...brief.consider];

/** "AML fines 2026" above cases from 2020 to 2026 misleads the reader before the page opens. */
function searchTitleYearIssue(searchTitle: string, article: GeneratedArticle, records: EnforcementRecord[]): string[] {
  const stated = (searchTitle.match(/\b20\d{2}\b/g) ?? []).map(Number);
  const cited = records.filter((record) => contentMentionsFirm(record.firm_individual, article.content));
  const years = cited.map((record) => Number(String(record.date_issued).slice(0, 4))).filter(Boolean);
  if (stated.length === 0 || years.length === 0) return [];
  const [first, last] = [Math.min(...years), Math.max(...years)];
  if (first >= Math.min(...stated) && last <= Math.max(...stated)) return [];
  const covered = first === last ? `${first}` : `${first} to ${last}`;
  return [`The search title says ${[...new Set(stated)].join(" to ")}, but the article's cases are from ${covered}. Leave the year out, or give the whole range.`];
}

/** What is wrong with a brief, in words the writer can act on. */
export function getBriefIssues(brief: ArticleBrief & { searchTitle?: string }, article: GeneratedArticle, records: EnforcementRecord[]): string[] {
  const issues: string[] = [];
  const lines = [...linesOf(brief), ...(brief.searchTitle ? [brief.searchTitle] : [])];
  if (brief.searchTitle && brief.searchTitle.length > MAX_SEARCH_TITLE) issues.push(`The search title is ${brief.searchTitle.length} characters; the most is ${MAX_SEARCH_TITLE}.`);
  if (brief.searchTitle) issues.push(...searchTitleYearIssue(brief.searchTitle, article, records));
  if (brief.takeaway.length > MAX_TAKEAWAY) issues.push(`The takeaway is ${brief.takeaway.length} characters; the most is ${MAX_TAKEAWAY}.`);
  for (const heading of [...Object.values(brief.headings), ...Object.values(brief.sections ?? {})]) {
    if (heading.length > MAX_HEADING) issues.push(`The heading "${heading}" is ${heading.length} characters; the most is ${MAX_HEADING}. Say it in about ${Math.floor(roomy(MAX_HEADING) / 7)} words.`);
    if (STOCK_WORDS.test(heading.trim())) issues.push(`The heading "${heading}" says nothing about these cases.`);
  }
  for (const line of lines) {
    if (line !== brief.takeaway && line.length > Math.max(MAX_LINE, MAX_TAKEAWAY)) issues.push(`Shorten this line to ${MAX_LINE} characters: "${line.slice(0, 80)}..."`);
    const padding = line.match(PADDING)?.[0];
    if (padding) issues.push(`Remove "${padding}" from: "${line.slice(0, 80)}"`);
  }
  if (new Set(lines.map((line) => line.toLowerCase())).size !== lines.length) issues.push("The same line appears twice.");

  const known = figuresIn(`${article.title} ${article.excerpt} ${article.content}`).map((figure) => figure.value);
  // An article may say "in July"; its search title still needs the year.
  known.push(...records.map((record) => Number(String(record.date_issued).slice(0, 4))));
  for (const figure of lines.flatMap(figuresIn)) {
    if (figure.unit === 1 && figure.value < 13) continue;
    const step = figure.unit / 10 ** figure.places;
    if (!known.some((value) => value === figure.value || (figure.unit > 1 && Math.abs(value - figure.value) <= step / 2 + 1e-6))) {
      issues.push(`The figure ${figure.text} is not in the article.`);
    }
  }
  issues.push(...getHouseStyleIssues({ title: "", excerpt: "", content: lines.join("\n") }));
  issues.push(...findAmountContradictions(lines.join("\n"), records).map(describeContradiction));
  return [...new Set(issues)];
}

const styled = (brief: WrittenBrief): WrittenBrief => JSON.parse(JSON.stringify(brief), (_key, value) =>
  typeof value === "string" ? normaliseToHouseStyle(value).trim() : value);

async function writeBrief(article: GeneratedArticle, records: EnforcementRecord[], corrections: string[], previousBrief?: ArticleBrief) {
  return styled(await retryStructured(() => runStructured({
    model: EDITORIAL_MODELS.copy,
    name: "regactions_article_brief",
    schema: ArticleBriefSchema,
    maxTokens: 2_000,
    temperature: 0.2,
    reasoningEffort: "none",
    developer: `You write the short brief shown at the top of a RegActions research page for busy compliance officers, managers and directors. Use UK English, plain words and full sentences. Never use an em dash, bold marks, first person, or the words leverage, robust, landscape, crucial, delve or holistic.
Facts come only from the supplied article: no new case, figure, date, cause or trend, and give a party's name exactly as the article does. Copy each amount in the form the article uses.
takeaway: the one thing to remember, naming one or two cases, at most ${roomy(MAX_TAKEAWAY)} characters, which is about 35 words.
headings: three short, specific headings of at most ${roomy(MAX_HEADING)} characters each, which is about eight words. evidence says what the cases show, why says why it matters, consider says what to check. Each must name what these cases were about: the page already prints "The evidence", "Why it matters" and "What to consider" above them, so never return words like those.
sections: three more headings of at most ${roomy(MAX_HEADING)} characters, shown above the article's sections called ${Object.values(STOCK_HEADINGS).join(", ")}. Each says what that section found, in plain words, and none repeats another heading.
searchTitle: the title shown in Google, at most ${MAX_SEARCH_TITLE - 6} characters. Start with the words a compliance officer would type, such as "AML fines", "FCA enforcement" or "market abuse cases", then the regulators, firms or month that set this article apart. Say "fines" only if the article confirms fines. Give a year only if every case is from that year. No site name.
points: exactly three facts about named cases that the takeaway does not already give.
why: one or two sentences each for the compliance team, for management and for the board, on what these cases mean for their work. Each is shown beside its reader's name, so do not open with "For compliance teams" or the like. Do not claim that the law requires something unless the article says so.
consider: four or five practical checks a firm can carry out, each starting with a verb.
Keep every line except the takeaway under ${roomy(MAX_LINE)} characters.
When previousBrief is given it is your own last version: put right everything in corrections and return every other line exactly as it is there.`,
    user: JSON.stringify({ article: { title: article.title, excerpt: article.excerpt, content: article.content }, confirmedAmounts: confirmedAmounts(records), previousBrief, corrections }),
  })));
}

/** A second model, from a different maker, reads the brief against the article. */
async function checkBrief(brief: WrittenBrief, article: GeneratedArticle, records: EnforcementRecord[]) {
  return briefFaults(await retryStructured(() => runStructured({
    model: EDITORIAL_MODELS.regulatoryFinal,
    name: "regactions_brief_check",
    schema: BriefCheckSchema,
    maxTokens: 1_500,
    temperature: 0,
    reasoningEffort: "none",
    developer: `Compare a short brief with the article it summarises. Look only at each case, party, amount, date, outcome or legal duty the brief states. For each one, copy the brief's words into briefWords and the article's matching words into articleWords (empty if there are none), then give a verdict: contradicts_article when the two cannot both be true, not_in_article when the article does not state it, matches_article when they agree, left_out_of_brief for something the brief simply omits. The same amount written another way (USD 3.4 billion, USD 3,400,000,000) agrees, and so does a month given without its day. General advice under "why" and "consider" needs no finding unless it states such a fact. You may leave out findings that match.`,
    user: JSON.stringify({ brief, article: { title: article.title, content: article.content }, confirmedAmounts: confirmedAmounts(records) }),
  })));
}

export interface BriefResult {
  brief: WrittenBrief;
  issues: string[];
}

export async function runBriefAgent(
  article: GeneratedArticle,
  records: EnforcementRecord[],
  { attempts = 4, write = writeBrief, check = checkBrief, corrections = [] as string[], previous = undefined as ArticleBrief | undefined } = {},
): Promise<BriefResult> {
  let issues: string[] = corrections;
  let last = previous;
  for (let attempt = 1; ; attempt++) {
    // Without its last version in front of it, the writer starts again and makes the same mistake in new words.
    const brief = await write(article, records, issues, last);
    last = brief;
    issues = getBriefIssues(brief, article, records);
    if (issues.length === 0) issues = await check(brief, article, records);
    if (issues.length === 0 || attempt >= attempts) return { brief, issues };
  }
}

/** The briefs file keeps one article to a line, so a new one changes one line. */
export function insertBrief(source: string, slug: string, brief: ArticleBrief): string {
  const line = `${JSON.stringify(slug)}: ${JSON.stringify(brief)}`;
  const lines = source.trimEnd().split("\n");
  if (lines[0] !== "{" || lines[lines.length - 1] !== "}") throw new Error("briefs.json is not one article to a line");
  const entries = lines.slice(1, -1).map((entry) => entry.replace(/,$/, ""));
  const at = entries.findIndex((entry) => entry.startsWith(`${JSON.stringify(slug)}:`));
  if (at >= 0) entries[at] = line;
  else entries.push(line);
  const result = `{\n${entries.join(",\n")}\n}\n`;
  JSON.parse(result);
  return result;
}

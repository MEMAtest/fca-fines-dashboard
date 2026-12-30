import { COMMON_WORDS } from "./askCommonWords.js";
import { describe, focusFor, pointsBack } from "./askDialogue.js";
import { parseAsk, regions, type Plan } from "./ask.js";
import { CUT, readAmounts, readDates, spokenYears } from "./askFigures.js";
import { ASK_REGULATOR_CODES, ASK_REGULATORS } from "./askRegulators.js";
import { aboutCases, asksRisk, asksRules, impliedRules } from "./askRuleWords.js";
import { isOutcome, kindAsked, outcomeNotHeld } from "./askOutcomes.js";
import { distance, LEGAL_ENDINGS, nameTokens, type NameIndex, type NameOption } from "./askNames.js";
import { relationship } from "./askRelationships.js";
import { intendedWord, LONGEST_PHRASE, VOCABULARY, type Meaning } from "./askVocabulary.js";

/**
 * Reads an ordinary question. It looks for the parts of a question wherever
 * they appear (a company, regulators, places, dates, amounts, topics) instead
 * of expecting particular sentences, and checks possible companies against
 * every name on our records. Anything it leaves out is reported in `notes`.
 */
export type Want = "largest" | "latest" | "when" | "whether" | "why" | "firms" | "years" | "rules" | "sectors" | "country" | "";
export interface Choice { label: string; n: number; next: string; notes?: string[] }
export interface Understanding {
  /** Address parameters for the answer. */
  next?: string;
  notes?: string[];
  focus?: string;
  error?: string;
  choices?: Choice[];
}
interface Token { text: string; meaning?: Meaning; phrase: number; part: number; everyday: boolean }

const isEveryday = (word: string) => word.length < 3 || COMMON_WORDS.has(word) || (/s$/.test(word) && COMMON_WORDS.has(word.slice(0, -1)));

function tokenise(text: string): Token[][] {
  let phrase = 0;
  return text.split(/[¦,;:?!…\n]+|\.{2,}|(?<=\p{L}{4})\.(?:\s|$)/u).map((part) => {
    const words = nameTokens(part);
    const tokens: Token[] = [];
    for (let i = 0; i < words.length; ) {
      let size = Math.min(LONGEST_PHRASE, words.length - i);
      while (size > 1 && !VOCABULARY.has(words.slice(i, i + size).join(" "))) size--;
      const meaning = VOCABULARY.get(words.slice(i, i + size).join(" ")) ?? (/^\d{1,3}(?:st|nd|rd|th)?$/.test(words[i]) ? { kind: "filler" as const } : undefined);
      phrase++;
      for (let j = 0; j < size; j++) tokens.push({ text: words[i + j], meaning, phrase, part: j, everyday: !meaning && isEveryday(words[i + j]) });
      i += size;
    }
    return tokens;
  }).filter((tokens) => tokens.length);
}

const PHRASE_WORDS = new Set([...VOCABULARY.keys()].flatMap((phrase) => phrase.split(" ")));
const inPhrase = (word: string) => PHRASE_WORDS.has(word);

interface Span { run: number; from: number; to: number; unknown: number; strong: number; phrase: string }
const strength = (tokens: Token[]) => ({ unknown: tokens.filter(isUnknown).length, strong: tokens.filter((token) => isUnknown(token) && !token.everyday).length });
const isUnknown = (token: Token) => !token.meaning;
const isFiller = (token: Token) => token.meaning?.kind === "filler";
const isGeneric = (token: Token) => token.meaning?.kind === "generic";
const FILTERS = ["code", "country", "topic", "control", "sector", "outside"];

/** Stretches of a question that begin a recorded name, best first. */
function findNames(runs: Token[][], names: NameIndex): Span[] {
  const spans: Span[] = [];
  const said = runs.flat().filter((token) => !isFiller(token)).length;
  runs.forEach((tokens, run) => {
    for (let from = 0; from < tokens.length; from++) {
      // "Wire card" and "by bit" are one word on the records.
      const pair = tokens.slice(from, from + 2);
      const heard = pair.length === 2 && pair.some(isUnknown) && pair.every((token) => isUnknown(token) || isFiller(token)) ? names.asOneWord(pair[0].text + " " + pair[1].text) : undefined;
      if (heard && !names.startsWith([pair[0].text, pair[1].text.slice(0, 1)])) spans.push({ run, from, to: from + 2, unknown: 2, strong: 2, phrase: heard });
      const opener = isFiller(tokens[from]) && tokens[from].text !== "first" && tokens[from].text !== "the";
      if (opener && FUNCTION_WORDS.has(tokens[from].text)) continue;
      for (let to = from + 1; to <= Math.min(tokens.length, from + 9); to++) {
        const part = tokens.slice(from, to);
        const last = part[part.length - 1];
        const phrase = part.map((token) => token.text).join(" ");
        if (isFiller(last) && to - from < 3) continue;
        const { unknown, strong: distinctive } = strength(part);
        const strong = distinctive || (unknown && names.isShortForm(phrase) ? 1 : 0);
        if (opener && (part.length < 2 || !unknown)) continue;
        // A regulator, place or topic on its own is a filter, never a company.
        const whole = part.length > 1 && names.isWholeName(phrase);
        if (!unknown) {
          const single = part.every((token) => token.phrase === part[0].phrase);
          const bankOf = part.length > 2 && part.some((token) => token.text === "of") && part.some(isGeneric);
          if (single || !(whole || bankOf) || part.some((token) => ["topic", "control", "code"].includes(token.meaning!.kind) && token.text !== "banking")) continue;
          if (part.filter((token) => isGeneric(token) || isFiller(token)).length === part.length) continue;
          if (part.some((token) => token.meaning!.kind === "sector")) continue;
        } else {
          // "Barclays UK" is a name only if a record has exactly that name.
          const edge = [part[0], last].some((token) => token.meaning && FILTERS.includes(token.meaning.kind));
          const joined = part.length > 2 && part[part.length - 2].text === "of";
          if (edge && !whole && !joined && !(last.meaning && isUnknown(part[0]) && part.length > 2 && isUnknown(part[1]) && names.has(phrase) && !["country", "code"].includes(last.meaning.kind))) {
            if (!(part[0].meaning && FILTERS.includes(part[0].meaning.kind) && part[0].meaning.kind !== "code" && isUnknown(part[1]) && names.has(phrase))) continue;
          }
        }
        // An everyday word needs to stand where a company would.
        if (unknown && !strong && !whole) {
          const before = tokens[from - 1]?.text, after = tokens[to]?.text;
          const cued = said === part.length || (["has", "have", "did", "was", "is", "were", "against"].includes(before ?? "") && (!after || SUBJECT_AFTER.has(after))) || (!before && (SUBJECT_AFTER.has(after ?? "") || (tokens[to]?.meaning?.kind === "code" && names.isWholeName(phrase))));
          if (!cued && !(part.length > 1 && (unknown > 1 || names.records(phrase) > 2))) continue;
        }
        if (names.has(phrase)) spans.push({ run, from, to, unknown, strong, phrase });
      }
    }
  });
  const rank = (span: Span) => (span.strong ? 2 + span.strong : span.unknown ? 1 : 2);
  return spans.sort((a, b) => rank(b) - rank(a) || b.unknown - a.unknown || b.to - b.from - (a.to - a.from));
}

/** The stretch of unrecognised words around a point, with the generic words that belong to it. */
function unknownRun(tokens: Token[], run: number): Span[] {
  const found: Span[] = [];
  for (let from = 0; from < tokens.length; from++) {
    const bankOf = tokens[from - 1]?.text === "of" && tokens[from - 2] && isGeneric(tokens[from - 2]);
    if (!isUnknown(tokens[from]) || (tokens[from].everyday && !bankOf)) continue;
    let to = from + 1;
    for (let next = to; next < tokens.length; next++) {
      if (isUnknown(tokens[next]) || isGeneric(tokens[next])) to = next + 1;
      else if (["of", "and"].includes(tokens[next].text) && tokens[next + 1] && !isFiller(tokens[next + 1])) { to = next + 2; next++; }
      else break;
    }
    let start = from;
    while (start > 0 && from - start < 3 && (isGeneric(tokens[start - 1]) || isUnknown(tokens[start - 1]))) start--;
    // "State Bank of Inda" is one name.
    if (tokens[start - 1]?.text === "of" && tokens[start - 2] && isGeneric(tokens[start - 2])) for (start -= 2; start > 0 && isGeneric(tokens[start - 1]); ) start--;
    const part = tokens.slice(start, to);
    found.push({ run, from: start, to, ...strength(part), phrase: part.map((token) => token.text).join(" ") });
    from = to;
  }
  return found;
}

const FUNCTION_WORDS = new Set("a an the this that these those it its they them their he she his her i me my we us our you your who whom whose which what when where why how is are was were be been being am do does did done have has had can could will would should may might must to of in on at by for from with within into onto over under up down out off about against and or but nor so if because while not no any all every each some than then as um uh er".split(" "));
const NEGATORS = new Set("not no non without never minus nor neither bar save besides omit omitting skip skipping unrelated arent isnt wasnt werent dont doesnt didnt".split(" "));
const NEGATED_LINKS = new Set("out than include includes including involve involves relate relates concern be been the from by in for about any a an of on over under with to involving related those that are were ones actually really".split(" "));
const AUXILIARY = new Set("has have had did was were".split(" "));
const SUBJECT_END = new Set("have has hold been be fined fine fines penalties penalty get got gotten getting pay paid receive received face faced sanctioned penalised penalized punished actions action record ever actually also really just last recently already previously still in under on by for from since over about with to at against before after between during because given hit done any and? vs versus or".split(" "));
/** Words showing that the subject of a question is not one named company. */
const NOT_A_NAME = new Set(`a an any every each some many much most more all other others another anyone anybody someone somebody everyone everybody who whom which what that this these those it its they them their he she you i we my there people person
 individual individuals firms companies businesses regulator regulators watchdog watchdogs fine fines penalty penalties actions enforcement cases case records sanctions total number amount bank banks firm company business and or biggest largest latest`.split(/\s+/));
const SUBJECT_BEFORE = new Set("has have had did was were is are does against on for about fine fined of at by with and vs versus compare to".split(" "));
const SUBJECT_AFTER = new Set("been be fined fine fines penalties penalty get got pay paid receive received sanctioned penalised actions record have has".split(" "));

function wantFrom(typed: string): Want {
  const text = typed.replace(/\bwho(?:'s|s)\b/g, "who has");
  if (asksRules(text)) return "rules";
  if (asksRisk(text)) return "country";
  if (/\b(?:which|what) (?:sectors?|industr(?:y|ies)|(?:types?|kinds?|sorts?) of (?:firms?|compan(?:y|ies)|business(?:es)?))\b|\b(?:by|per|each|every) (?:sector|industry)\b/.test(text)) return "sectors";
  if (/\b(?:trends?|over time|year by year|year on year|(?:by|per|each|every) year|yearly|annually)\b/.test(text)) return "years";
  if (/\b(?:which|what|who|top|biggest|worst|list(?: of)?|name)\b.*\b(?:firms?|compan(?:y|ies)|banks?|insurers?|lenders?|brokers?|businesses|offenders?|people|individuals?)\b.*\b(?:most|biggest|largest|highest|worst|fined|penalised|sanctioned|hit|paid)\b/.test(text) || /\bwho (?:(?:has|have|had) (?:been )?|(?:was|were|got|gets) |paid |pays )(?:the )?(?:fined|most|biggest|largest|highest|hit|penalised)/.test(text) || /\b(?:most|heaviest|worst)[- ](?:fined|penalised)\b|\bworst offenders?\b|\btop \d* ?(?:firms|companies|banks)\b/.test(text)) return "firms";
  if (/\bwhy\b|^what for$|\bwhat (?:was|were|is|has|have) .+ (?:fined|penalised|sanctioned|punished) for\b|\breasons?\b|\bwhat did .+ do\b|\bwhat went wrong\b|\bdo wrong\b/.test(text)) return "why";
  if (/\b(?:biggest|largest|highest|record|heaviest|greatest)\b.*\b(?:fines?|penalt(?:y|ies)|settlements?|amounts?|one)\b|\bbiggest\b|\blargest\b|^what (?:was|is) the highest$/.test(text)) return "largest";
  if (/\b(?:latest|last|most recent|newest|recent|recently|lately)\b/.test(text)) return "latest";
  if (/^(?:so |and )?when\b|\bwhat (?:date|year|day)\b|\bwhich year\b/.test(text)) return "when";
  if (/^(?:so |and |but )?(?:has|have|had|was|were|did|is|are|does|do)\b|\bany (?:fines?|penalt|enforcement|actions?)|\bever been\b/.test(text)) return "whether";
  return "";
}

const CONTINUES = /^compare (?:it |that |them |this )?(?:with|to|against)\b|^(?:and|but|also|i mean|i meant|sorry|no|actually|what about|how about|what if|same|do the same|now (?:just|only)|then|ok|only|just|add|include|instead|plus)\b|\b(?:they|them|their|theirs|it|its|those|these|that|this one|instead|too|as well|same|similar|ones|any other|any more|others)\b|\b(?:only|specifically|i meant?)$/;

/** What our records of a UK regulator leave out, so a count is never read as everything it did. */
const PARTIAL: ReadonlyArray<[code: string, sector: string, note: string]> = [
  ["SRA", "Legal services", "Our Solicitors Regulation Authority records cover law firms, not individual solicitors, and start in September 2023."],
  ["TPR", "Pensions", "The Pensions Regulator names only some of those it fines, and our records of its fines start in July 2023."],
  ["FRC", "", "FRC fines are shown after any discount for settling early."],
];

/** "The pensions regulator" is the UK's, unless the question names another country: "Irish pensions regulator". */
const SPECIALIST = /\b(?:audit|accounting|accountancy|pensions?|payments?|payment services|solicitors?|legal|data(?: protection)?|privacy) (?:regulator|watchdog)/;

/** "ICO" is also an initial coin offering. Read it that way beside coin wording, or a regulator or country outside the UK. */
export function coinOffering(question: string, now: number) {
  if (!/\b(?:icos?|initial coin offerings?)\b/i.test(question)) return question;
  const plain = question.replace(/\b(?:icos?|initial coin offerings?)\b/gi, " ");
  const named = parseAsk(plain, now);
  const listed = /\bico\b['’s]*\s*(?:,|\/|&|\+|\b(?:and|or|vs?|versus|against|with|than)\b)|(?:,|\/|&|\+|\b(?:and|or|vs?|versus|against|with|than))\s*(?:the |uk )*ico\b/i.test(question);
  const abroad = !listed && (named.codes.some((code) => !["FCA", "PRA"].includes(code)) || (named.countries.length > 0 && !named.countries.some((place) => ["GB", "UK", "Europe"].includes(place))));
  const coins = /\b(?:icos|initial coin|crypto\w*|tokens?|coins?|bitcoin|blockchain|scams?|frauds?|fraudulent|unregistered|promoters?)\b/i.test(question);
  if (!abroad && !coins) return question;
  return question.replace(/\b(?:icos?|initial coin offerings?)\b/gi, /\bcrypto/i.test(question) ? " " : "crypto").replace(/\s+/g, " ").trim();
}

export function understand(input: string, params: URLSearchParams, names: NameIndex, now = new Date().getUTCFullYear(), month = new Date().getUTCMonth() + 1): Understanding {
  const raw = input.trim().replace(/\s+/g, " ").replace(/[?!.\s]+$/, "");
  if (!raw || raw.length > 240) return { error: raw ? "Please shorten that question." : "Enter a question about a firm, regulator or topic." };
  const old = params.get("q") || "";
  const prior = parseAsk(old, now);
  const restart = /^(?:new(?: question)?\s*:|new question|start over)\s*/i;
  const scrapped = /^(?:ok |no |actually )*(?:forget|scrap|ignore|never ?mind|drop) (?:that|it|this|all that|all of that)\b[ ,.]*/i;
  const turnsTo = /^(?:(?:ok|okay|now|right|so|and)[ ,]+)*(?:tell me about|let'?s talk about|moving on to|different question)\b(?! (?:it|that|this|them|those|these|the)\b)/i;
  const alone = !old || !!prior.error || [restart, scrapped, turnsTo].some((pattern) => pattern.test(raw));
  if (alone && pointsBack(raw)) return { error: "Which firm or regulator do you mean? Type its name." };
  // "Show us" is a person speaking, not a country.
  const question = coinOffering(raw.replace(restart, "").replace(scrapped, "") || raw, now).replace(/\b(show|tell|give|get|find|let|help|send) us\b/gi, "$1 me")
    // "Who did the FCA nab" is not about National Australia Bank.
    .replace(/\b([Ww]ho|firms|banks|companies)\b(.*?)\bnab(?:bed)?\b(?!.*\b(?:fine|penal|sanction|ban))/g, "$1$2 fined");
  if (!alone) {
    const focus = focusFor(question);
    if (focus) return { focus };
  }
  const lower = question.toLowerCase().replace(/[’`]/g, "'");
  const LEAVE_OUT = "I can’t leave things out of an answer yet. Ask for the regulators, places or years you do want.";
  if (/\b(?:not (?:about|for|from|in|by|related to|involving)|excluding|excl|exclude|except|apart from|other than|not including|not counting|aside from|ignoring|outside(?: of)?)\b|\bex\. |\b(?:everyone|everybody|anyone|everything|all) but\b/.test(lower)) return { error: LEAVE_OUT };
  if (/\bnothing to do with\b|(?:\bnot|n't) (?:be )?(?:included|counted)\b|\b(?:taken|left|stripped|filtered) out\b|\b(?:excluded|omitted)$|(?<!\b(?:set|put|setting|putting) )\baside\b|\bnon[- ]?bank(?:s|ing)?\b/.test(lower)) return { error: LEAVE_OUT };
  if (/(?<!\bat )\bleast\b(?! £?\d)|\b(?:smallest|lowest|fewest|tiniest)\b/.test(lower)) return { error: "I can’t rank from the smallest up yet. Try “biggest FCA fines” or “latest FCA fines”." };
  if (/\b(?:earliest|oldest|first ever|very first|first)\b (?:ever |recorded |known )?(?:(?:fca|sec|bafin|uk|us|aml) )?(?:fines?|penalt(?:y|ies)|cases?|actions?)\b/.test(lower)) return { error: "I can’t sort from the oldest yet. Add a year or a range, such as “FCA fines before 2005”." };

  if (/\b(?:not|without|minus|never|skip|skipping|omit|omitting|bar|besides|leave out)\s+(?:(?:in|since|before|after|from|during|for|until)\s+)?(?:(?:the\s+)?(?:last|this|past)\s+(?:year|month|decade|\d)|(?:19|20)\d\d)/.test(lower)) return { error: LEAVE_OUT };
  if (/(?:\b(?:never|not|no)\b|n't\b)/.test(lower) && /\b(?:which|what|any|list|show|who)\b.*\b(?:firms?|compan(?:y|ies)|banks?|insurers?|brokers?|who)\b.*\b(?:never|not|haven't|hasn't|no) (?:ever )?(?:been )?(?:fined|penalised|sanctioned|fines?)\b/.test(lower)) return { error: "I only hold records of firms that were penalised, so I can’t say which were not." };
  if (alone && /^(?:so |and )?(?:has|have|was|is|did) (?:the|this|that|my|our|your) (?:bank|company|firm|insurer|lender|broker) (?:ever |been |had |got |get |in |fined|safe|ok)/.test(lower)) return { error: "Which company do you mean? Type its name." };
  if (/\b(?:in|to|as) (?:us )?(?:dollars|euros?|usd|eur)\b/.test(lower)) return { error: "I can only show amounts in pounds." };
  if (/^(?:please |can you |could you )*(?:write|draft|compose) |^how (?:do|can|should|would) (?:i|we) (?!find|see|search|look|check|know|tell)/.test(lower) && !asksRules(lower)) return { error: "I can only look up enforcement records. Try “Has Barclays been fined?” or “FCA fines last year”." };
  if (/^who\b.*\b(?:haven't|hasn't|have not|has not|never)\b/.test(lower)) return { error: "I only hold records of firms that were penalised, so I can’t say which were not." };
  if (!alone && /\bsame year\b/.test(lower) && !prior.years.length) return { error: "Which year? Add it to the question, such as “fines in 2022”." };
  if (!alone && /\bwhich of (?:the|those|these) two\b|\b(?:out of|between) (?:those|the|these) two\b|\bwhich (?:one |of (?:them|those|the two) )?(?:was|is|has|had) (?:the )?(?:bigger|worse|more|higher)\b/.test(lower)) return { error: "I can look at one company at a time, so I can’t rank them against each other." };

  if (!alone && /^(?:and |so |but )?(?:is|was|isn't|wasn't) (?:that|this|it) (?:not )?(?:considered )?(?:quite |very |unusually |really )?(?:a lot|bad|high|low|normal|unusual|serious|typical|big|small|much|large|significant|average|many)\b(?!.*\bthan\b)/.test(lower)) return { error: "I can’t say whether that is high or low. To compare, ask about another firm, another year, or the biggest fines." };
  /** "More than last year?" and "compare with 2023" want the years side by side. */
  const sideBySide = !alone && /^(?:and |so |but |ok )*(?:(?:is|was) (?:that|it|this) )?(?:more|less|fewer|higher|lower|up|down|bigger|smaller|worse|better|compare|compared|vs|versus|how (?:does|did) (?:that|it|this) compare)\b/.test(lower);
  const notes: string[] = [];
  const quoted: string[] = [];
  // "Any sanctions against Barclays" asks about penalties, not breaches of sanctions law.
  const plain = spokenYears(lower.replace(/\bn[- ]twenty[- ]six\b/g, "n26").replace(/\bjay pee\b/g, "jp").replace(/\b(?:and )?a (?:little )?bit\b/g, " ").replace(/\bin the dog ?house\b/g, "fined").replace(/\b(los[et]|losing|revoked|withdrawn|withdrew|cancelled) (its|their|his|her|the) authori[sz]ations?\b/g, "$1 $2 licence").replace(/\b(bann?e?d?|bans|barred|prohibited|suspended) for life\b/g, "$1").replace(/\bh s b (?:c|see|sea)\b/g, "hsbc")).replace(/\bfor sanction\b/g, "for sanctions").replace(/≥\s*/g, "at least ").replace(/≤\s*/g, "up to ").replace(/\bsanctions (?=(?:against|on|for|imposed|issued|from|by|given)\b)/g, "penalties ");
  let text = plain.replace(/["“”]([^"“”]+)["“”]/g, (_, name) => (quoted.push(name.trim()), CUT));
  const sums = readAmounts(text, notes);
  const showing = alone ? [] : params.get("period") ? [Number(params.get("period"))] : prior.years;
  const dates = readDates(sums.text, now, notes, month, showing);
  if (sums.error || dates.error) return { error: sums.error || dates.error };
  text = dates.text.replace(/([\p{L}\p{N}]+)'s(?![\p{L}\p{N}])(?=(?: ([\p{L}\p{N}]+))?)/gu, (whole, word, following) => (names.keepsPossessive(word + "s", following) ? word + "s" : /^(?:what|who|when|where|why|how|it|that|there|let)$/.test(word) ? whole : word));
  if (/\b(?:average|mean|median|typical|percent(?:age)?|proportion)\b/.test(text.replace(/\bi mean\b/g, ""))) notes.push("I can’t work out averages or percentages yet. This shows the number of records and the total.");

  if (/\b(?:by|per|each|every) (?:month|quarter|week)\b|\b(?:monthly|quarterly|weekly)\b/.test(text)) notes.push("I can break this down by year but not by month, quarter or week.");
  if (/\b(?:on|against|only|just|to) (?:the )?(?:individuals?|people|persons|firms?|companies)\b|\b(?:individuals?|people|firms?|companies) only\b/.test(text)) notes.push("I can’t separate people from firms yet, so this covers both.");
  if (/\b(?:ceo|cfo|chief executive|directors?|boss(?:es)?|chairman|employees?|staff|executives?|traders?)\b/.test(text)) notes.push("I can’t tell which records involve a firm’s directors or staff. If you know the person’s name, try that.");

  // Whether to look at one company, its documented group, or similar names.
  const wide = /\b(?:wider group|whole group|verified group|full group|group|subsidiar(?:y|ies)|parent and subsidiaries)\b/.test(text);
  const similar = /\b(?:related names|similar names|name matches)\b/.test(text);
  const narrow = /\b(?:company only|only the company|just the company|parent only|company alone|bank alone|company itself|the parent)\b/.test(text);
  text = text.replace(/\b(?:related names|similar names|name matches|company only|only the company|just the company|parent only|company alone|bank alone|company itself|(?:wider|whole|verified|full) group|(?:including|include|with) (?:its |their |the )?subsidiaries)\b/g, CUT);

  // "Forget the topic", "any country", "everything": drop part of the earlier question.
  text = text.replace(/\bnot (?:just|only) [^,¦]*/g, CUT);
  const drop = { industries: false, topics: false, codes: false, countries: false, years: false };
  text = text.replace(/\b(?:forget|drop|ignore|never ?mind|scrap|remove|clear|take off|get rid of|lose the) (?:about )?([^,¦]*)/g, (said: string, what: string) => {
    // Clear Channel Outdoor is a company.
    if (names.isWholeName(said.trim().split(/\s+/).slice(0, 3).join(" "))) return said;
    const meanings = tokenise(what).flat().map((token) => token.meaning?.kind);
    if (/\b(?:topics?|themes?|reasons?)\b/.test(what) || meanings.some((kind) => kind === "topic" || kind === "control")) drop.topics = true;
    if (/\bsectors?\b/.test(what) || meanings.includes("sector")) drop.industries = true;
    if (/\bregulators?\b/.test(what) || meanings.includes("code")) drop.codes = true;
    if (/\b(?:country|countries|place|region)\b/.test(what) || meanings.includes("country")) drop.countries = true;
    if (/\b(?:years?|dates?|period)\b/.test(what)) drop.years = true;
    return CUT;
  });
  if (/\b(?:any|all|every|other) (?:topics?|themes?|reasons?)\b/.test(text)) drop.topics = true;
  if (/\b(?:any|all|every) regulators?\b/.test(text)) drop.codes = true;
  if (/\b(?:anywhere|everywhere|worldwide|globally|(?:all|any|every|other) countr(?:y|ies)|all over the world)\b/.test(text)) drop.countries = drop.codes = true;
  const typedForm = new Map<string, string>();
  // "David Johnson Whiting" is somebody on the records: "whiting" is not a slip for "writing".
  const stretches = text.split(/[^\p{L}\p{N}\s.&'-]+/u).map((part) => nameTokens(part));
  const inName = (word: string) => {
    const phrases = new Set(stretches.flatMap((words) => words.flatMap((_, from) => [2, 3, 4, 5, 6].flatMap((size) => {
      const name = words.slice(from, from + size);
      return name.length === size && name.includes(word) ? [name.join(" ")] : [];
    }))));
    return [...phrases].slice(0, 40).some((phrase) => {
      const name = phrase.split(" ");
      return names.isWholeName(phrase) || (name.length < 5 && names.people(phrase).some(({ label }) => name.every((part) => nameTokens(label).includes(part))));
    });
  };
  // Without the dates, so "last year" is not read as "the last one".
  const corrected = (word: string): string => {
    if (VOCABULARY.has(word) || inPhrase(word) || isEveryday(word) || names.has(word)) return word;
    if (word.endsWith("s") && (names.has(word.slice(0, -1)) || VOCABULARY.has(word.slice(0, -1))) && !inName(word)) {
      typedForm.set(word.slice(0, -1), word);
      return word.slice(0, -1);
    }
    const meant = [...nameTokens(word)].length === 1 ? intendedWord(word) : undefined;
    if (!meant || inName(word)) return word;
    // "loyds" is likelier to be Lloyds than "loads".
    const kind = VOCABULARY.get(meant)?.kind;
    const capital = new RegExp(`(?<=\\S\\s+)${word[0].toUpperCase()}${word.slice(1)}(?![\\p{L}])`, "u").test(question);
    if ((kind === "filler" || kind === "generic") && (capital || names.nearly(word) || question.split(" ").length <= 4)) return word;
    notes.push(`I read “${word}” as “${meant}”.`);
    return meant;
  };
  const settled = new Map<string, string>();
  text = text.replace(/(?<![\p{L}\p{N}])\p{L}{4,}(?![\p{L}\p{N}])/gu, (word) => {
    if (!settled.has(word)) settled.set(word, corrected(word));
    return settled.get(word)!;
  });
  // "H20" typed with a zero.
  text = text.replace(/(?<![\p{L}\p{N}£$€])(?=[a-z\d]*[a-z])(?=[a-z\d]*0)[a-z\d]{3,}(?![\p{L}\p{N}])/gu, (word) => (VOCABULARY.has(word) || names.has(word) || !names.has(word.replace(/0/g, "o")) ? word : word.replace(/0/g, "o")));
  const asked = text.replace(/ ?¦ ?/g, " ").trim();
  const runs = tokenise(text);
  // "Commerzbank? No, UniCredit": what follows replaces the same part of what came before.
  const turn = /(?:[?,;.…¦-]+\s*)(?:(?:oh |um |uh )*(?:no|nope|actually|sorry|wait|i mean|i meant|or rather|just)[\s,.…]+)+(?=\S)/.exec(text);
  const fresh = turn && turn.index > 0 ? tokenise(text.slice(0, turn.index)).length : 0;
  const kindsAfter = new Set<Meaning["kind"]>(runs.slice(fresh).flat().flatMap((token) => (token.meaning && "value" in token.meaning ? [token.meaning.kind] : [])));
  const replaced = (run: number, kind: Meaning["kind"]) => run < fresh && (kindsAfter.has(kind) || (["code", "country"].includes(kind) && ["code", "country", "outside"].some((place) => kindsAfter.has(place as Meaning["kind"]))));
  const plan: Plan = { ...parseAsk("fines", now), years: dates.years, minimum: sums.minimum, maximum: sums.maximum, atLeast: sums.atLeast, codes: [], countries: [], topics: [], industries: [], controlCodes: [], firm: "", group: false };

  // "Not the FCA", "no AML", "every country but the UK": never answer the opposite of what was asked.
  for (const [run, tokens] of runs.entries()) for (const [at, token] of tokens.entries()) {
    const word = token.text;
    const next = tokens[at + 1]?.text;
    const but = word === "but" && tokens.slice(0, at).some((before) => ["every", "all", "any", "each", "anywhere", "everywhere", "anyone", "everyone", "anything", "everything"].includes(before.text));
    const phrase = (["leave", "leaving"].includes(word) && next === "out") || (word === "rather" && next === "than") || (word === "instead" && next === "of") || (word === "save" && next === "for");
    if ((token.meaning && !isFiller(token)) || !(but || phrase || NEGATORS.has(word))) continue;
    // "Fined for not reporting" describes the breach; "Didn’t the FCA…?" and "No, the FCA" are not exclusions.
    if (["for", "had", "having", "have", "has", "why"].includes(tokens[at - 1]?.text) || (at === 0 && run === 0 && word !== "not" && word !== "without" && ["the", "i", "just", "its", "it"].includes(tokens[at + 1]?.text))) continue;
    let to = at + 1;
    while (tokens[to] && NEGATED_LINKS.has(tokens[to].text)) to++;
    const left = tokens[to];
    if (!left) continue;
    if (left.meaning && FILTERS.includes(left.meaning.kind)) {
      if (word === "non" && /^(?:disclos|report|complian|payment|cooperat|financial)/.test(left.text)) continue;
      return { error: LEAVE_OUT };
    }
    // "Barclays, not HSBC": leave the second name out.
    if (word === "not" && isUnknown(left) && names.has(left.text)) {
      if (!runs.flat().some((other) => other !== left && isUnknown(other) && !other.everyday)) return { error: LEAVE_OUT };
      tokens.splice(at, to + 1 - at);
    }
  }

  // "Over poor treatment of customers": say so when a reason was not recognised.
  if (!runs.flat().some((token) => token.meaning && ["topic", "control"].includes(token.meaning.kind)))
    for (const tokens of runs) {
      const at = tokens.findIndex((token) => ["for", "over", "about", "regarding", "due"].includes(token.text));
      const reason = at < 0 ? [] : tokens.slice(at + 1, at + 7);
      const stop = reason.findIndex((token) => token.meaning && FILTERS.includes(token.meaning.kind) || ["in", "since", "by", "last", "before", "after"].includes(token.text));
      const words = stop < 0 ? reason : reason.slice(0, stop);
      if (words.some((token) => token.everyday) && !words.some((token) => isUnknown(token) && !token.everyday) && !names.has(words.map((token) => token.text).join(" ")))
        notes.push(`I didn’t recognise “${words.map((token) => token.text).join(" ")}” as a topic, so this covers every reason.`);
    }

  // 1. The company.
  const nameAfter = fresh > 0 && runs.slice(fresh).some((tokens) => tokens.some((token) => isUnknown(token) && !token.everyday));
  const usable = (span: Span) => !(nameAfter && span.run < fresh);
  const spans = findNames(runs, names).filter(usable);
  let scope: string = "company";
  let chosen: Span | undefined = quoted.length ? undefined : spans[0];
  const loose = runs.flatMap((tokens, run) => unknownRun(tokens, run)).filter(usable);
  const typedAs = (phrase: string) => {
    const pattern = phrase.split(" ").map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("[^\\p{L}\\p{N}]+");
    return question.match(new RegExp(pattern, "iu"))?.[0] ?? phrase;
  };
  const answerFor = (option: NameOption, extra: string[] = []): Understanding => finish({ ...plan, firm: option.label }, option.scope, [...notes, ...extra]);
  const offer = (options: NameOption[], error: string): Understanding => ({ error, choices: options.flatMap((option) => {
    const { next, notes: said } = answerFor(option);
    return next ? [{ ...(said?.length ? { notes: said } : {}), label: option.scope === "group" && !relationship(option.label) ? option.label + " (all names)" : option.scope === "group" ? relationship(option.label)!.family.brand + " (all names)" : option.label, n: option.n, next }] : [];
  }) });

  // Asked for by its country, it is the American one.
  if (/(?:\b(?:the|a|an|that) (?:us|u\.s\.|american) (?:bank )?(?:called |named )?|\b(?:us|american) bank (?:called |named )?|\b(?:american|us|u\.s\.) )bank of england\b|\bbank of england\b.*\b(?:fdic|occ|frb|federal reserve)\b|\bbank of england\b.*\b(?:in the us|in america|arkansas)\b/.test(lower) && names.resolve("Bank of England").kind === "match") {
    const outcome = kindAsked(lower);
    return { next: new URLSearchParams({ ask: "1", q: `"Bank of England" ${outcome || /\b(?:actions?|records?)\b/.test(lower) || !/\bfine[ds]?\b/.test(lower) ? "actions" : "fines"}`, ...(isOutcome(outcome) ? { kind: outcome } : {}) }).toString() };
  }
  // The Bank of England fines firms here, and an American bank of the same name has been penalised.
  if (/\b(?:(?:has|have|had) (?:the )?(?:bank of england|boe) (?:ever )?(?:been|got|received)|(?:was|were|is) (?:the )?(?:bank of england|boe) (?:ever )?(?:fined|banned|penali[sz]ed|sanctioned|suspended|warned)|did (?:the )?(?:bank of england|boe) (?:ever )?(?:get|receive))\b/.test(lower)) {
    const bank = names.resolve("Bank of England"), outcome = kindAsked(lower);
    const about = (who: string) => new URLSearchParams({ ask: "1", q: `${who} ${outcome ? "actions" : "fines"}`, ...(isOutcome(outcome) ? { kind: outcome } : {}) }).toString();
    return { error: "The Bank of England fines firms in the UK. A US bank with the same name is also on our records. Which did you mean?", choices: [{ label: outcome ? "Action by the Bank of England" : "Fines by the Bank of England", n: 0, next: about("PRA") }, ...(bank.kind === "match" ? [{ label: "The US bank called Bank of England", n: bank.n, next: about('"Bank of England"') }] : [])] };
  }

  // "Has Capital One been fined?": where a sentence puts its subject, ordinary words are a name too.
  const subject = quoted.length ? undefined : subjectOf(runs, !alone);
  if (subject && !(chosen && chosen.run === subject.run && chosen.from < subject.to && chosen.to > subject.from && (chosen.strong || chosen.to - chosen.from >= subject.to - subject.from))) chosen = subject;

  // "Fines against Capital One": capitals mark a name even when its words are ordinary ones.
  const proper = quoted.length ? [] : capitalised(runs, question, names);
  if (!subject || !chosen?.strong || chosen !== subject) {
    const best = proper.find((span) => !(chosen && chosen.run === span.run && chosen.from < span.to && chosen.to > span.from));
    if (best && !chosen) chosen = best;
    else if (best && chosen && joinedTo(runs, chosen, best)) spans.push(best);
  }
  // A name of three words or more, exactly as recorded, is never cut down to a shorter one.
  const inFull = quoted.length ? undefined : runs.flatMap((tokens, run) => tokens.flatMap((_, from) => [3, 4, 5, 6, 7, 8, 9].flatMap((size) => {
    const part = tokens.slice(from, from + size), phrase = part.map((token) => token.text).join(" ");
    const known = part.some(isUnknown) || (part.some(isGeneric) && part.every((token) => isGeneric(token) || isFiller(token)));
    return part.length === size && !isFiller(part[0]) && known && names.isWholeName(phrase) ? [{ run, from, to: from + size, ...strength(part), phrase }] : [];
  }))).sort((a, b) => b.to - a.to + a.from - b.from)[0];
  if (inFull && (!chosen || (chosen.run === inFull.run && chosen.from >= inFull.from && chosen.to <= inFull.to))) chosen = inFull;
  // "Capital one", with nothing else said.
  if (!chosen && !quoted.length && runs.length === 1 && runs[0].length > 1 && runs[0].length < 6 && runs[0].every((token) => isGeneric(token) || isUnknown(token) || isFiller(token)) && runs[0].some((token) => !isFiller(token))) {
    const phrase = runs[0].map((token) => token.text).join(" ");
    if (names.has(phrase)) chosen = { run: 0, from: 0, to: runs[0].length, ...strength(runs[0]), phrase };
  }

  // 2. Everything else that is not part of the company.
  // In "AIB and Bank of Ireland", neither name is a place to search in.
  let alsoNamed: Span | undefined;
  const inside = (run: number, at: number) => [chosen, alsoNamed].some((span) => span && span.run === run && at >= span.from && at < span.to);
  const readFilters = () => {
    const outside: Meaning[] = [];
    for (const key of ["codes", "countries", "topics", "industries", "controlCodes"] as const) plan[key] = [];
    runs.forEach((tokens, run) => tokens.forEach((token, at) => {
      // "Aviva insurance" names the firm; it does not ask for a type of firm.
      if (chosen && run === chosen.run && at === chosen.to && token.meaning?.kind === "sector" && !/s$/.test(token.text.replace(/^payments$/, ""))) return;
      // "The Dutch bank ING": the place describes the firm.
      if (chosen && run === chosen.run && token.meaning?.kind === "country" && at < chosen.from && chosen.from - at <= 3 && tokens.slice(at + token.part, chosen.from).some((word) => ["bank", "company", "firm", "broker", "lender", "insurer", "app"].includes(word.text)) && !["in", "from"].includes(tokens[at - 1]?.text)) return;
      // "The Italian one, UniCredit" and "auditors Ernst & Young" also describe it, as does "banks like Monzo".
      if (chosen && token.meaning?.kind === "country" && tokens[at + 1]?.text === "one" && (run + 1 === chosen.run || run === chosen.run)) return;
      if (chosen && run === chosen.run && token.meaning?.kind === "sector" && at < chosen.from) {
        const between = tokens.slice(at, chosen.from).filter((word) => word.phrase !== token.phrase).map((word) => word.text).join(" ");
        if (["", "like", "such as", "called", "named"].includes(between)) return;
      }
      if (token.part || inside(run, at) || !token.meaning || !("value" in token.meaning) || replaced(run, token.meaning.kind)) return;
      const { kind, value } = token.meaning;
      if (kind === "outside") outside.push(token.meaning);
      else {
        const target = { code: plan.codes, country: plan.countries, topic: plan.topics, control: plan.controlCodes, sector: plan.industries }[kind];
        if (!target.includes(value)) target.push(value);
      }
    }));
    const anyBank = /\b(?:any|every|other|all|each) (?:[a-z]+ )?banks?\b/.test(text);
    if (runs.flat().some((token) => token.text === "bank" && isGeneric(token)) && !plan.industries.length && !chosen && !quoted.length && (alone || !prior.firm || anyBank)) plan.industries.push("Banking");
    return outside;
  };

  const finish = (p: Plan, wanted: string, said: string[]): Understanding => {
    const reading = wantFrom(asked);
    const implied = reading === "rules" ? impliedRules(lower, p) : undefined;
    if (implied) p = { ...p, controlCodes: [...p.controlCodes, ...implied.controls], topics: [...p.topics, ...implied.topics], countries: [...p.countries, ...implied.countries] };
    const subject = p.codes.length || p.topics.length || p.years.length || p.countries.length || p.minimum || p.maximum || p.controlCodes.length || p.industries.length;
    const asksKind = kindAsked(lower), notHeld = outcomeNotHeld(lower);
    const noun = asksKind ? true : !!notHeld || (/\b(?:actions?|notices?|orders?|enforcement)\b/.test(lower) && !/\b(?:fines?|fined|penalt(?:y|ies))\b/.test(lower));
    const saidMoney = /\b(?:fines?|fined|penalt(?:y|ies)|actions?|notices?|enforcement)\b/.test(lower) || !!asksKind;
    // "Lost its licence" is an outcome, not the topic of licensing.
    if (asksKind === "licences") p.topics = p.topics.filter((topic) => !["LICENSING", "AUTHORISATION", "AUTHORIZATION", "REGISTRATION"].includes(topic));
    p = { ...p, allActions: noun };
    p.byValue = /\b(?:how much|most money|value|amount|largest|biggest|highest|heaviest|total|most expensive|cost|paid|pay|sum|worth)\b/.test(lower);
    const continues = CONTINUES.test(lower);
    // A bare name after "FINRA fines for record keeping" narrows that answer; "is Revolut safe" is a new question.
    const narrows = !!p.firm && !saidMoney && lower.split(" ").length <= 5 && !/^(?:is|are|can|should)\b(?!.*\b(?:there|list|included)\b)/.test(lower);
    const merge = !alone && (continues || narrows || (!p.firm && !/\b(?:fines|penalties|enforcement actions?)\b.*\b(?:by|from|in|for|against)\b/.test(lower) && (!saidMoney || !subject || lower.split(" ").length <= 3)));
    let next = wanted;
    if (merge) {
      const adding = /\b(?:add|too|also|plus|include|as well|compare (?:that |it |them |this )?(?:with|to|against))\b/.test(lower);
      for (const key of ["codes", "countries", "topics", "industries", "controlCodes"] as const)
        if (!p[key].length || adding) p[key] = [...new Set([...prior[key], ...p[key]])];
      if (sideBySide && dates.years.length && showing.length) p.years = [...new Set([...showing, ...dates.years])].sort((a, b) => a - b);
      // A regulator replaces a place, and a place replaces a regulator, unless both were asked for.
      if (!adding && plan.countries.length && !plan.codes.length) p.codes = [];
      if (!adding && plan.codes.length && !plan.countries.length) p.countries = [];
      if (!p.years.length || adding) p.years = [...new Set([...showing, ...p.years])].sort((a, b) => a - b);
      // "Over £1m", then "under £5m", means between the two.
      if (!p.minimum && (!p.maximum || prior.minimum < p.maximum)) [p.minimum, p.atLeast] = [prior.minimum, prior.atLeast];
      if (!p.maximum && !(sums.minimum && prior.maximum <= sums.minimum)) p.maximum = prior.maximum;
      if (p.firm && prior.firm && p.firm !== prior.firm && /\b(?:compare|compared|versus|vs|against|more than|worse than)\b/.test(lower)) said = [...said, `I look at one company at a time, so this is ${p.firm} only.`];
      if (!p.firm && prior.firm && /\bwho\b.*\b(?:more|most|worse)\b/.test(lower)) return { error: "I can look at one company at a time, so I can’t rank them against each other." };
      if (!p.firm) {
        p.firm = prior.firm;
        next = params.get("scope") || (prior.group ? "verified" : "company");
      }
      if (!saidMoney) p.allActions = params.has("kind") ? params.get("kind") !== "fines" : prior.allActions;
      if (!/\b(?:count|number|most|how many)\b/.test(lower)) p.byValue ||= prior.byValue;
    }
    const heardNothing = merge && !chosen && !quoted.length && !Object.values(drop).some(Boolean) && !wide && !similar && !narrow && !saidMoney && !wantFrom(asked) && !dates.years.length && !sums.minimum && !sums.maximum
      && ![plan.codes, plan.countries, plan.topics, plan.industries, plan.controlCodes].some((list) => list.length) && !/\b(?:how|much|many|total|all|any|everything|when|who|where|count|number|value|amount|together|what|whats|which|whos|list|show)\b/.test(lower)
      && runs.flat().some((token) => isUnknown(token) || isGeneric(token));
    if (heardNothing) return { error: "I didn’t follow that. Try a company, a regulator, a country or a year, such as “what about 2024?”" };
    if (/\ball years|any year|all time|ever\b/.test(lower) && !dates.years.length) p.years = [];
    for (const key of ["codes", "countries"] as const) if (drop[key] && !plan[key].length) p[key] = [];
    if (drop.topics && !plan.topics.length && !plan.controlCodes.length) p.topics = p.controlCodes = [];
    if (drop.years && !dates.years.length) p.years = [];
    if ((drop.industries && !plan.industries.length) || /\ball sectors\b/.test(lower)) p.industries = [];
    if (/\b(?:any amount|remove the minimum|any size)\b/.test(lower)) p.minimum = p.maximum = 0;
    if (/\b(?:all|any|every|other) (?:other )?(?:[a-z]+ )?(?:firms?|compan(?:y|ies)|banks?|insurers?|brokers?|lenders?)\b/.test(lower) && !chosen) p.firm = "";
    if (merge && prior.firm && !chosen && /\b(?:who|anyone|anybody|any firms?) else\b/.test(lower) && !/\bsame (?:company|firm|bank)\b/.test(lower)) {
      if (/\b(?:by|from) (?:who|anyone|anybody) else\b/.test(lower)) p.codes = plan.codes;
      else p.firm = "";
      if (!p.firm && ![p.codes, p.countries, p.topics, p.industries, p.controlCodes, p.years].some((list) => list.length)) return { error: "Who else for what? Add a regulator, topic or year, such as “who else did the FCA fine in 2025?”" };
    }
    // Once one firm is named, its type no longer matters.
    if (p.firm) p.industries = [];
    if ((wide || similar || narrow) && !p.firm && (merge || !subject)) return { error: "Which firm should I use? Type its name." };
    if (p.firm && (wide || similar || narrow)) {
      const profile = relationship(p.firm);
      if (narrow) next = "company";
      else if (similar) next = "group";
      else if (profile) next = "verified";
      else if (!/\bgroup\b/.test(chosen?.phrase ?? "")) {
        next = "group";
        said = [...said, "I don’t have a checked list of this group’s companies. This includes every name that starts the same way."];
      }
    }
    if (!p.firm) next = "company";
    if (!p.firm && !p.industries.length && /\b(?:casinos|bookmakers|bookies|betting (?:shops|firms|companies)|gambling (?:firms|companies)|auction houses|football clubs)\b/.test(lower)) said = [...said, "I can’t pick out that type of firm yet, so this covers every type."];
    const inBritain = !p.countries.length || p.countries.some((place) => ["GB", "UK", "Europe"].includes(place));
    if (!p.firm) said = [...said, ...PARTIAL.filter(([code, sector]) => p.codes.includes(code) || (!p.codes.length && inBritain && p.industries.includes(sector))).map(([, , note]) => note)];
    if (!p.firm && !p.codes.length && inBritain && p.industries.includes("Pensions")) said = [...said, "It also fines employers over workplace pensions. Ask for “TPR fines” to see those."];
    // Say which words played no part, unless a note has already mentioned them.
    const unused = runs.flatMap((tokens, run) => tokens.filter((token, at) => token.text !== "and" && ((isUnknown(token) && token.text.length > 2) || (proper.some((span) => span.run === run && at >= span.from && at < span.to))) && !inside(run, at) && !implied?.used.test(token.text)).map((token) => typedAs(token.text)));
    const idle = unused.filter((word) => !said.some((note) => note.toLowerCase().includes(word.toLowerCase())));
    // Never answer "the rules on whistleblowing" with every rule we hold.
    const unheld = [...new Set([...unused, ...(/\bbreach/.test(lower) ? ["breach"] : [])])].slice(0, 3);
    if (reading === "rules" && !p.firm && !p.topics.length && !p.controlCodes.length && unheld.length) return { error: `We don’t hold rules on ${unheld.map((word) => `“${word}”`).join(", ")} yet. Try customer due diligence, sanctions, market abuse, client money, complaints, governance or capital.` };
    if (idle.length) said = [...said, `I didn’t use ${[...new Set(idle)].slice(0, 4).map((word) => `“${word}”`).join(", ")}${new Set(idle).size > 4 ? " and some other words" : ""}.`];
    if (p.years.length && p.years[0] < 2013 && (p.firm || p.codes.includes("FCA") || p.countries.includes("GB")) && (!p.codes.length || p.codes.includes("FCA")) && (!p.countries.length || p.countries.includes("GB"))) said = [...said, "Our UK records start in 2013, so fines by the Financial Services Authority before then are not included."];
    else if (/\b(?:fsa|financial services authority)\b/.test(lower) && p.codes.includes("FCA")) said = [...said, "Our UK records start in 2013, when the FCA replaced the Financial Services Authority."];
    // The ICO's largest fines are older than our records, so never let the first one we hold read as the first it issued.
    const dataProtection = p.codes.includes("ICO") || (!p.codes.length && p.topics.includes("DATA_PROTECTION") && (!p.countries.length || p.countries.some((place) => ["GB", "UK"].includes(place))));
    if (dataProtection && (!p.years.length || Math.min(...p.years) < 2022)) said = [...said, "Our ICO records start in 2022, so its earlier cases are not included."];
    if (asksKind === "bans" && /\b(?:for life|lifetime|life(?:long)?|permanent(?:ly)?|forever|(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|twenty)[- ](?:years?|months?)|how long)\b/.test(lower.replace(/\b(?:last|past|previous|recent) (?:\w+ )?(?:years?|months?)\b/g, " "))) said = [...said, "I can’t filter bans by how long they last, so this covers every ban. The record or its official notice gives the length."];
    if (asksKind === "convictions" && !p.firm) said = [...said, `This covers convictions and sentences of every kind, not only prison.${p.years.length ? " The year is when the regulator acted, which can be after the conviction." : ""}`];
    if (notHeld) said = [...said, `I can’t pick out “${notHeld}” as an outcome yet, so this covers every enforcement record. Open one to see what happened.`];
    const judging = /\b(?:will|going to|gonna|likely to|should i|would you|recommend|safe|trustworthy|(?:can|could|should|do|would) (?:i|we|you) trust|legit|reputable|good|better|worst|predict|next year|reckon (?:gets|will)|(?:gets?|be) fined next|do you think|too soft|too harsh|too lenient|opinion)\b/.test(lower);
    if (/\b(?:gr[ea]y|black)[- ]?list(?:ed)? countries\b|\bhigh[- ]risk countries\b/.test(lower) && !p.countries.length) said = [...said, "I can’t filter records by a list of countries yet, so this covers every country. Name one, such as “How risky is Panama?”"];
    if (judging && (reading !== "country" || p.firm)) said = [...said, `I can’t judge a firm or predict what will happen. These are the past records${p.firm ? " for " + p.firm : ""}.`];
    if (!p.firm && !subject && !merge && !saidMoney && (!reading || reading === "rules" || reading === "country") && !/\bregulators?\b/.test(lower)) return { error: reading === "rules" ? "Which subject or country? Try “What are the KYC requirements in the UK?”" : reading === "country" ? "Which country? Try “How risky is Panama?” The Countries page ranks every country we rate." : "I didn’t catch a firm, regulator or topic. Try “Has Barclays been fined?” or “FCA fines last year”." };
    if (!p.firm && !subject && !merge && /[<>;{}\\]|--/.test(raw)) return { error: "I didn’t catch a firm, regulator or topic. Try “Has Barclays been fined?” or “FCA fines last year”." };
    const check = parseAsk(describe(p), now);
    // Written in the order it will be read back, so the page never needs to read it twice.
    const written = describe({ ...check, firm: p.firm });
    if (check.error || check.firm.toLowerCase() !== p.firm.toLowerCase()) return { error: "Please shorten that question or use a more specific company name." };
    const address = new URLSearchParams({ ask: "1", q: written });
    if (next !== "company") address.set("scope", next);
    const earlier = params.get("kind");
    const kind = isOutcome(asksKind) ? asksKind : merge && !saidMoney && isOutcome(earlier) ? earlier : undefined;
    if (kind) address.set("kind", kind);
    // "Who has been fined the most?", then "last year", is still asking who.
    const kept = merge && !/\b(?:who|anyone|anybody) else\b/.test(lower) && !/\b(?:how|much|many|total|count|number|value|amount|all)\b/.test(lower) ? (params.get("want") as Want) : "";
    // A country on its own, or one whose regulators we do not cover, is a question about the country.
    const onlyPlace = p.countries.length > 0 && !p.firm && !p.countries.some((value) => regions.includes(value));
    const about = onlyPlace && !merge && !saidMoney && !(aboutCases(lower) && reading !== "country") && (![p.codes, p.topics, p.controlCodes, p.industries, p.years].some((list) => list.length) || p.countries.every((value) => !ASK_REGULATORS.some((regulator) => regulator.countryCode === value)));
    const read = reading === "country" && !onlyPlace ? "" : about && (!reading || reading === "whether") ? "country" : reading;
    const want = (judging && read !== "country" && read !== "rules") || (notHeld && read === "whether") ? "" : sideBySide && p.years.length > 1 ? "years" : read || kept;
    if (want && !(want === "firms" && p.firm)) address.set("want", want);
    return { next: address.toString(), notes: said };
  };

  if (quoted.length > 1) return { error: "I can look at one company at a time. Which one?", choices: quoted.flatMap((name) => { readFilters(); const match = names.resolve(name); return match.kind === "match" ? offer([match], "").choices! : []; }) };

  // A misspelt name can still begin like a different one, so compare longer phrases first.
  const slip = (span: Span): { span: Span; options: NameOption[] } | undefined => {
    const tokens = runs[span.run];
    const parts: Span[] = [];
    for (let from = span.from; from < span.to; from++)
      for (let to = from + 1; to <= span.to; to++) {
        const part = tokens.slice(from, to);
        const { unknown, strong } = strength(part);
        const text = part.map((token) => token.text);
        if (!(strong || (unknown && text.includes("of"))) || ["of", "and"].includes(text[0]) || ["of", "and"].includes(text[text.length - 1])) continue;
        parts.push({ run: span.run, from, to, unknown, strong, phrase: text.join(" ") });
      }
    parts.sort((a, b) => b.to - b.from - (a.to - a.from));
    for (const part of parts.slice(0, 15)) {
      if (chosen && !(part.from <= chosen.from && part.to >= chosen.to && (part.unknown > chosen.unknown || / of /.test(part.phrase)) && part.to - part.from > chosen.to - chosen.from)) continue;
      const typed = nameTokens(part.phrase).join("");
      const extra = chosen ? typed.length - nameTokens(chosen.phrase).join("").length : typed.length;
      const options = names.suggest(part.phrase).filter((option) => !chosen || part.from < chosen.from || startsWithin(typed, nameTokens(option.label).join(""), Math.max(1, Math.floor(extra / 3))));
      if (options.length) return { span: part, options };
    }
  };
  // "James Staley" is on record as James Edward Staley, not as the nearest spelling of another name.
  // "JP Morgan London" is a well-known firm and a place, not somebody called London.
  const wellKnown = !!chosen && chosen.to - chosen.from > 1 && names.records(chosen.phrase) > 5;
  const person = quoted.length ? undefined : [...(chosen ? [chosen] : []), ...loose].filter((span) => span.unknown > 1 && !names.has(span.phrase)).map((span) => ({ span, options: names.people(span.phrase).filter(({ label }) => !wellKnown || nameTokens(span.phrase).every((word) => nameTokens(label).includes(word))) })).find(({ options }) => options.length);
  if (person) {
    chosen = person.span;
    readFilters();
    return offer(person.options, `I can’t find a record for exactly “${typedAs(person.span.phrase)}”. These are similar:`);
  }
  if (chosen) {
    const around = loose.find((span) => span.run === chosen!.run && span.from <= chosen!.from && span.to >= chosen!.to && (span.unknown > chosen!.unknown || / of /.test(span.phrase)) && !names.has(span.phrase));
    const close = around && slip(around);
    if (close) {
      chosen = close.span;
      readFilters();
      return offer(close.options, `I can’t find “${typedAs(close.span.phrase)}”. Did you mean:`);
    }
  }
  const outside = readFilters();
  const abroad = [...plan.countries.map((place) => ASK_REGULATORS.find((item) => item.countryCode === place)?.country ?? place), ...outside.flatMap((item) => (item.kind === "outside" && item.what === "country" ? [item.value] : []))];
  const specialist = question.toLowerCase().match(SPECIALIST)?.[0];
  if (specialist && !chosen && abroad.length && plan.codes.length && !/\b(?:uk|british|britain)\b/i.test(question) && !plan.countries.some((place) => ["GB", "UK", "Europe"].includes(place))) return { error: `The ${specialist} on our records is the UK’s. We don’t hold records from one in ${abroad.join(" or ")}.` };
  // A place with no regulator on our records still has a risk rating, and may have rules.
  const elsewhere = [...new Set(outside.flatMap((item) => (item.kind === "outside" && item.iso2 ? [item.iso2] : [])))];
  if (elsewhere.length && !chosen && !loose.length && !(prior.firm && !alone && !plan.topics.length)) {
    const names = [...new Set(outside.flatMap((item) => (item.kind === "outside" && item.iso2 ? [item.value] : [])))];
    notes.push(`We don’t hold enforcement records from a regulator in ${names.join(" or ")}.`);
    plan.countries.push(...elsewhere);
  } else if (outside.length && !plan.codes.length) {
    const { value, what } = outside[0] as Extract<Meaning, { kind: "outside" }>;
    if (what === "regulator") return { error: `Ask doesn’t cover the ${value} yet. It covers ${ASK_REGULATOR_CODES.length} regulators, including the FCA, PRA, SEC and MAS.` };
    if (!chosen && !loose.length && !(prior.firm && !alone)) return { error: `We don’t hold records from a regulator in ${value}. Try a firm’s name, or another country.` };
    const held = chosen ? names.resolve(chosen.phrase) : undefined;
    if (held?.kind === "match" && names.oneBusiness(chosen!.phrase)) return offer([held], `We don’t hold records from a regulator in ${value}. Here is what we hold elsewhere:`);
    notes.push(`We don’t hold records from a regulator in ${value}, so I left that out.`);
  }

  // "eToro (UK) Ltd" is a full legal name: keep the place and the ending with it.
  if (chosen) {
    const tokens = runs[chosen.run];
    let to = chosen.to;
    while (tokens[to] && (isGeneric(tokens[to]) || (tokens[to].meaning?.kind === "country" && tokens[to].text !== "in"))) to++;
    while (to > chosen.to && !LEGAL_ENDINGS.has(tokens[to - 1].text)) to--;
    if (to > chosen.to) {
      chosen = { ...chosen, to, phrase: tokens.slice(chosen.from, to).map((token) => token.text).join(" ") };
      readFilters();
    }
  }
  const phrase = quoted[0] ?? chosen?.phrase;
  if (phrase) {
    const second = !quoted.length && spans.find((span) => (span.unknown || / of /.test(span.phrase)) && (span.run !== chosen!.run || span.from >= chosen!.to || span.to <= chosen!.from) && joinedTo(runs, chosen!, span));
    if (second) {
      const options = [chosen!, second].sort((a, b) => a.run - b.run || a.from - b.from).flatMap((span) => { const match = names.resolve(span.phrase); return match.kind === "match" ? [match] : []; });
      if (options.length > 1 && options[0].label !== options[1].label) {
        alsoNamed = second;
        readFilters();
        return offer(options, "I can look at one company at a time. Which one first?");
      }
    }
    const match = names.resolve(phrase);
    if (match.kind === "match") {
      // "barkleys" begins one person's name, but is far likelier to be Barclays.
      const likelier = !quoted.length && chosen!.to - chosen!.from === 1 && names.rareName(phrase, match) ? names.suggest(typedForm.get(phrase) ?? phrase).filter((option) => option.n >= 10 * match.n && option.label !== match.label) : [];
      if (likelier.length) return offer([...likelier.slice(0, 3), match], `Which “${typedAs(phrase)}” do you mean?`);
      // "Smith & Wesson" must not become every "Smith": if part of the name is not on record, ask.
      if (!quoted.length) {
        const tokens = runs[chosen!.run], { from, to } = chosen!;
        const odd = (token?: Token) => !!token && isUnknown(token) && !token.everyday;
        const and = tokens[to]?.text === "and" && tokens[to + 1] && isUnknown(tokens[to + 1]);
        if (odd(tokens[from - 1]) || odd(tokens[to]) || and) {
          const typed = tokens.slice(odd(tokens[from - 1]) ? from - 1 : from, and ? to + 2 : odd(tokens[to]) ? to + 1 : to).map((token) => token.text).join(" ");
          return offer(names.oneBusiness(phrase) ? [match] : names.businesses(phrase), `I can’t find “${typedAs(typed)}” on our records. Did you mean one of these?`);
        }
      }
      // "Morgan" begins the names of several businesses.
      if (!names.isWholeName(phrase) && !names.oneBusiness(phrase)) {
        const several = names.businesses(phrase);
        if (several.length) return offer(several, several.length > 1 ? `Several names start with “${typedAs(phrase)}”. Which one?` : `Did you mean this company?`);
      }
      ({ scope } = match);
      const missed = loose.filter((span) => !(chosen && span.run === chosen.run && span.from < chosen.to && span.to > chosen.from) && span.unknown);
      if (missed.length) notes.push(`I didn’t use ${missed.map((span) => `“${typedAs(span.phrase)}”`).join(" or ")}.`);
      // "Virgin Money" when the only one on record is its Australian company: say which it is.
      if (match.scope === "company" && !names.isWholeName(phrase)) {
        const typed = nameTokens(phrase);
        const extra = nameTokens(match.label).slice(typed.length).filter((word) => !LEGAL_ENDINGS.has(word) && !["generic", "filler"].includes(VOCABULARY.get(word)?.kind ?? "") && !nameTokens(text).includes(word));
        if (extra.length && (typed.every(isEveryday) || extra.some((word) => VOCABULARY.get(word)?.kind === "country"))) notes.push(`The only match on our records is ${match.label}. It may not be the company you mean.`);
      }
      return answerFor({ ...match, scope: scope as NameOption["scope"] });
    }
    return unmatched(phrase, match);
  }

  // Words we do not know: a possible company, or something to mention.
  if (loose.length) {
    const target = [...loose].sort((a, b) => b.strong - a.strong || b.to - b.from - (a.to - a.from))[0];
    const tokens = runs[target.run];
    const nothingElse = !plan.codes.length && !plan.countries.length && !plan.topics.length && !plan.industries.length && !plan.controlCodes.length && !plan.years.length;
    const namelike = nothingElse || SUBJECT_BEFORE.has(tokens[target.from - 1]?.text ?? "") || SUBJECT_AFTER.has(tokens[target.to]?.text ?? "") || target.from === 0;
    chosen = target;
    readFilters();
    const match = names.resolve(target.phrase);
    if (match.kind === "match") return answerFor(match);
    // "By nance" is one name that was heard as two words.
    const heard = target.from > 0 ? names.suggest(tokens[target.from - 1].text + target.phrase).filter((option) => nameTokens(option.label).join("").startsWith(tokens[target.from - 1].text[0])) : [];
    if (heard.length) {
      chosen = { ...target, from: target.from - 1 };
      readFilters();
      return offer([...heard, ...(match.kind === "choices" && match.why === "spelling" ? match.options : [])].slice(0, 4), `I can’t find “${typedAs(target.phrase)}”. Did you mean:`);
    }
    if (match.kind === "none" || (match.why === "contains" && target.to - target.from > 1)) {
      chosen = undefined;
      const close = slip(target);
      if (close) {
        chosen = close.span;
        readFilters();
        return offer(close.options, `I can’t find “${typedAs(close.span.phrase)}”. Did you mean:`);
      }
    }
    if (namelike || match.kind === "choices") return unmatched(target.phrase, match);
    chosen = undefined;
    readFilters();
    notes.push(`I didn’t use ${loose.map((span) => `“${typedAs(span.phrase)}”`).join(" or ")}.`);
  }
  // "City group", "standard charter": everyday words that together sound like a firm.
  if (!quoted.length) {
    for (const [run, tokens] of runs.entries()) for (let from = 0; from + 1 < tokens.length; from++) {
      const part = tokens.slice(from, from + 2);
      const placed = isGeneric(part[0]) && part[1].meaning?.kind === "country";
      if ((part.some((token) => !isGeneric(token) && !isUnknown(token)) && !placed) || part.every((token) => ["firm", "company", "bank", "the"].includes(token.text))) continue;
      const span: Span = { run, from, to: from + 2, ...strength(part), phrase: part.map((token) => token.text).join(" ") };
      const cued = SUBJECT_BEFORE.has(tokens[from - 1]?.text ?? "") || SUBJECT_AFTER.has(tokens[from + 2]?.text ?? "") || tokens.length === 2 || tokens[from - 1]?.text === "bank" || (placed && from === 0 && tokens.length > 2);
      const filtered = plan.codes.length || plan.topics.length || plan.controlCodes.length;
      const options = cued ? names.suggest(span.phrase).filter((option) => option.n >= (filtered || placed ? 10 : 5)) : [];
      if (options.length) {
        chosen = span;
        readFilters();
        return offer(options, `I can’t find “${typedAs(span.phrase)}”. Did you mean:`);
      }
    }
  }
  return finish(plan, scope, notes);

  function unmatched(name: string, match: ReturnType<NameIndex["resolve"]>): Understanding {
    const shown = typedAs(name);
    if (match.kind === "choices") {
      const lead = { spelling: `I can’t find “${shown}”. Did you mean:`, contains: `No name starts with “${shown}”, but these include it:`, related: `I can’t find a record for exactly “${shown}”. These are similar:`, broad: `Lots of names start with “${shown}”. Which one?` }[match.why];
      const offered = offer(match.options, lead);
      if (offered.choices?.length) return offered;
    }
    return { error: `I can’t find “${shown}” on our records. That doesn’t mean it has never been fined: it may be recorded under its legal name, or by a regulator we don’t cover.` };
  }
}

/** Names written with capitals, such as "Capital One" or "Next", away from the start of a sentence. */
function capitalised(runs: Token[][], question: string, names: NameIndex): Span[] {
  const words = question.match(/[\p{L}][\p{L}'’]*/gu) ?? [];
  const capital = (word: string) => /^\p{Lu}/u.test(word);
  // A headline or a question in capitals says nothing about names.
  if (words.length > 3 && words.filter(capital).length > words.length * 0.6) return [];
  const found: Span[] = [];
  for (const [run, tokens] of runs.entries())
    for (let from = 0; from < tokens.length; from++) {
      let to = from;
      const matches = (end: number) => {
        const pattern = tokens.slice(from, end).map((token) => (token.text === "and" ? "(?:and|&)" : token.text[0].toUpperCase() + token.text.slice(1).replace(/s$/, "['’]?s"))).join("[^\\p{L}\\p{N}.?!]+");
        return new RegExp(`(?<![\\p{L}\\p{N}])${pattern}(?![\\p{L}])`, "u").exec(question);
      };
      const usable = (token: Token) => isUnknown(token) || isGeneric(token) || (isFiller(token) && !NOT_A_NAME.has(token.text) && token.text.length > 2) || token.text === "and";
      while (to < tokens.length && to - from < 5 && usable(tokens[to]) && matches(to + 1)) to++;
      while (to > from && tokens[to - 1].text === "and") to--;
      if (to === from || tokens[from].text === "and") continue;
      const at = matches(to)!.index;
      const opens = at === 0 || /[.?!:]\s*$/.test(question.slice(0, at));
      const part = tokens.slice(from, to);
      const phrase = part.map((token) => token.text).join(" ");
      // The first word of a sentence is always a capital, so one word there proves nothing.
      if (!(opens && part.length < 2) && !part.every((token) => ["bank", "company", "group", "firm"].includes(token.text)) && !(opens && isFiller(part[0]) && !names.has(phrase))) found.push({ run, from, to, unknown: part.length, strong: part.length, phrase });
      from = to;
    }
  return found;
}

/** The words standing where a question names its company: "has … been fined", "why was … fined", "and …?" */
function subjectOf(runs: Token[][], following: boolean): Span | undefined {
  for (const [run, tokens] of runs.entries()) {
    let from = -1;
    for (let at = 0; at < Math.min(tokens.length, 6) && from < 0; at++) if (AUXILIARY.has(tokens[at].text) && (at === 0 || tokens.slice(0, at).every((token) => isFiller(token)))) from = at + 1;
    // "Who was jailed in 2024" asks for names; it does not hold one.
    if (from > 0 && tokens.slice(0, from).some((token) => ["who", "whos", "which", "anyone", "someone"].includes(token.text)) && tokens[from] && isFiller(tokens[from]) && (kindAsked(tokens[from].text) || outcomeNotHeld(tokens[from].text))) continue;
    const lead = from < 0 && following && run === 0;
    if (lead) {
      from = 0;
      while (["and", "what", "how", "about", "same", "for", "now", "ok", "then", "but"].includes(tokens[from]?.text)) from++;
      if (!from && tokens.some((token) => !isUnknown(token) && !isGeneric(token))) continue;
    }
    if (from < 0 || ["code", "outside"].includes(tokens[from]?.meaning?.kind ?? "") || (tokens[from]?.text === "the" && ["code", "outside"].includes(tokens[from + 1]?.meaning?.kind ?? ""))) {
      // "Fines against …", "did the FCA fine …"
      const object = tokens.findIndex((token, at) => token.text === "against" || (token.text === "fine" && tokens.slice(0, at).some((before) => before.meaning?.kind === "code")));
      if (object < 0 || !tokens[object + 1]) continue;
      from = object + 1;
      let end = from;
      while (tokens[end] && !SUBJECT_END.has(tokens[end].text) && !(tokens[end].meaning && FILTERS.includes(tokens[end].meaning!.kind))) end++;
      const part = tokens.slice(from, end);
      if (part.length < 2 || part.some((token) => NOT_A_NAME.has(token.text)) || !part.some((token) => isUnknown(token) || isGeneric(token)) || part.length > 5) continue;
      return { run, from, to: end, unknown: part.length, strong: part.length, phrase: part.map((token) => token.text).join(" ") };
    }
    if (tokens[from]?.text === "the") from++;
    // "How many fines has the OCC issued": the regulator is doing the fining.
    if (["code", "outside"].includes(tokens[from]?.meaning?.kind ?? "")) continue;
    let to = from;
    while (tokens[to] && !SUBJECT_END.has(tokens[to].text)) to++;
    const part = tokens.slice(from, to);
    // A question needs its verb ("has … been fined"); a follow-up is only the name.
    if (!part.length || part.length > 6 || (!lead && !tokens[to])) continue;
    if (part.some((token) => NOT_A_NAME.has(token.text) && !(part.length > 1 && ["bank", "company", "and", "business"].includes(token.text)))) continue;
    // Regulators, places and types of firm are filters: "were German banks fined", "did the FCA fine".
    if (part.filter((token) => !["and", "or"].includes(token.text)).every((token) => token.meaning && ["code", "outside", "country", "sector"].includes(token.meaning.kind))) continue;
    if (lead && part.some((token) => token.meaning && !["generic", "filler"].includes(token.meaning.kind))) continue;
    if (lead && !part.some((token) => isUnknown(token) || isGeneric(token))) continue;
    return { run, from, to, unknown: part.length, strong: part.length, phrase: part.map((token) => token.text).join(" ") };
  }
}

/** Whether the start of a recorded name is within a few letters of what was typed. */
function startsWithin(typed: string, name: string, reach: number) {
  for (let length = typed.length - reach; length <= typed.length + reach; length++) if (distance(typed, name.slice(0, length), reach) <= reach) return true;
  return false;
}

/** Whether two names are joined by "and", "or", "vs" or a comma, as in "HSBC and Barclays". */
function joinedTo(runs: Token[][], a: Span, b: Span) {
  const [first, second] = a.run < b.run || (a.run === b.run && a.from < b.from) ? [a, b] : [b, a];
  if (first.run !== second.run) return second.run === first.run + 1 && second.from === 0 && first.to === runs[first.run].length;
  const between = runs[first.run].slice(first.to, second.from).map((token) => token.text);
  return between.length > 0 && between.length <= 3 && between.some((word) => ["and", "or", "vs", "versus", "v", "with", "to", "against", "than"].includes(word));
}

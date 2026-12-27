import { COMMON_WORDS } from "./askCommonWords.js";
import { describe, focusFor } from "./askDialogue.js";
import { FIRST_YEAR, parseAsk, type Plan } from "./ask.js";
import { distance, LEGAL_ENDINGS, nameTokens, type NameIndex, type NameOption } from "./askNames.js";
import { relationship } from "./askRelationships.js";
import { intendedWord, LONGEST_PHRASE, VOCABULARY, type Meaning } from "./askVocabulary.js";

/**
 * Reads an ordinary question. It looks for the parts of a question wherever
 * they appear (a company, regulators, places, dates, amounts, topics) instead
 * of expecting particular sentences, and checks possible companies against
 * every name on our records. Anything it leaves out is reported in `notes`.
 */
export type Want = "largest" | "latest" | "when" | "whether" | "why" | "firms" | "";
export interface Choice { label: string; n: number; next: string }
export interface Understanding {
  /** Address parameters for the answer. */
  next?: string;
  notes?: string[];
  focus?: string;
  error?: string;
  choices?: Choice[];
}
interface Token { text: string; meaning?: Meaning; phrase: number; part: number; everyday: boolean }

const NUMBER_WORDS: Record<string, number> = { a: 1, one: 1, two: 2, couple: 2, three: 3, few: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const MONTHS = "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
const YEAR = "((?:19|20)\\d\\d)";
const CUT = " ¦ ";

function readDates(input: string, now: number, notes: string[]) {
  const years = new Set<number>();
  const range = (from: number, to: number) => {
    for (let year = Math.max(from, FIRST_YEAR); year <= Math.min(to, now); year++) years.add(year);
    return CUT;
  };
  let error = "";
  const both = (from: string, to: string) => {
    if (+from > +to || +to > now) error = +to > now ? "Choose a year up to " + now + "." : "Check the year range.";
    return range(+from, +to);
  };
  const whole = (part: string) => notes.push(`I can filter by year but not by ${part}, so this covers the whole year.`);
  let text = input;
  const each = (pattern: string, read: (...groups: string[]) => string) => {
    text = text.replace(new RegExp("\\b" + pattern + "(?!\\w)", "g"), (_, ...rest) => read(...rest.slice(0, -2)));
  };
  each(`(?:in |during |for |from )?(?:(?:the )?(?:q[1-4]|h[12]|(?:first|second|third|fourth|last) (?:quarter|half))(?: of)?|(?:\\d{1,2}(?:st|nd|rd|th)? )?(?:${MONTHS}))(?: \\d{1,2},?)? (?=${YEAR})`, () => (whole("month or quarter"), " "));
  each(`(?:between|from) ${YEAR} (?:and|to|until|through|-) ${YEAR}`, both);
  each(`${YEAR}[-–/](\\d\\d)`, (from, to) => both(from, from.slice(0, 2) + to));
  each(`${YEAR} ?(?:-|–|—|to|through|until) ?${YEAR}`, both);
  each(`(?:since|starting in|from) (?:the start of )?${YEAR}(?: onwards?| on)?`, (from) => +from > now ? ((error = "Choose a year up to " + now + "."), CUT) : range(+from, now));
  each(`${YEAR} (?:onwards?|to date|to now|to today|to present|until now)`, (from) => range(+from, now));
  each(`after ${YEAR}`, (from) => +from >= now ? ((error = "Choose a year up to " + now + "."), CUT) : range(+from + 1, now));
  each(`(?:before|prior to|earlier than|pre)[ -]?${YEAR}`, (to) => range(FIRST_YEAR, +to - 1));
  each(`(?:until|till|up to|up until|by the end of) ${YEAR}`, (to) => range(FIRST_YEAR, +to));
  each(`(?:the )?${YEAR.replace("\\d\\d)", "\\d)")}0s`, (decade) => range(+(decade + "0"), +(decade + "9")));
  each(`(?:in |over |during |for )?(?:the )?(?:last|past|previous) (?:decade|10 years)`, () => range(now - 9, now));
  each(`(?:in |over |during |for )?(?:the )?(?:last|past|previous|recent) (?:(\\d{1,2}|${Object.keys(NUMBER_WORDS).join("|")}) (?:of )?)?(?:years|yrs)`, (count) => range(now - ((NUMBER_WORDS[count] ?? Number(count ?? 3)) || 3) + 1, now));
  each(`(?:in |during )?this decade`, () => range(now - (now % 10), now));
  each(`(?:last|past|previous|prior) (?:year|yr)`, () => range(now - 1, now - 1));
  each(`(?:the )?year before last`, () => range(now - 2, now - 2));
  each(`(?:so far )?(?:this year|the current year|year to date|ytd)(?: so far)?`, () => range(now, now));
  each(`(?:this|last|past|in the last|in the past) (?:month|week|quarter|few months|few weeks|\\d+ (?:months|weeks|days))`, () => (whole("month or week"), range(now, now)));
  each(YEAR, (year) => {
    if (+year > now) error = "Choose a year up to " + now + ".";
    return range(+year, +year);
  });
  return { text, years: [...years].sort((a, b) => a - b), error };
}

const SPOKEN: Record<string, string> = { "half a": "0.5", ten: "10", twenty: "20", thirty: "30", forty: "40", fifty: "50", "a hundred": "100", "one hundred": "100", hundred: "100", one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9" };

const TENS: Record<string, number> = { ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20 };
const UNITS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 };
/** Years as a phone writes them down: "twenty twenty three", "two thousand and eight". */
const spokenYears = (text: string) => text
  .replace(new RegExp(`\\btwenty (${Object.keys(TENS).join("|")})(?:[ -](${Object.keys(UNITS).join("|")}))?\\b(?! (?:thousand|million|billion))`, "g"), (_, ten, unit) => String(2000 + TENS[ten] + (unit ? UNITS[unit] : 0)))
  .replace(new RegExp(`\\btwo thousand(?: and)?(?: (${[...Object.keys(TENS), ...Object.keys(UNITS)].join("|")}))?\\b(?! (?:pounds|quid))`, "g"), (_, rest) => String(2000 + (rest ? (TENS[rest] ?? UNITS[rest]) : 0)));

function readAmounts(typed: string) {
  const input = typed.replace(new RegExp(`\\b(${Object.keys(SPOKEN).join("|")}) (?=(?:thousand|million|billion|mil|bn|grand|k)\\b|and [a-z0-9]+ (?:thousand|million|billion))`, "g"), (_, word) => SPOKEN[word] + " ");
  let minimum = 0, maximum = 0, atLeast = false, error = "";
  const scales: Record<string, number> = { k: 1e3, thousand: 1e3, m: 1e6, mn: 1e6, mil: 1e6, million: 1e6, bn: 1e9, b: 1e9, billion: 1e9 };
  const amount = "(£|gbp|\\$|usd|€|eur)? ?(\\d[\\d,]*(?:\\.\\d+)?|a) ?(k|thousand|mn|mil|million|m|bn|billion|b)?(?: (?:pounds?|gbp|quid|sterling|(dollars?|usd|euros?|eur)))?(?![\\w%])";
  const value = (sign: string, n: string, scale: string, unit: string, whole: string) => {
    const plain = !sign && !scale && !/pound|gbp|quid|sterling|dollar|euro/.test(whole);
    if (plain) return undefined;
    if (/[$€]|usd|eur/.test(sign ?? "") || unit) error = "I can only compare amounts in pounds. Try the amount in £.";
    return (n === "a" ? 1 : Number(n.replace(/,/g, ""))) * (scales[scale] ?? 1);
  };
  let text = input.replace(new RegExp(`\\bbetween ${amount} and ${amount}`, "g"), (whole, s1, n1, k1, u1, s2, n2, k2, u2) => {
    const high = value(s2 || s1, n2, k2, u2, whole), low = value(s1 || s2, n1, k1 ?? k2, u1, whole);
    if (high === undefined || low === undefined) return whole;
    [minimum, maximum, atLeast] = [low, high, true];
    return CUT;
  });
  text = text.replace(new RegExp(`(?:\\b(over|above|more than|greater than|larger than|bigger than|higher than|exceeding|in excess of|at least|minimum of|no less than|under|below|less than|smaller than|lower than|up to|at most|no more than|maximum of)|([<>]))\\s*${amount}`, "g"), (whole, word, mark, sign, n, scale, unit) => {
    if (Number(n) === 0) return CUT;
    const v = value(sign, n, scale, unit, whole);
    if (v === undefined) return whole;
    if (mark === "<" || /^(?:under|below|less|smaller|lower|up|at most|no more|maximum)/.test(word ?? "")) maximum = v;
    else [minimum, atLeast] = [v, /^(?:at least|minimum|no less)/.test(word ?? "")];
    return CUT;
  });
  text = text.replace(new RegExp(`${amount} (?:or more|or over|and above|and over|plus)\\b`, "g"), (whole, sign, n, scale, unit) => {
    const v = value(sign, n, scale, unit, whole);
    if (v === undefined) return whole;
    [minimum, atLeast] = [v, true];
    return CUT;
  });
  if (/\b(?:multi[- ]?million|million[- ]pound)\b/.test(text)) {
    [minimum, atLeast] = [minimum || 1e6, true];
    text = text.replace(/\b(?:multi[- ]?million(?:[- ]pound)?|million[- ]pound)\b/g, CUT);
  }
  // "Over $1 million... I mean pounds."
  if (error && /\b(?:i mean|meant|in|make that) (?:pounds|sterling|gbp)\b/.test(input)) error = "";
  return { text, minimum, maximum, atLeast, error };
}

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
      if (heard && !names.has(pair[0].text + " " + pair[1].text.slice(0, 1))) spans.push({ run, from, to: from + 2, unknown: 2, strong: 2, phrase: heard });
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
          const cued = said === part.length || (["has", "have", "did", "was", "is", "were", "against"].includes(before ?? "") && (!after || SUBJECT_AFTER.has(after))) || (!before && SUBJECT_AFTER.has(after ?? ""));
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
const SUBJECT_BEFORE = new Set("has have had did was were is are does against on for about fine fined of at by with and vs versus compare to".split(" "));
const SUBJECT_AFTER = new Set("been be fined fine fines penalties penalty get got pay paid receive received sanctioned penalised actions record have has".split(" "));

function wantFrom(text: string): Want {
  if (/\b(?:which|what|who|top|biggest|worst|list(?: of)?|name)\b.*\b(?:firms?|compan(?:y|ies)|banks?|insurers?|lenders?|brokers?|businesses|offenders?|people|individuals?)\b.*\b(?:most|biggest|largest|highest|worst|fined|penalised|sanctioned|hit|paid)\b/.test(text) || /\bwho (?:(?:has|have|had) (?:been )?|(?:was|were|got|gets) |paid |pays )(?:the )?(?:fined|most|biggest|largest|highest|hit|penalised)/.test(text) || /\b(?:most|heaviest|worst)[- ](?:fined|penalised)\b|\bworst offenders?\b|\btop \d* ?(?:firms|companies|banks)\b/.test(text)) return "firms";
  if (/\bwhy\b|\bwhat (?:was|were|is|has|have) .+ (?:fined|penalised|sanctioned|punished) for\b|\breasons?\b|\bwhat did .+ do\b|\bwhat went wrong\b|\bdo wrong\b/.test(text)) return "why";
  if (/\b(?:biggest|largest|highest|record|heaviest|greatest)\b.*\b(?:fines?|penalt(?:y|ies)|settlements?|amounts?|one)\b|\bbiggest\b|\blargest\b/.test(text)) return "largest";
  if (/\b(?:latest|last|most recent|newest|recent|recently|lately)\b/.test(text)) return "latest";
  if (/^(?:so |and )?when\b|\bwhat (?:date|year|day)\b|\bwhich year\b/.test(text)) return "when";
  if (/^(?:so |and |but )?(?:has|have|had|was|were|did|is|are|does|do)\b|\bany (?:fines?|penalt|enforcement|actions?)|\bever been\b/.test(text)) return "whether";
  return "";
}

const CONTINUES = /^compare (?:it |that |them |this )?(?:with|to|against)\b|^(?:and|but|also|i mean|i meant|sorry|no|actually|what about|how about|what if|same|do the same|now (?:just|only)|then|ok|only|just|add|include|instead|plus)\b|\b(?:they|them|their|theirs|it|its|those|these|that|this one|instead|too|as well|same|similar|ones|any other|any more|others)\b|\b(?:only|specifically|i meant?)$/;

export function understand(input: string, params: URLSearchParams, names: NameIndex, now = new Date().getUTCFullYear()): Understanding {
  const raw = input.trim().replace(/\s+/g, " ").replace(/[?!.\s]+$/, "");
  if (!raw || raw.length > 240) return { error: raw ? "Please shorten that question." : "Enter a question about a firm, regulator or topic." };
  const old = params.get("q") || "";
  const prior = parseAsk(old, now);
  const restart = /^(?:new(?: question)?\s*:|new question|start over)\s*/i;
  const scrapped = /^(?:ok |no |actually )*(?:forget|scrap|ignore|never ?mind|drop) (?:that|it|this|all that|all of that)\b[ ,.]*/i;
  const turnsTo = /^(?:(?:ok|okay|now|right|so|and)[ ,]+)*(?:tell me about|let'?s talk about|moving on to|switch(?:ing)? to|different question)\b(?! (?:it|that|this|them|those|these|the)\b)/i;
  const alone = !old || !!prior.error || [restart, scrapped, turnsTo].some((pattern) => pattern.test(raw));
  const question = raw.replace(restart, "").replace(scrapped, "") || raw;
  if (!alone) {
    const focus = focusFor(question);
    if (focus) return { focus };
  }
  const lower = question.toLowerCase().replace(/[’`]/g, "'");
  if (/\b(?:not (?:about|for|from|in|by|related to|involving)|excluding|excl|exclude|except|apart from|other than|not including|not counting|aside from|ignoring|outside(?: of)?)\b|\bex\. |\b(?:everyone|everybody|anyone|everything|all) but\b/.test(lower)) return { error: "I can’t leave things out of an answer yet. Ask for the regulators, places or years you do want." };

  if (/\b(?:in|to|as) (?:us )?(?:dollars|euros?|usd|eur)\b/.test(lower)) return { error: "I can only show amounts in pounds." };
  if (/^(?:please |can you |could you )*(?:write|draft|compose) |^how (?:do|can|should|would) (?:i|we) (?!find|see|search|look|check|know|tell)/.test(lower)) return { error: "I can only look up enforcement records. Try “Has Barclays been fined?” or “FCA fines last year”." };
  if (!alone && /\b(?:out of|between) (?:those|the|these) two\b|\bwhich (?:one |of (?:them|those|the two) )?(?:was|is|has|had) (?:the )?(?:bigger|worse|more|higher)\b/.test(lower)) return { error: "I can look at one company at a time, so I can’t rank them against each other." };

  const notes: string[] = [];
  const quoted: string[] = [];
  // "Any sanctions against Barclays" asks about penalties, not breaches of sanctions law.
  const plain = spokenYears(lower).replace(/\bfor sanction\b/g, "for sanctions").replace(/≥\s*/g, "at least ").replace(/≤\s*/g, "up to ").replace(/\bsanctions (?=(?:against|on|for|imposed|issued|from|by|given)\b)/g, "penalties ");
  let text = plain.replace(/["“”]([^"“”]+)["“”]/g, (_, name) => (quoted.push(name.trim()), CUT));
  const sums = readAmounts(text);
  const dates = readDates(sums.text, now, notes);
  if (sums.error || dates.error) return { error: sums.error || dates.error };
  text = dates.text.replace(/([\p{L}\p{N}]+)'s(?![\p{L}\p{N}])/gu, (whole, word) => (names.keepsPossessive(word + "s") ? word + "s" : /^(?:what|who|when|where|why|how|it|that|there|let)$/.test(word) ? whole : word));
  if (/\b(?:average|mean|median|typical|percent(?:age)?|proportion)\b/.test(text)) notes.push("I can’t work out averages or percentages yet. This shows the number of records and the total.");

  // Whether to look at one company, its documented group, or similar names.
  const wide = /\b(?:wider group|whole group|verified group|full group|group|subsidiar(?:y|ies)|parent and subsidiaries)\b/.test(text);
  const similar = /\b(?:related names|similar names|name matches)\b/.test(text);
  const narrow = /\b(?:company only|only the company|just the company|parent only|company alone|bank alone|company itself|the parent)\b/.test(text);
  text = text.replace(/\b(?:related names|similar names|name matches|company only|only the company|just the company|parent only|company alone|bank alone|company itself|(?:wider|whole|verified|full) group|(?:including|include|with) (?:its |their |the )?subsidiaries)\b/g, CUT);

  // "Forget the topic", "any country", "everything": drop part of the earlier question.
  text = text.replace(/\bnot (?:just|only) [^,¦]*/g, CUT);
  const drop = { industries: false, topics: false, codes: false, countries: false, years: false };
  text = text.replace(/\b(?:forget|drop|ignore|never ?mind|scrap|remove|clear|take off|get rid of|lose the) (?:about )?([^,¦]*)/g, (_, what: string) => {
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
  // Without the dates, so "last year" is not read as "the last one".
  text = text.replace(/(?<![\p{L}\p{N}])\p{L}{4,}(?![\p{L}\p{N}])/gu, (word) => {
    if (VOCABULARY.has(word) || inPhrase(word) || isEveryday(word) || names.has(word)) return word;
    if (word.endsWith("s") && (names.has(word.slice(0, -1)) || VOCABULARY.has(word.slice(0, -1)))) {
      typedForm.set(word.slice(0, -1), word);
      return word.slice(0, -1);
    }
    const meant = [...nameTokens(word)].length === 1 ? intendedWord(word) : undefined;
    if (!meant) return word;
    // "loyds" is likelier to be Lloyds than "loads".
    const kind = VOCABULARY.get(meant)?.kind;
    if ((kind === "filler" || kind === "generic") && names.nearly(word)) return word;
    notes.push(`I read “${word}” as “${meant}”.`);
    return meant;
  });
  // "H20" typed with a zero.
  text = text.replace(/(?<![\p{L}\p{N}£$€])(?=[a-z\d]*[a-z])(?=[a-z\d]*0)[a-z\d]{3,}(?![\p{L}\p{N}])/gu, (word) => (VOCABULARY.has(word) || names.has(word) || !names.has(word.replace(/0/g, "o")) ? word : word.replace(/0/g, "o")));
  const asked = text.replace(/ ?¦ ?/g, " ").trim();
  const runs = tokenise(text);
  // "Commerzbank? No, UniCredit": what follows replaces the same part of what came before.
  const turn = /(?:[?,;.…¦-]+\s*)(?:(?:oh |um |uh )*(?:no|nope|actually|sorry|wait|i mean|i meant|or rather|just)[\s,.…]+)(?=\S)/.exec(text);
  const fresh = turn && turn.index > 0 ? tokenise(text.slice(0, turn.index)).length : 0;
  const kindsAfter = new Set<Meaning["kind"]>(runs.slice(fresh).flat().flatMap((token) => (token.meaning && "value" in token.meaning ? [token.meaning.kind] : [])));
  const replaced = (run: number, kind: Meaning["kind"]) => run < fresh && (kindsAfter.has(kind) || (["code", "country"].includes(kind) && ["code", "country", "outside"].some((place) => kindsAfter.has(place as Meaning["kind"]))));
  const plan: Plan = { ...parseAsk("fines", now), years: dates.years, minimum: sums.minimum, maximum: sums.maximum, atLeast: sums.atLeast, codes: [], countries: [], topics: [], industries: [], controlCodes: [], firm: "", group: false };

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
    const next = answerFor(option).next;
    return next ? [{ label: option.scope === "group" && !relationship(option.label) ? option.label + " (all names)" : option.scope === "group" ? relationship(option.label)!.family.brand + " (all names)" : option.label, n: option.n, next }] : [];
  }) });

  // 2. Everything else that is not part of the company.
  const inside = (run: number, at: number) => chosen && chosen.run === run && at >= chosen.from && at < chosen.to;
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
    const subject = p.codes.length || p.topics.length || p.years.length || p.countries.length || p.minimum || p.maximum || p.controlCodes.length || p.industries.length;
    const noun = /\b(?:actions?|notices?|bans?|banned|censures?|orders?|enforcement|warnings?)\b/.test(lower) && !/\b(?:fines?|fined|penalt(?:y|ies))\b/.test(lower);
    const saidMoney = /\b(?:fines?|fined|penalt(?:y|ies)|actions?|notices?|enforcement|bans?|banned)\b/.test(lower);
    p = { ...p, allActions: noun };
    p.byValue = /\b(?:how much|value|amount|largest|biggest|highest|heaviest|total|most expensive|cost|paid|pay|sum|worth)\b/.test(lower);
    const continues = CONTINUES.test(lower);
    // A bare name after "FINRA fines for record keeping" narrows that answer.
    const narrows = !!p.firm && !saidMoney && lower.split(" ").length <= 5;
    const merge = !alone && (continues || narrows || (!p.firm && !/\b(?:fines|penalties|enforcement actions?)\b.*\b(?:by|from|in|for|against)\b/.test(lower) && (!saidMoney || !subject || lower.split(" ").length <= 3)));
    let next = wanted;
    if (merge) {
      const adding = /\b(?:add|too|also|plus|include|as well|compare (?:that |it |them |this )?(?:with|to|against))\b/.test(lower);
      for (const key of ["codes", "countries", "topics", "industries", "controlCodes"] as const)
        if (!p[key].length || adding) p[key] = [...new Set([...prior[key], ...p[key]])];
      // A regulator replaces a place, and a place replaces a regulator, unless both were asked for.
      if (!adding && plan.countries.length && !plan.codes.length) p.codes = [];
      if (!adding && plan.codes.length && !plan.countries.length) p.countries = [];
      const before = params.get("period") ? [Number(params.get("period"))] : prior.years;
      if (!p.years.length || adding) p.years = [...new Set([...before, ...p.years])].sort((a, b) => a - b);
      if (before.length && !dates.years.length) {
        const span = (from: number, to: number) => Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i);
        if (/\b(?:before (?:that|then)|earlier than that)\b/.test(lower)) p.years = span(FIRST_YEAR, before[0] - 1);
        else if (/\b(?:since then|after (?:that|then)|from then)\b/.test(lower)) p.years = span(/\bafter\b/.test(lower) ? before[before.length - 1] + 1 : before[before.length - 1], now);
      }
      // "Over £1m", then "under £5m", means between the two.
      if (!p.minimum && (!p.maximum || prior.minimum < p.maximum)) [p.minimum, p.atLeast] = [prior.minimum, prior.atLeast];
      if (!p.maximum && !(sums.minimum && prior.maximum <= sums.minimum)) p.maximum = prior.maximum;
      if (p.firm && prior.firm && p.firm !== prior.firm && /\b(?:compare|compared|versus|vs|against|more than|worse than)\b/.test(lower)) said = [...said, `I look at one company at a time, so this is ${p.firm} only.`];
      if (!p.firm && prior.firm && /\bwho\b.*\b(?:more|most|worse)\b/.test(lower)) return { error: "I can look at one company at a time, so I can’t rank them against each other." };
      if (!p.firm) {
        p.firm = prior.firm;
        next = params.get("scope") || (prior.group ? "verified" : "company");
      }
      if (!saidMoney) p.allActions = params.has("kind") ? params.get("kind") === "actions" : prior.allActions;
      if (!/\b(?:count|number|most|how many)\b/.test(lower)) p.byValue ||= prior.byValue;
    }
    if (/\ball years|any year|all time|ever\b/.test(lower) && !dates.years.length) p.years = [];
    for (const key of ["codes", "countries"] as const) if (drop[key] && !plan[key].length) p[key] = [];
    if (drop.topics && !plan.topics.length && !plan.controlCodes.length) p.topics = p.controlCodes = [];
    if (drop.years && !dates.years.length) p.years = [];
    if ((drop.industries && !plan.industries.length) || /\ball sectors\b/.test(lower)) p.industries = [];
    if (/\b(?:any amount|remove the minimum|any size)\b/.test(lower)) p.minimum = p.maximum = 0;
    if (/\b(?:all|any|every|other) (?:other )?(?:[a-z]+ )?(?:firms?|compan(?:y|ies)|banks?|insurers?|brokers?|lenders?)\b/.test(lower) && !chosen) p.firm = "";
    if (merge && prior.firm && !chosen && /\b(?:who|anyone|anybody|any firms?) else\b/.test(lower)) {
      if (/\b(?:by|from) (?:who|anyone|anybody) else\b/.test(lower)) p.codes = plan.codes;
      else p.firm = "";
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
    if (/\b(?:will|going to|gonna|likely to|should i|would you|recommend|safe|trust|trustworthy|legit|reputable|good|better|worst|predict|next year|do you think|too soft|too harsh|too lenient|opinion)\b/.test(lower)) said = [...said, `I can’t judge a firm or predict what will happen. These are the past records${p.firm ? " for " + p.firm : ""}.`];
    if (!p.firm && !subject && !merge && !saidMoney && !wantFrom(asked) && !/\bregulators?\b/.test(lower)) return { error: "I didn’t catch a firm, regulator or topic. Try “Has Barclays been fined?” or “FCA fines last year”." };
    const check = parseAsk(describe(p), now);
    // Written in the order it will be read back, so the page never needs to read it twice.
    const written = describe({ ...check, firm: p.firm });
    if (check.error || check.firm.toLowerCase() !== p.firm.toLowerCase()) return { error: "Please shorten that question or use a more specific company name." };
    const address = new URLSearchParams({ ask: "1", q: written });
    if (next !== "company") address.set("scope", next);
    const want = wantFrom(asked);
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
  if (outside.length && !plan.codes.length) {
    const { value, what } = outside[0] as Extract<Meaning, { kind: "outside" }>;
    if (what === "regulator") return { error: `Ask doesn’t cover the ${value} yet. It covers 65 regulators, including the FCA, SEC, BaFin and MAS.` };
    if (!chosen && !loose.length && !(prior.firm && !alone)) return { error: `We don’t hold records from a regulator in ${value}. Try a firm’s name, or another country.` };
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
    const second = !quoted.length && spans.find((span) => span.unknown && (span.run !== chosen!.run || span.from >= chosen!.to || span.to <= chosen!.from) && joinedTo(runs, chosen!, span));
    if (second) {
      const options = [chosen!, second].sort((a, b) => a.run - b.run || a.from - b.from).flatMap((span) => { const match = names.resolve(span.phrase); return match.kind === "match" ? [match] : []; });
      if (options.length > 1 && options[0].label !== options[1].label) return offer(options, "I can look at one company at a time. Which one first?");
    }
    const match = names.resolve(phrase);
    if (match.kind === "match") {
      // "barkleys" begins one person's name, but is far likelier to be Barclays.
      const likelier = !quoted.length && chosen!.to - chosen!.from === 1 && names.rareName(phrase, match) ? names.suggest(typedForm.get(phrase) ?? phrase).filter((option) => option.n >= 10 * match.n && option.label !== match.label) : [];
      if (likelier.length) return offer([...likelier.slice(0, 3), match], `Which “${typedAs(phrase)}” do you mean?`);
      // Unknown words beside a rarely recorded name: check before assuming it was meant.
      const beside = !quoted.length && match.n <= 3 && [runs[chosen!.run][chosen!.from - 1], runs[chosen!.run][chosen!.to]].some((token) => token && isUnknown(token) && !token.everyday);
      if (beside) return offer([match], `I can’t find “${typedAs(loose.find((span) => span.run === chosen!.run && span.from <= chosen!.from && span.to >= chosen!.to)?.phrase ?? phrase)}”. Did you mean:`);
      ({ scope } = match);
      const missed = loose.filter((span) => !(chosen && span.run === chosen.run && span.from < chosen.to && span.to > chosen.from) && span.unknown);
      if (missed.length) notes.push(`I didn’t use ${missed.map((span) => `“${typedAs(span.phrase)}”`).join(" or ")}.`);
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

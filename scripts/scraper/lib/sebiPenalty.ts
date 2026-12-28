/**
 * The penalty an Indian (SEBI) order imposes.
 *
 * An order runs to dozens of pages and mentions many sums: profits, trades, penalties in other
 * cases, money to give back. Only the directions at the end impose anything, and they write each
 * penalty twice, "Rs. 5,00,000/- (Rupees Five Lakh Only)". A sum counts only when the figures
 * and the words agree. If any part of the penalty cannot be read that way, no amount is given.
 */
const SMALL: Record<string, number> = Object.fromEntries("zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ").map((word, n) => [word, n]));
const TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const SCALE: Record<string, number> = { thousand: 1e3, lakh: 1e5, lac: 1e5, crore: 1e7, cr: 1e7 };

/** "Seventy Seven Lakh Fifty Seven Thousand" as a number, or null if any word is not a number. */
export function rupeesInWords(words: string): number | null {
  const tokens = words.replace(/([a-z])(?=[A-Z])/g, "$1 ").toLowerCase().replace(/[-,.]/g, " ").split(/\s+/).filter((word) => word && !["and", "only", "rupees", "rupess", "rs", "indian"].includes(word));
  if (!tokens.length) return null;
  let total = 0, part = 0, named = false;
  for (const raw of tokens) {
    const word = raw.replace(/^(lakh|lac|crore|thousand|hundred)s$/, "$1");
    if (word in SMALL) part += SMALL[word];
    else if (word in TENS) part += TENS[word];
    else if (word === "hundred" && part) part *= 100;
    else if (word in SCALE && part) { total += part * SCALE[word]; part = 0; }
    else return null;
    named = true;
  }
  return named ? total + part : null;
}

const SUM = /(?:(Rs\.?|INR|₹|`)\s*)?(\d+(?:,\s?\d+)*(?:\.\d+)?)\s*(lakhs?|lacs?|crores?)?\s*(\/\s*[-–])?\s*(?:\(\s*((?:Indian\s+)?(?:Rupee?s*|Rs\.?|INR)?\s*[A-Za-z][A-Za-z ,.-]*?)\s*\))?/gi;
/** In a table the words wrap, and the next column falls between them: "(Twenty 26) Lakhs)". */
function wordsAfter(text: string): number | null {
  const next = text.search(/(?:Rs\.?|INR|₹|`)\s*\d|\d{1,2}(?:,\d{2})*,\d{3}/);
  const words = (next < 0 ? text : text.slice(0, next)).slice(0, 170).replace(/([a-z])(?=[A-Z])/g, "$1 ").toLowerCase().match(/[a-z]+/g) ?? [];
  const numbers = words.filter((word) => word in SMALL || word in TENS || /^(?:lakh|lac|crore|cr|thousand|hundred)s?$/.test(word));
  return numbers.length ? rupeesInWords(numbers.join(" ")) : null;
}
const IMPOSES = /\bimpos\w*[^;]{0,140}?\bpenalt|\bpenalt(?:y|ies)\b[^;]{0,140}?\bimposed\b/gi;
/** Where the penalty has been stated and the order turns to how it is paid, or to something else. */
const ENDS = /\b(?:shall|to)\s+(?:be\s+)?(?:remit|pay|deposit)|remit\s*\/\s*pay|payment (?:facility|link)|within (?:a period of )?(?:45|forty)|for any non-?\s?compliance|come into force|in case of (?:any )?(?:failure|difficult)|demand draft|are prohibited from|is prohibited from/i;
const TABLE = /\bName of\b|\bPenal(?:ty)? Provisions?\b|\bProvisions? under\b|\bNoticees? (?:Name|Penalt)/i;
const PLURAL = /\bNoticees\b|\bNoticee\s*(?:Nos?\.?|Numbers?)\s*\d+\s*(?:,|&|and|to|-)\s*\d|\bNoticee\(s\)|\bNoticee\s+Nos\b/i;

function directions(text: string) {
  const starts = [...text.matchAll(/in exercise of (?:the )?powers?/gi)].map((match) => match.index).filter((at) => at > text.length * 0.35 && /\bhereby\b|\bimpos/i.test(text.slice(at, at + 900)));
  let at = starts.slice(-1)[0];
  if (at === undefined) return null;
  // Long directions use the phrase more than once.
  for (const earlier of starts.slice(0, -1).reverse()) if (at - earlier < 6000) at = earlier;
  return text.slice(at);
}

export type SebiPenalty = { kind: "read"; amount: number; sums: number[]; several: boolean } | { kind: "none" } | { kind: "unclear"; why: string };

export function readSebiPenalty(raw: string): SebiPenalty {
  // The running title and page number at the foot of each page fall in the middle of clauses.
  const text = raw.replace(/\n[^\n]{0,220}\bPage\s*\|?\s*\d+(?:\s+of\s+\d+)?\s*(?=\n)/gi, "\n").replace(/\s+/g, " ")
    // "2 (Two) Lakh" and "One (1) lakh" are both "2 lakh" and "1 lakh".
    .replace(/\b(\d+)\s*\([A-Za-z]+\)\s*(?=lakh|lac|crore)/gi, "$1 ").replace(/\b[A-Za-z]+\s*\((\d+)\)\s*(?=lakh|lac|crore)/gi, "$1 ");
  const D = directions(text);
  if (!D) return { kind: "unclear", why: "no directions" };
  const sums: number[] = [];
  let several = false;
  let readTo = 0, clauses = 0;
  for (const match of D.matchAll(IMPOSES)) {
    if (match.index < readTo) continue;
    const before = D.slice(Math.max(0, match.index - 260), match.index);
    const lead = before.slice(Math.max(before.lastIndexOf(";"), before.search(/\b[a-z]\s*[).]\s(?!.*\b[a-z]\s*[).]\s)/), 0));
    const rest = D.slice(match.index);
    if (/without (?:the )?impos|not (?:be )?impos|no (?:monetary )?penalt|Procedure for Holding Inquiry/i.test(lead.slice(-60) + rest.slice(0, match[0].length + 60)) && !/hereby impos/i.test(lead.slice(-60) + match[0])) { readTo = match.index + match[0].length; continue; }
    // The judge weighing penalties in other cases imposes nothing.
    if (!/\bhereby\b|\bI(?:,? therefore,?)? impose\b|\b(?:is|are) (?:hereby )?imposed with\b/i.test(lead + rest.slice(0, 160))) { readTo = match.index + match[0].length; continue; }
    if (/similar cases?|rang(?:e|es|ing) between/i.test(lead.slice(-400) + rest.slice(0, match[0].length + 60))) return { kind: "unclear", why: "discussion" };
    // Some orders give the deadline first and the table after it.
    const deadline = rest.slice(0, 480).match(/^.*?date of (?:the )?receipt of this order\s*:/i);
    const from = deadline && !/\d,\d{3}|lakh|crore/i.test(deadline[0]) ? deadline[0].length : Math.min(match[0].length, 30);
    const stop = rest.slice(from).search(ENDS);
    const clause = rest.slice(0, stop < 0 ? 2500 : from + stop);
    readTo = match.index + clause.length;
    clauses++;
    if (stop < 0 && rest.length > 2500) return { kind: "unclear", why: "no end" };
    if (/disgorg|refund|interest at|unlawful gain|already (?:paid|imposed)/i.test(clause)) return { kind: "unclear", why: "other sums" };
    const found: number[] = [];
    let unproved: string | undefined;
    for (const hit of clause.matchAll(SUM)) {
      const [whole, sign, figures, unit, dash, words] = hit, index = hit.index;
      // "SEBI Act, 1992 Lakh only" is a wrapped line, not 1,992 lakh.
      const money = sign || dash || (unit && /^\d{1,3}(?:\.\d+)?$/.test(figures)) || /^\d{1,2}(?:,\s?\d{2})*,\s?\d{3}$/.test(figures);
      if (!money) continue;
      const scale = /^cr/i.test(unit ?? "") ? 1e7 : unit ? 1e5 : 1;
      const value = Number(figures.replace(/[, ]/g, "")) * scale;
      // "Rs. 20 lakh" is already in words. Otherwise the words must agree with the figures.
      if (!unit && (words ? rupeesInWords(words) : null) !== value && wordsAfter(clause.slice(index + whole.length - (words ? words.length + 2 : 0))) !== value) unproved ??= clause.slice(index, index + 110);
      found.push(value);
    }
    if (!found.length) return { kind: "unclear", why: "no sum" };
    if (/\btotal\b/i.test(clause) && found.length > 1) {
      const last = found.slice(-1)[0], others = found.slice(0, -1).reduce((sum, value) => sum + value, 0);
      if (last !== others) return { kind: "unclear", why: "total differs" };
      // A total that adds up proves the rows as well as words do.
      found.pop();
      unproved = undefined;
    }
    if (unproved) return { kind: "unclear", why: "unmatched: " + unproved };
    const who = lead + clause;
    if (/\beach\b|respectively|individually/i.test(clause)) return { kind: "unclear", why: "each" };
    if (!TABLE.test(clause) && PLURAL.test(who) && !/joint/i.test(who + rest.slice(clause.length, clause.length + 160))) return { kind: "unclear", why: "one sum, several people" };
    const payer = lead.slice(-200) + rest.slice(0, 260);
    // Several sums are several people's unless the order says it is one person, or that they owe it together.
    const firstSum = clause.search(/\d,\d{3}|\d\s*(?:lakh|lac|crore)/i);
    // "Jointly" beside one row of a table says nothing about the other rows.
    const together = /joint/i.test(lead.slice(-200) + clause.slice(0, firstSum)) || (clause.match(/joint/gi) ?? []).length >= found.length || !TABLE.test(clause) && /joint/i.test(clause);
    const onePerson = !/\bNoticees\b|\bNoticee\s*Nos/.test(payer) && /\bNoticee\b(?!\s*(?:Nos?|\(s\)|and|&|\d))[^;]{0,90}?\bis\s+(?:hereby\s+)?impos|\bon (?:the )?(?:Noticee\b(?!\s*(?:Nos|\(s\)))|[A-Z]{2,}\s*:)|\bM\/s\b[^;]{0,90}?\bis hereby impos/.test(payer);
    // "Noticee No. 2" is one of several, and nothing here says which of them the case is named after.
    const oneOfSeveral = /\bNoticee\s*(?:Nos?\.?|Numbers?)?\s*\d/i.test(who);
    several ||= together || oneOfSeveral || PLURAL.test(who) || (found.length > 1 && !onePerson);
    sums.push(...found);
  }
  if (!clauses) return /penalt/i.test(D) ? { kind: "unclear", why: "penalty mentioned only" } : { kind: "none" };
  return { kind: "read", amount: sums.reduce((sum, value) => sum + value, 0), sums, several: several || clauses > 1 };
}

/**
 * Whether the order is against the party the case is named after. Titles often name the company
 * whose shares were traded, while the order defines somebody else: "against A. Person (the "Noticee")".
 */
export function orderIsAgainst(raw: string, party: string): boolean {
  const text = raw.replace(/\s+/g, " ");
  const at = text.search(/\(\s*[^()]{0,90}["“”‘’']\s*(?:the )?Noticee/i);
  if (at < 0) return true;
  const near = text.slice(Math.max(0, at - 220), at).toLowerCase();
  const before = near.slice(near.lastIndexOf(" against ") + 1);
  const words = (party.match(/[\p{L}\d]{4,}/gu) ?? []).filter((word) => !/^(?:Limited|Private|Proprietor|Services|Research|Industries|India|Owner|Director)$/i.test(word));
  return !words.length || words.some((word) => before.includes(word.toLowerCase()));
}

/**
 * Civil money penalties stated in the FULL body of an SEC press release.
 *
 * The stored summary is cut at 500 characters, so amounts that appear later in the release were
 * lost. This parser reads the whole body and keeps only what the repo counts as a fine (see the
 * "Penalty definition" in the data-integrity notes): an imposed civil money penalty. It never
 * counts disgorgement, prejudgment interest, restitution, investor returns / Fair Fund
 * distributions, costs, or penalties the SEC only "seeks", asks a court to impose, or states as a
 * statutory maximum. Penalties paid to another agency (DOJ, CFTC, FINRA, a bank regulator, a
 * foreign authority) are not SEC penalties and are not counted either.
 *
 * Every accepted amount is tied to the word "penalty/penalties" inside the same clause; an amount
 * that is merged with disgorgement or interest in one figure ("$5 million in disgorgement and
 * penalties") is ambiguous and makes the release unparseable rather than guessed.
 */

const AMT = String.raw`\$\s?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?(?:\s*(?:million|billion|thousand))?`;
const AMT_LIST = String.raw`${AMT}(?:\s*(?:,|;|,? and|; and)\s*${AMT})*`;
const APPROX = String.raw`(?:approximately |about |nearly |almost |more than |over |at least |roughly )?`;
const PENALTY_NOUN = String.raw`(?:(?:an? |the )?(?:additional |total |combined |respective |joint and several )*(?:civil|monetary) (?:money |monetary )?|an? |total |additional |respective )?penalt(?:y|ies)\b`;

/** "$40 million civil penalty", "$1.5 million and $500,000 in civil penalties, respectively" */
const AMOUNT_THEN_PENALTY = new RegExp(String.raw`(?<![A-Za-z])(${APPROX})(${AMT_LIST})(?:,? respectively,?)?(?: (?:in|as|for))?\s+${PENALTY_NOUN}`, 'gi');
/** "civil penalty of $125,000", "civil penalties of $60,000; $195,000; and $175,000", "penalty in the amount of $1 million" */
const PENALTY_THEN_AMOUNT = new RegExp(String.raw`penalt(?:y|ies)(?: (?:of|totaling|totalling|in the amount of|in the total amount of))\s+(${APPROX})(${AMT_LIST})`, 'gi');

/** Wording near the figure that shows it is not an imposed penalty. */
const NOT_IMPOSED =
  /\b(?:seek|seeks|seeking|sought|will seek|asks?|asked|requests?|requested|alleges?|could|may be|may face|can be|would|potential(?:ly)?|maximum|up to|per violation|each violation|per day|statutory|faces?|to be determined|will be determined|waived|waive|deemed (?:satisfied|paid)|offset|previously|prior|earlier)\b|\bIn (?:an? )?(?:[A-Z][a-z]+ )?(?:19|20)\d\d\b|\bhave resulted in\b|\bhas resulted in\b|\bExamples? of\b|\bCases? Enforcing\b|\bin parallel\b|\bLabor Department\b|\bDepartment of Labor\b/i;
/** Penalties paid to someone other than the SEC. */
const OTHER_AGENCY =
  /\b(?:DOJ|Department of Justice|Justice Department|U\.S\. Attorney|CFTC|Commodity Futures|FINRA|Federal Reserve|Office of the Comptroller|FDIC|CFPB|OFAC|FinCEN|Financial Conduct Authority|Bank of England|BaFin|criminal (?:fine|penalt|matter|case|action|proceeding)|state regulators?|attorneys? general|NYAG|NYDFS|Department of Financial Services|foreign (?:authorit|regulator|government)|(?:Brazilian|Dutch|Swiss|German|French|Canadian|British|Australian|Mexican|U\.K\.|UK) (?:authorit|regulator|government|ministry))/i;
const TOTAL_WORDING = /\b(?:combined|collectively|in total|total|aggregate|altogether|in all)\b/i;


export interface SecPenaltyMention {
  amount: number;
  sentence: string;
  total: boolean;
}

export interface SecPenaltyResult {
  /** Civil penalties stated as imposed, or null when none can be stated with certainty. */
  amount: number | null;
  mentions: SecPenaltyMention[];
  /** Why a dollar figure near "penalty" was not counted, or why the release is ambiguous. */
  rejected: string[];
}

function toNumber(raw: string, unit: string | undefined): number | null {
  const base = Number.parseFloat(raw.replace(/,/g, ''));
  if (!Number.isFinite(base)) return null;
  const u = (unit ?? '').toLowerCase();
  const multiplier = u === 'billion' ? 1e9 : u === 'million' ? 1e6 : u === 'thousand' ? 1e3 : 1;
  return Math.round(base * multiplier * 100) / 100;
}

function amountsIn(list: string): number[] {
  const out: number[] = [];
  for (const m of list.matchAll(/\$\s?((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)(?:\s*(million|billion|thousand))?/gi)) {
    const n = toNumber(m[1], m[2]);
    if (n !== null) out.push(n);
  }
  return out;
}

function splitSentences(text: string): string[] {
  return text
    .replace(/\s+/g, ' ')
    .replace(/\b(U\.S|U\.K|Inc|Corp|Ltd|Co|No|Mr|Ms|Mrs|Dr|Jr|Sr|St|v|a\.k\.a|[A-Z])\.(?=\s)/g, '$1\u0001')
    .split(/(?<=[.?!][”"’']?)\s+(?=[A-Z“"'‘(])/)
    .map((s) => s.replace(/\u0001/g, '.').trim())
    .filter(Boolean);
}

const HISTORICAL_START = /^(?:In (?:an? )?(?:[A-Z][a-z]+ )?(?:19|20)\d\d\b|Previously|Earlier|Last year|Prior)/;
/** Penalty wording whose figure cannot be pinned to one number. */
const UNPINNED = /penalt(?:y|ies),? (?:ranging|varying|between)\b|\bpenalt(?:y|ies) (?:to be|yet to be)\b/i;
const LOWER_BOUND = /\b(?:more than|over|at least)\s*$/i;
const MERGED_AFTER = /^\s*,?\s*(?:and |plus |as well as )?(?:disgorgement|prejudgment|pre-judgment|interest|restitution|forfeiture|reimbursement)/i;
const MERGED_BEFORE = /(?:disgorgement|prejudgment interest|interest|restitution|forfeiture|relief)(?:,| and|, and| plus| or)?\s+(?:(?:a|an|the)\s+)?(?:(?:civil|monetary)\s+)?$/i;
/** "$11.5 million in disgorgement, $1.1 million in prejudgment interest, and a penalty of $14 million": every relief item carries its own figure. */
const ITEMISED_BEFORE = /(?:\$\s?[\d,.]+(?:\s*(?:million|billion|thousand))?\s+in\s+(?:disgorgement|prejudgment|pre-judgment|interest|restitution|forfeiture)|(?:disgorgement|prejudgment interest|pre-judgment interest|restitution|forfeiture)(?: and (?:prejudgment|pre-judgment) interest)?,? (?:of|totaling|totalling|in the amount of) \$\s?[\d,.]+)/i;
const DEFINITE_REF = /\b(?:the|that|this|such|said|same)\s+(?:approximately |about |nearly |more than |over )?$/i;

function restatesLede(all: Array<{ amount: number; sentence: string; sentenceIndex: number; total: boolean }>): boolean {
  const dupes = [...new Set(all.filter((m) => all.filter((o) => o.amount === m.amount && o.sentenceIndex !== m.sentenceIndex).length > 0).map((m) => m.amount))];
  if (dupes.length === 0) return false;
  return dupes.every((amount) => {
    const same = all.filter((m) => m.amount === amount).sort((a, b) => a.sentenceIndex - b.sentenceIndex);
    const sentenceCount = new Set(same.map((m) => m.sentenceIndex)).size;
    return same[0].sentenceIndex <= 2 && sentenceCount === 2
      && !same.some((m) => /\b(?:each|respectively|both|separate|second|additional|another)\b/i.test(m.sentence));
  });
}

export function parseSecCivilPenalties(bodyText: string | null | undefined): SecPenaltyResult {
  const result: SecPenaltyResult = { amount: null, mentions: [], rejected: [] };
  const text = (bodyText ?? '').trim();
  if (!text) return result;
  const ambiguous = (reason: string): SecPenaltyResult => ({ amount: null, mentions: [], rejected: [...result.rejected, `ambiguous: ${reason}`] });

  const raw: Array<SecPenaltyMention & { sentenceIndex: number; each: boolean; definite: boolean; lower: boolean }> = [];
  const sentences = splitSentences(text);
  for (let sentenceIndex = 0; sentenceIndex < sentences.length; sentenceIndex += 1) {
    const sentence = sentences[sentenceIndex];
    if (!/penalt/i.test(sentence) || !/\$/.test(sentence)) continue;
    if (UNPINNED.test(sentence)) return ambiguous(`penalties not pinned to a figure: ${sentence.slice(0, 160)}`);
    const found: Array<{ amounts: number[]; start: number; end: number; approx: string; amtStart: number; kind: 'A' | 'B'; penaltyAt: number }> = [];
    for (const [kind, re] of [['A', AMOUNT_THEN_PENALTY], ['B', PENALTY_THEN_AMOUNT]] as const) {
      re.lastIndex = 0;
      for (const m of sentence.matchAll(re)) {
        const start = m.index ?? 0;
        const amtStart = start + m[0].indexOf(m[2], m[1].length);
        found.push({ amounts: amountsIn(m[2]), start, end: start + m[0].length, approx: m[1], amtStart, kind, penaltyAt: kind === 'A' ? start + m[0].search(/penalt/i) : start });
      }
    }
    const listed = sentence.match(/following (?:civil )?(?:money |monetary )?penalt(?:y|ies):\s*(.+)$/i);
    if (listed) {
      const amounts = [...listed[1].matchAll(/:\s*(\$\s?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?(?:\s*(?:million|billion|thousand))?)/gi)].flatMap((m) => amountsIn(m[1]));
      if (amounts.length > 0) found.push({ amounts, start: listed.index ?? 0, end: sentence.length, approx: '', amtStart: listed.index ?? 0, kind: 'B', penaltyAt: listed.index ?? 0 });
    }
    for (const f of found) {
      const window = sentence.slice(Math.max(0, f.start - 45), Math.min(sentence.length, f.end + 30));
      const reason = NOT_IMPOSED.test(window) ? 'not-imposed wording' : OTHER_AGENCY.test(sentence) ? 'other agency' : HISTORICAL_START.test(sentence) ? 'earlier action' : null;
      if (reason) { result.rejected.push(`${reason}: ${sentence.slice(0, 220)}`); continue; }
      const definite = DEFINITE_REF.test(sentence.slice(Math.max(0, f.amtStart - 25), f.amtStart));
      const around = sentence.slice(Math.max(0, f.start - 25), f.end + 25);
      const each = /\beach\b/i.test(around) && f.amounts.length === 1 && !TOTAL_WORDING.test(around);
      if (f.kind === 'A' && MERGED_AFTER.test(sentence.slice(f.end)) && !/^\s*,?\s*(?:and |plus |as well as )?[a-z -]{3,40}(?:of|totaling|totalling|in the amount of)\s+(?:approximately |about )?\$/i.test(sentence.slice(f.end))) return ambiguous(`penalty merged with other relief: ${sentence.slice(0, 160)}`);
      if (f.kind === 'B' && MERGED_BEFORE.test(sentence.slice(Math.max(0, f.penaltyAt - 40), f.penaltyAt)) && !(/^penalt(?:y|ies) (?:of|in the amount of)\b/i.test(sentence.slice(f.start)) && ITEMISED_BEFORE.test(sentence.slice(Math.max(0, f.penaltyAt - 160), f.penaltyAt)))) return ambiguous(`penalty merged with other relief: ${sentence.slice(0, 160)}`);
      const lower = LOWER_BOUND.test(f.approx);
      const total = f.amounts.length === 1 && TOTAL_WORDING.test(sentence.slice(Math.max(0, f.start - 40), f.end));
      for (const amount of f.amounts) raw.push({ amount, sentence, total, sentenceIndex, each, definite, lower });
    }
  }
  // "the $17 million penalty" restates an earlier figure; kept only when it is the sole statement of it.
  for (let i = raw.length - 1; i >= 0; i -= 1) {
    if (raw[i].definite && raw.some((o, k) => k !== i && !o.definite && o.amount === raw[i].amount)) raw.splice(i, 1);
  }
  if (raw.length === 0) return result;

  const dedupe = (restate: boolean) => {
    const out: typeof raw = [];
    for (const m of raw) {
      if (restate && out.some((o) => o.amount === m.amount && o.total === m.total && o.sentenceIndex !== m.sentenceIndex)) continue;
      out.push(m);
    }
    return out;
  };
  const sumOf = (list: typeof raw) => Math.round(list.filter((m) => !m.total).reduce((acc, m) => acc + m.amount, 0) * 100) / 100;
  const restated = dedupe(true);
  const all = dedupe(false);
  const totals = [...new Set(all.filter((m) => m.total).map((m) => m.amount))];
  result.mentions = restated;

  if (totals.length > 1) return ambiguous(`several different totals (${totals.join(', ')})`);
  if (totals.length === 1) {
    if (all.some((m) => m.total && m.lower)) {
      // "combined penalties of more than $X": only an itemised list that adds up to at least X gives the exact figure.
      const exact = sumOf(restated);
      if (exact >= totals[0] && exact <= totals[0] * 1.05) { result.amount = exact; return result; }
      return ambiguous('only a lower-bound total ("more than/over/at least") is stated');
    }
    if (sumOf(restated) > totals[0] * 1.02) return ambiguous(`itemised penalties (${sumOf(restated)}) exceed the stated total (${totals[0]})`);
    result.amount = totals[0];
    return result;
  }
  // "more than $X" is a floor, not a figure: usable only when itemised penalties supply the exact number.
  const lowerOnly = all.some((m) => m.lower) && !all.some((m) => !m.lower && !m.total);
  if (lowerOnly) return ambiguous('only a lower-bound figure ("more than/over/at least") is stated');
  const each = all.find((m) => m.each);
  if (each) return ambiguous(`"each" penalty, number of payers unknown: ${each.sentence.slice(0, 160)}`);
  // The same figure in two sentences is either one restated penalty or two equal ones; only trust it when both readings agree.
  // Exception: the headline sentence states the penalty and a later sentence restates it for the same payer
  // ("will pay a $15 million civil penalty" ... "agreed to ... pay a $15 million civil penalty"). Only when the
  // first statement is in the lede (first three sentences), nothing says "each"/"respectively", and one payer is implied.
  if (sumOf(restated) !== sumOf(all) && restatesLede(all)) { result.amount = sumOf(restated); return result; }
  if (sumOf(restated) !== sumOf(all)) return ambiguous(`equal penalties in separate sentences (restated or separate): ${sumOf(restated)} vs ${sumOf(all)}`);
  result.amount = sumOf(restated);
  return result;
}

export function parseSecCivilPenaltyAmount(bodyText: string | null | undefined): number | null {
  return parseSecCivilPenalties(bodyText).amount;
}

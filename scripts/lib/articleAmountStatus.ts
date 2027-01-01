/**
 * An article must not say a penalty's amount is "not verified" when the record confirms it.
 * On 28 December 2026 a draft gave Equifax's £781,000 fine in one section and called it unverified in two others.
 */
import type { EnforcementRecord } from "./articleData.js";
import { extractAmounts } from "./articleAmounts.js";
import { removeSentences, splitSentences } from "./articleSentences.js";

const SAYS_UNVERIFIED = /\b(?:not (?:been |yet been |yet )?verified|unverified|without (?:a |any )?verified|no verified)\b/i;
const plainAmount = (amount: number) => amount.toLocaleString("en-GB", { minimumFractionDigits: Number.isInteger(amount) ? 0 : 2 });

/** Allegations can be unverified and decisions unconfirmed, so either counts only beside a word for money. */
const SAYS_UNCONFIRMED = /\b(?:not (?:been |yet been |yet )?confirmed|unconfirmed|without (?:a |any )?confirmed|no confirmed)\b/i;
const MONEY_WORD = /\b(?:amounts?|figures?|sums?|penalt(?:y|ies)|fines?|value)\b/i;
const SPEAKS_OF_ALL = /\b(?:their|both|neither|these|all)\b/i;

export function contentMentionsFirm(firm: string, content: string): boolean {
  const lower = content.toLowerCase();
  const firmLower = firm.toLowerCase();
  if (lower.includes(firmLower)) return true;
  // Also try without common corporate suffixes
  const stripped = firmLower.replace(/\s*(ltd|plc|inc|llc|limited|corp|pty|ag|gmbh|bv|sa|mgmt|management)\s*\.?$/i, "").trim();
  return stripped.length > 3 && lower.includes(stripped);
}

type Dated = Pick<EnforcementRecord, "firm_individual" | "amount" | "currency" | "amount_verified">;

export interface AmountContradiction {
  firm: string;
  /** As it should be written, such as "GBP 781,000". */
  amount: string;
  sentence: string;
  line: number;
  position: number;
}

export function findAmountContradictions(content: string, records: Dated[]): AmountContradiction[] {
  const firms = [...new Set(records.map((record) => record.firm_individual).filter(Boolean))].map((name) => {
    const own = records.filter((record) => record.firm_individual === name);
    return { name, own, verified: own.every((record) => record.amount_verified && record.amount > 0) };
  });
  const namedIn = (text: string) => firms.filter((firm) => contentMentionsFirm(firm.name, text));
  const states = (text: string, firm: (typeof firms)[number]) => extractAmounts(text).some((claim) =>
    firm.own.some((record) => record.currency === claim.currency && Math.abs(record.amount - claim.amount) / record.amount < 0.05));

  return content.split("\n").flatMap((line, lineNumber) => {
    if (!line.trim() || /^\s*(#|\|)/.test(line)) return [];
    const sentences = splitSentences(line);
    return sentences.flatMap((sentence, index) => {
      if (!MONEY_WORD.test(sentence) || !(SAYS_UNVERIFIED.test(sentence) || SAYS_UNCONFIRMED.test(sentence))) return [];
      let named = namedIn(sentence);
      let inherited = false;
      for (let before = index - 1; named.length === 0 && before >= 0; before--) {
        named = namedIn(sentences[before]!);
        inherited = true;
      }
      // Reaching back is only safe when the earlier sentence is about one firm.
      if (named.length === 0 || (inherited && named.length > 1)) return [];
      if (!named.every((firm) => firm.verified) && !SPEAKS_OF_ALL.test(sentence)) return [];
      return named.filter((firm) => firm.verified && !states(sentence, firm)).map((firm) => ({
        firm: firm.name,
        amount: firm.own.map((record) => `${record.currency} ${plainAmount(record.amount)}`).join(" and "),
        sentence,
        line: lineNumber,
        position: index,
      }));
    });
  });
}

export const describeContradiction = ({ firm, amount, sentence }: AmountContradiction) =>
  `The record confirms the penalty on ${firm} as ${amount}, but the text calls it unverified: "${sentence.slice(0, 200)}". State ${amount} or remove the remark.`;

/** The last resort: a remark that is wrong is taken out. Nothing is lost, because it only claimed something was missing. */
export const removeFalseUnverifiedRemarks = (content: string, records: Dated[]) =>
  removeSentences(content, findAmountContradictions(content, records));

/** What every writer and editor is told about money, whichever cases its own section covers. */
export const confirmedAmounts = (records: Array<Dated & Pick<EnforcementRecord, "regulator" | "date_issued">>) =>
  records.map((record) => ({
    party: record.firm_individual,
    regulator: record.regulator,
    date: record.date_issued,
    amount: record.amount_verified && record.amount > 0
      ? `${record.currency} ${plainAmount(record.amount)}`
      : "not confirmed",
  }));

export type ConfirmedFact = ReturnType<typeof confirmedAmounts>[number] & { action: string };

/** Long enough for all but a few records. Cut at 500, one lost the finding an article rightly reported, and the head editor refused it. */
const MAX_ACTION = 3_000;
const recordText = (text: string) => text.length <= MAX_ACTION ? text : `${text.slice(0, MAX_ACTION)} [the record continues]`;

/** The same list with what each official record says happened, for whoever has to judge or correct a sentence. */
export const confirmedFactsFor = (records: EnforcementRecord[]): ConfirmedFact[] => {
  const amounts = confirmedAmounts(records);
  return records.map((record, index) => ({ ...amounts[index]!, action: recordText(`${record.breach_type}. ${record.summary ?? ""}`.trim()) }));
};

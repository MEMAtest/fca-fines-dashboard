/**
 * The sum an FRC release or settlement leaves a firm to pay. Releases lead with the figure before discounts
 * ("a financial sanction of £6,500,000 ... discounted for admissions and early disposal to £4,875,000"), list the
 * firm first and its partners after it, and also mention costs and other regulators' penalties.
 */
import { normalizeWhitespace } from "./euFineHelpers.js";
import { parseFirstGbpAmount } from "./ukEnforcementCommon.js";

const SUM = "£\\s?\\d[\\d,]*(?:\\.\\d+)?(?:\\s?(?:million|m)\\b)?";
const SET = new RegExp(`\\b(?:financial (?:sanctions?|penalty)(?! payable)|fines?|fined)\\b[^£.;]{0,60}?${SUM}`, "gi");
/** "to £4.8m", "payable is £4.8m": what is left. "from £11 million" is what it was. */
const LEFT = new RegExp(`\\b(?:to|is|will be)\\s+(${SUM})`, "gi");

/** Null for a respondent the list does not name: the sums on the page may be anyone's. */
export function frcSanction(text: string, named: boolean): number | null {
  const plain = normalizeWhitespace(text);
  // One release on several firms gives each its own sums.
  if (/\bagainst (?:two|three|four|five) (?:audit )?firms\b/i.test(plain)) return null;
  const set = [...plain.matchAll(SET)];
  if (!set.length || (!named && set.length > 1)) return null;
  // Announcements give the headline figure first and the sanctions in full further down.
  const sums = set.map((match, index) => {
    const from = match.index;
    const clause = plain.slice(from, Math.min(set[index + 1]?.index ?? plain.length, from + 620));
    const first = parseFirstGbpAmount(match[0].slice(match[0].indexOf("£")))!;
    const left = [...clause.slice(match[0].length).matchAll(LEFT)].map(([, sum]) => parseFirstGbpAmount(sum)!).filter((sum) => sum < first && sum > first / 8);
    return { first, left: left.length ? left[left.length - 1] : null };
  });
  const headline = sums[0].first;
  return sums.find(({ first, left }) => first === headline && left !== null)?.left ?? headline;
}

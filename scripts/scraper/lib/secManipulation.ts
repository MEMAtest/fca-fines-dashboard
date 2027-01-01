/**
 * Is this SEC case about market manipulation?
 *
 * The word alone is not enough. A release can mention somebody's earlier case, what a rule is meant to prevent, or
 * trades a broker failed to report. Until January 2027 any mention counted, and Coinbase, Nasdaq and Interactive
 * Brokers were labelled with it. So the headline or opening has to say it, or a later sentence has to allege it.
 */
const OPENING = 900;
const MENTIONED = /manipulat|spoof|pump[- ]and[- ]dump|wash trad/i;
const ALLEGED = /\b(?:charg(?:es|ed|ing)|alleg(?:es|ed|edly)|violat(?:ed|es|ing)|engaged in)\b.*\b(?:market manipulation|manipulative trading)\b/i;
const NOT_THIS_CASE = /\bpreviously\b|\bpotential|\bpossible\b|\bfail(?:ed|ure|ures|ing)\b|\bprevent/i;

export function isMarketManipulation(title: string, subtitle: string | null | undefined, bodyText: string): boolean {
  if (!/manipulation|spoof/i.test(`${title} ${bodyText}`)) return false;
  if (MENTIONED.test(`${title} ${subtitle ?? ""} ${bodyText.slice(0, OPENING)}`)) return true;
  return bodyText.split(/(?<=[.”"])\s+(?=[A-Z“"])/).some((sentence) => ALLEGED.test(sentence) && !NOT_THIS_CASE.test(sentence));
}

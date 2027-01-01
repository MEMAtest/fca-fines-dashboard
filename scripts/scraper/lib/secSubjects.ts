/**
 * What an SEC case is about: fraud, bribery, insider trading or market manipulation.
 *
 * A word in the release is not enough. Until January 2027 any mention counted, so Pfizer, Goodyear and Avon were
 * labelled fraud because the SEC thanked the Justice Department's "Fraud Section", and Coinbase and Nasdaq were
 * labelled market manipulation because of what a rule is meant to prevent. These labels accuse a named party, so
 * bodies, thanks, warnings and other people's cases are set aside first. When in doubt the label stays.
 */
const OPENING = 900;

/** Offices and teams whose names hold the word. */
const BODIES = [
  /(?:microcap|criminal|serious|financial)?\s*fraud(?:,)?\s+(?:section|office|(?:enforcement )?task force|and (?:asset|money laundering)[^.]*?sections?|detection and market intelligence|group)/gi,
  /office of fraud detection[^.]*/gi,
  /prosecution service for serious fraud[^.]*/gi,
  /www\.stopfraud\.gov/gi,
  /\bfcpa unit/gi,
];
const THANKS = /\b(?:appreciates?|appreciated|acknowledges?|thanks|assistance (?:of|from|was)|investigation (?:was|has been) (?:conducted|led|being)|is being (?:conducted|coordinated))\b/i;
const WARNING = /\binvestor alerts?\b|\bpotential for fraud\b|\bsuspect(?:ed)?\b.*\binvolve|\bprevent(?:s|ing)?\b[^.]*\bfraud|\brisk of (?:undetected )?fraud|\bprotects? [^.]*\bfrom fraud|\bchecks against fraud|\buncovering fraud|\bnot exempt from\b|\bnon-fraud\b|\bvulnerable to\b/i;
/** Breaking the anti-fraud rules is fraud, however the sentence is built. */
const ANTIFRAUD = /\bviolat\w*\b.*\banti-?\s?fraud\b/i;
const OTHER_CASE = /\bpreviously\b/i;

const sentences = (text: string) => text.split(/(?<=[.”"])\s+(?=[A-Z“"])/);
const withoutBodies = (text: string) => BODIES.reduce((rest, body) => rest.replace(body, " "), text);

/** The headline or opening names it, or a later sentence does that is not thanks, a warning or an earlier case. */
function isAbout(word: RegExp, title: string, subtitle: string | null | undefined, bodyText: string): boolean {
  const body = withoutBodies(bodyText.replace(/U\.S\./g, "US"));
  if (word.test(`${withoutBodies(title)} ${subtitle ?? ""} ${body.slice(0, OPENING)}`)) return true;
  return sentences(body).some((s) => word.test(s) && ((word.test("fraud") && ANTIFRAUD.test(s)) || (!THANKS.test(s) && !WARNING.test(s) && !OTHER_CASE.test(s))));
}

export const isFraud = (title: string, subtitle: string | null | undefined, body: string) =>
  isAbout(/fraud|ponzi/i, title, subtitle, body);

export const isBribery = (title: string, subtitle: string | null | undefined, body: string) =>
  isAbout(/brib|fcpa|foreign corrupt/i, title, subtitle, body);

/** "Company insiders" are people, not insider trading. */
export const isInsiderTrading = (title: string, subtitle: string | null | undefined, body: string) =>
  isAbout(/insider[- ](?:trad|deal)|insider/i, title, subtitle, body.slice(0, OPENING)) ||
  isAbout(/insider[- ](?:trad|deal)/i, title, subtitle, body);

const MENTIONED = /manipulat|spoof|pump[- ]and[- ]dump|wash trad/i;
const ALLEGED = /\b(?:charg(?:es|ed|ing)|alleg(?:es|ed|edly)|violat(?:ed|es|ing)|engaged in)\b.*\b(?:market manipulation|manipulative trading)\b/i;
const NOT_THIS_CASE = /\bpreviously\b|\bpotential|\bpossible\b|\bfail(?:ed|ure|ures|ing)\b|\bprevent/i;

export function isMarketManipulation(title: string, subtitle: string | null | undefined, bodyText: string): boolean {
  if (!/manipulation|spoof/i.test(`${title} ${bodyText}`)) return false;
  if (MENTIONED.test(`${title} ${subtitle ?? ""} ${bodyText.slice(0, OPENING)}`)) return true;
  return sentences(bodyText).some((sentence) => ALLEGED.test(sentence) && !NOT_THIS_CASE.test(sentence));
}

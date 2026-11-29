/**
 * Respondent names read from the FULL text of an SEC press release (second-chance extractor).
 *
 * The 500 character stored summary cut names off; the full text fixes that, but later paragraphs also
 * name other people ("separately charged", "criminal charges against", relief defendants, earlier
 * cases). So names are taken only from the opening sentences, never from a sentence that marks a
 * secondary party, and never when the headline is about several parties. Verbatim, respondent
 * position only: the extraction itself is secSummaryNames.
 */
import { extractSecNamesFromSummary, joinSecNames } from './secSummaryNames.js';

const LEDE_SENTENCES = 6;
const SECONDARY_PARTY = /\b(?:separate(?:ly)?|also (?:charged|announced|filed)|previously|related action|parallel|criminal|Attorney[’']s Office|relief defendants?|Along with|in a (?:separate|related)|last year|earlier|investigation|assistance|in the Matter of)\b/i;
/** A headline about several parties ("Two Firms", "Six Individuals", "Company and Executives") cannot be pinned on one name from the text. */
export const MULTI_PARTY_TITLE = /\b(?:firms|companies|entities|advisers|advisors|individuals|brokers|issuers|banks|institutions|executives|officers|defendants|respondents|others|persons|people|men|women|brothers|traders|partners|principals|founders|owners|affiliates|employees|\d+|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|dozen|multiple|several)\b/i;

/** A usable name has no descriptive lower-case words in it ("registered investment adviser Van Eck ...", "Seattle-based ... company"). */
export function isCleanRespondentName(name: string): boolean {
  if (/-based\b/i.test(name)) return false;
  return name.split(/[\s,]+/).filter(Boolean).every((token) => /^[\p{Lu}\d&(“"']/u.test(token) || /^(?:and|of|the|de|la|van|von|del|for|y|&)$/i.test(token));
}

export function releaseLede(text: string): string {
  return text.replace(/\s+/g, ' ').split(/(?<=[.?!][”"’']?)\s+(?=[A-Z“"'‘(])/).slice(0, LEDE_SENTENCES).join(' ');
}

export function secLedeParty(title: string | null | undefined, fullText: string): { name: string; sentence: string } | null {
  if (MULTI_PARTY_TITLE.test(title ?? '')) return null;
  const found = extractSecNamesFromSummary(releaseLede(fullText));
  if (!found || SECONDARY_PARTY.test(found.sentence) || !found.names.every(isCleanRespondentName)) return null;
  return { name: joinSecNames(found.names), sentence: found.sentence };
}

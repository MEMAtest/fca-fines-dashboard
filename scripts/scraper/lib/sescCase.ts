/**
 * What an SESC notice says: who it is against, how much, and on what day.
 *
 * Most insider trading and manipulation notices name only the company whose shares were traded.
 * That company did nothing wrong, so such a case is kept without a party and shown under the
 * notice's own title.
 */
import { normalizeWhitespace } from './euFineHelpers.js';

const COMPANY_END = /(?:\bInc|\bINC|\bLtd|\bLTD|\bLLC|\bK\.K|\bCorporation|\bLimited|\bL\.P)\.?$/;
const NOT_A_PARTY = /\b(?:shares?|securities by|holders?|employees?|officers?|persons?|individuals?|president|manager|members|insider trading|market manipulation)\b/i;

const tidy = (name: string) => normalizeWhitespace(name.replace(/^the\s+/i, '')).replace(/[,;:]+$/, '');
const firmName = (name: string) => { const clean = tidy(name); return /\b(?:Inc|INC|Ltd|LTD|Co|K\.K|L\.P)\.$/.test(clean) ? clean : clean.replace(/\.$/, ''); };

/** The firm a notice is against, or null when the notice names nobody. */
export function sescParty(title: string, summary = ''): string | null {
  const heading = normalizeWhitespace(title);
  const accused = normalizeWhitespace(summary).match(/\bsuspected corporation, (.{2,80}?) \(hereinafter/i)?.[1];
  if (accused) return firmName(accused);
  if (/^\p{Lu}/u.test(heading) && heading.length < 60 && COMPANY_END.test(heading) && !/\b(?:charge|recommendation|petition|complaint|shares?|against)\b/i.test(heading)) return firmName(heading);
  const inspected = heading.match(/inspection results (?:for|concerning) (.+)$/i)?.[1];
  if (inspected) return firmName(inspected);
  const doer = heading.match(/^.*\bby (.+)$/)?.[1];
  if (doer && COMPANY_END.test(doer) && !NOT_A_PARTY.test(doer)) return firmName(doer);
  const target = heading.match(/\b[Aa]gainst (?!(?:an?|the|its|one|two|three|four|five|six|seven|eight|nine|ten)\s)(\p{Lu}.*?)(?: for (?:making|using|violat|insider)\b.*| and (?:its|their) .*|, and one of .*)?$/iu)?.[1];
  return target && /^\p{Lu}/u.test(target) && !NOT_A_PARTY.test(target) ? firmName(target) : null;
}

/** The penalty in a notice about one party. A notice that sets several people's amounts gives none. */
export function sescPenalty(text: string): number | null {
  const words = normalizeWhitespace(text);
  const found = [
    ...words.matchAll(/monetary penalty (?:payment )?order of [¥]?\s*(\d[\d,]*) yen/gi),
    ...words.matchAll(/amount of the administrative monetary penalty applicable to the above violations? is (?:a total of )?[¥]?\s*(\d[\d,]*) yen/gi),
  ].map((match) => Number.parseInt(match[1].replace(/,/g, ''), 10));
  const amounts = [...new Set(found)];
  return amounts.length === 1 ? amounts[0] : null;
}

/** The regulator later decided there was no violation, so there is no penalty to record. */
export const sescSetAside = (summary: string) => /issued a decision finding that there was no fact falling under/i.test(normalizeWhitespace(summary));

/** A notice's address carries the day it was issued. The page itself may lead with the day it was translated. */
export function sescNoticeDate(url: string): string | null {
  const match = url.match(/\/reco\/(20\d\d)(\d\d)(\d\d)-\d+\./);
  return match ? `${match[1]}-${match[2]}-${match[3]}` : null;
}

const key = (title: string) => title.toLowerCase().replace(/[^a-z0-9]+/g, '');

/** Older entries link to a whole monthly page. Find the one item on it that the entry is about. */
export function findTopic<T extends { title: string }>(topics: Iterable<T>, title: string): T | null {
  const wanted = key(title);
  const hits = [...topics].filter((topic) => { const own = key(topic.title); return own === wanted || (own.length > 40 && wanted.length > 40 && (own.startsWith(wanted) || wanted.startsWith(own))); });
  return hits.length === 1 ? hits[0] : null;
}

/** A notice's own title as a case name: without the "(“Company”)" definitions, and cut at a word when very long. */
export function sescHeadline(title: string): string {
  const clean = normalizeWhitespace(title.replace(/\s*\([“"][^”"]*[”"]\)/g, '')).replace(/[.,]$/, '');
  return clean.length <= 200 ? clean : `${clean.slice(0, 199).replace(/[\s,]+\S*$/, '')}…`;
}

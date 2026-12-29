import { firstSubject } from "./enforcementSubject.js";
import { ENGLISH, type SubjectRule } from "./enforcementSubjectRules.js";

/**
 * What a French, Belgian, Czech or Irish notice was about. These notices are
 * long and name many things in passing: every Czech one names the Czech
 * National Bank, and every French one the law on insurance. So one mention
 * proves nothing. Each rule was read against every saved notice (Dec 2026).
 */
const mentions = (text: string, pattern: RegExp) => text.match(new RegExp(pattern.source, "gi"))?.length ?? 0;

/** Laundering cases name it at least eight times, the others four times at most. */
export const acprSubject = (text: string) => (mentions(text, /LCB-?FT|blanchiment/) >= 8 ? "AML" : null);

const FSMA: Array<[string, RegExp]> = [
  ["AML", /blanchiment|witwas/],
  ["INSIDER_DEALING", /d['’]initi[ée]|information privil[ée]gi[ée]e|voorwetenschap|voorkennis/],
  ["MARKET_MANIPULATION", /manipulation de (?:march|cours)|marktmanipulatie/],
  ["DISCLOSURE", /prospectus/],
  ["INSURANCE", /interm[ée]diation en assurances|interm[ée]diaires? d['’]assurance|(?:assurantie|verzekerings)bemiddel|verzekeringstussenperso/],
];
/** The subject named at least three times, and twice as often as any other. */
export function fsmaSubject(text: string): string | null {
  const [first, second] = FSMA.map(([code, pattern]) => ({ code, count: mentions(text, pattern) })).sort((a, b) => b.count - a.count);
  return first.count >= 3 && first.count >= 2 * second.count ? first.code : null;
}

/** Act 253/2008 is the Czech money laundering law. It has to be in the ruling, which ends where the reasons begin. */
export function cnbczSubject(text: string): string | null {
  const reasons = text.search(/od[ůu]vodn[ěe]n[íi]|O\s+d\s+ů\s+v\s+o\s+d\s+n/i);
  return /253\/2008/.test(reasons > 0 ? text.slice(0, reasons) : text.slice(0, 5000)) ? "AML" : null;
}

/** The Central Bank's own terms, read before the general rules, which take "overcharging" for a cartel. */
const CBI: readonly SubjectRule[] = [
  ["CONSUMER_PROTECTION", /tracker (?:mortgage )?customer|tracker mortgage|consumer protection code|overcharg/],
  ["INSIDER_TRADING", /insider list|insider dealing/],
  ["MARKET_ABUSE", /market abuse/],
  ["LICENSING", /licence condition/],
  ["SYSTEMS_AND_CONTROLS", /outsourcing/],
];

/** Irish notices name the breach in their opening lines. Further down they describe much else, so nothing there counts. */
export function cbiSubject(text: string, firm: string): string | null {
  const clean = text.replace(/\s+/g, " ").replaceAll(firm, " ").replace(/consumer protection directorate/gi, " ")
    // What an official said about the case is comment, not the breach.
    .replace(/[“"][^”"]{80,}[”"]?/g, " ").trim();
  if (clean.length < 400) return null;
  return firstSubject([...CBI, ...ENGLISH], clean.slice(0, 500)) ?? firstSubject([...CBI, ...ENGLISH], clean.slice(0, 900));
}

/** Luxembourg notices say what the case was about in their heading, "for non-compliance with ...". Older ones say it in the first sentence. */
const CSSF: readonly SubjectRule[] = [
  ["SANCTIONS", /restrictive measures/],
  ["DISCLOSURE", /transparency requirements for issuers|Transparency Law/],
  ["ACCOUNTING", /statutory audit|audit profession/],
  ["LICENSING", /obligation of registration|conditions of registration|qualifying holding|changes in (?:the |direct and )?indirect shareholding/],
  ["REPORTING", /late submission|EMIR|transaction reporting|closing documents|year-end documents|(?:communication of|communicate|submission of the|incomplete|provide the) information/],
  ["MARKET_ABUSE", /market abuse/],
  ["GOVERNANCE", /governance|organisational requirements|oversight of (?:its )?delegates|delegated activities|risk management function/],
  ["CONDUCT", /rules of conduct|MiFID/],
  ["CAPITAL_LIQUIDITY", /liquidity requirements/],
];
const CSSF_AML = /money[ -]+laundering|12 November 2004/i;
export function cssfSubjects(text: string): string[] {
  const start = text.replace(/\s+/g, " ").replace(/(\w)- (\w)/g, "$1-$2");
  const stop = start.search(/Luxembourg, \d|Administrative decision (?:On|Further|In)\b/);
  const heading = start.slice(0, stop > 60 ? stop : 450);
  const read = (part: string) => [...(CSSF_AML.test(part) ? ["AML"] : []), ...CSSF.filter(([, pattern]) => new RegExp(pattern.source, "i").test(part)).map(([code]) => code)];
  const named = read(heading);
  return named.length ? named : read(start.slice(0, 1_000)).slice(0, 1);
}

/** Once a notice has been read, what it says replaces any subject stored earlier, even when it gives none. */
export const noticeCategories = (subject: string | null, noticeText: string, supervision: string) => ({
  breachCategories: [subject ?? supervision],
  subjectFromNotice: noticeText.trim().length >= 400,
});

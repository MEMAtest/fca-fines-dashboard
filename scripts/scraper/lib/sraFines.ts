/**
 * Fines on law firms by the Solicitors Regulation Authority, from its published decisions.
 *
 * data/sraFines.json holds every fine that was online when it was read. Each night the SRA's 50 latest decisions
 * are read as well, and a new fine on a firm is saved. The SRA takes most decisions offline after three years, so
 * saved rows are never retired for being missing (KEEPS_OLD_ROWS in scrapeUkEnforcement.ts).
 * Decisions about individual solicitors and staff are left out.
 */
import * as cheerio from "cheerio";
import type { UKEnforcementSeedRecord } from "../data/ukEnforcementSeed.js";
import sraFines from "../data/sraFines.json" with { type: "json" };
import { fetchText, normalizeWhitespace } from "./euFineHelpers.js";
import { recordRunWarning } from "./runWarnings.js";
import { parseIsoFromDateText, REGULATORS, toRecord } from "./ukEnforcementCommon.js";

export interface SraFine {
  firm: string; id: string; date: string; amount: number; reason: ReasonKey;
  /** Written by hand where the usual wording would miss the point of the decision. */
  says?: string;
}
type ReasonKey = keyof typeof REASONS;

const SITE = "https://www.sra.org.uk/consumers/solicitor-check";
const RECENT = `${SITE}/recent-decisions/`;
export const SRA_FINES = sraFines.fines as SraFine[];

/** Why the firm was fined. The first that fits wins, so the narrow fixed-penalty reasons come before the broad ones. */
const REASONS = {
  amlOfficer: { test: /have in place a Money Laundering Compliance Officer/i, says: "for not having an approved money laundering compliance officer in place", topic: "AML" },
  officers: { test: /have in place a compliance officer for legal practice/i, says: "for not having approved compliance officers in place", topic: "GOVERNANCE" },
  prices: { test: /Transparency Rules/i, says: "for not publishing the price and service information its website must show", topic: "CONSUMER_PROTECTION" },
  diversity: { test: /diversity data/i, says: "for not sending or publishing the required information on staff diversity", topic: "REPORTING" },
  annualReturn: { test: /submit an annual return/i, says: "for not sending its annual return", topic: "REPORTING" },
  amlReply: { test: /requested to provide the SRA with data in respect of its anti-money laundering/i, says: "for not giving the regulator the anti-money laundering information it asked for", topic: "AML" },
  laundering: { test: /money laundering/i, says: "for not meeting anti-money laundering rules", topic: "AML" },
  banking: { test: /client account[^.]{0,60}banking facility/i, says: "for letting its client account be used as a banking facility", topic: "CLIENT_MONEY" },
  clientMoney: { test: /Accounts Rules|client money|books of account/i, says: "for breaking the rules on client money", topic: "CLIENT_MONEY" },
  reply: { test: /respond promptly to the SRA/i, says: "for not giving the regulator the information it asked for", topic: "REPORTING" },
  conduct: { test: /./, says: "for breaking its professional rules", topic: "CONDUCT" },
} as const;

/** What the page says a decision is about: its short summary where it has one, so background text does not decide it. */
export function fineReason(text: string): ReasonKey {
  const short = text.match(/(?:short )?summary of decision(.{20,900}?)(?:facts of the misconduct|$)/i)?.[1];
  const pick = (body: string) => (Object.keys(REASONS) as ReasonKey[]).find((key) => REASONS[key].test.test(body))!;
  const first = short ? pick(short) : "conduct";
  return first === "conduct" ? pick(text) : first;
}

const POUNDS = "£\\s?([\\d,]+(?:\\.\\d{1,2})?)";
const FINE = [
  `(?:to|will|shall|must) pay a (?:stage \\w+ )?(?:fixed )?(?:financial )?(?:pen\\w{0,2}alty|fine) (?:of|in the (?:sum|amount) of|totalling) ${POUNDS}`,
  `(?:is|was|been|be) fined ${POUNDS}`,
  `\\bfined the firm ${POUNDS}`,
  `(?:Fixed Fee Penalty|penalty stage \\w+ fine|further (?:financial )?penalty) of ${POUNDS}`,
];

/** The fine the decision orders. Null when the page gives no figure or more than one, so that a person reads it. */
export function sraFineAmount(text: string) {
  // A second fine for the same failing recalls the first: "after the SRA directed it to pay a fixed financial penalty of £750".
  const own = text.replace(/\b(?:after|following|since)\b[^.]{0,80}?\b(?:SRA|we) (?:directed|ordered)[^.]{0,80}?£[\d,]+(?:\.\d+)?/gi, "");
  const found = new Set(FINE.flatMap((pattern) => [...own.matchAll(new RegExp(pattern, "gi"))].map((match) => Number(match[1].replace(/,/g, "")))));
  return found.size === 1 ? [...found][0] : null;
}

const FIRM = /^(?:recognised body|licen[cs]ed body|recognised sole pract\w+)$/i;
/** A sole practitioner's page can carry only the person's name, or "Jane Smith Solicitor". That is a person, not a firm. */
const FIRM_NAME = /&|\b(?:solicitors|law|legal|llp|ltd|limited|co|company|associates|partners|partnership|chambers|conveyancing|advocates|lawyers|notaries)\b/i;

export interface SraDecision { firm: string; id: string; date: string; outcome: string; text: string; amount: number | null }

/** The fines on one firm's page. Empty for a person. */
export function sraDecisions(html: string, id: string): SraDecision[] {
  const $ = cheerio.load(html);
  const heading = $("article h1").first();
  if (!heading.length) throw new Error(`SRA page ${id} has no heading; its layout may have changed`);
  const kind = normalizeWhitespace(heading.find("span").first().text());
  heading.children().remove();
  // "Hansells (Trading Name)", "Shaddai & Company Limited - 510855" and "Armstrong Teasdale Ltd formally Kerman Ltd"
  const firm = normalizeWhitespace(heading.text()).replace(/\s+-\s+\d{5,}$/, "").replace(/\s+(?:formerly|formally|trading as|t\/a)\s.*$/i, "").replace(/\s*\((?:[^()]|\([^()]*\))*\)$/, (inside) => (/\(UK\)/.test(inside) ? inside : "")).trim();
  if (!FIRM.test(kind) || (/sole/i.test(kind) && !FIRM_NAME.test(firm))) return [];
  return $(".panel-decision-history").toArray().flatMap((panel) => {
    const text = normalizeWhitespace($(panel).find(".panel-body").text());
    const [, outcome, day] = text.match(/Outcome:\s*(.+?)\s*Outcome date:\s*(\d{1,2} \w+ \d{4})/) ?? [];
    const date = day && parseIsoFromDateText(day);
    if (!outcome || !date) throw new Error(`SRA page ${id} has a decision without an outcome or date; its layout may have changed`);
    const isFine = /^fine$/i.test(outcome);
    const settled = /agreement/i.test(outcome) && /\b(?:fined?|penalty)\b/i.test(text);
    return isFine || settled ? [{ firm, id, date, outcome, text, amount: sraFineAmount(text) }] : [];
  });
}

export const toFine = ({ firm, id, date, amount, text }: SraDecision): SraFine => ({ firm, id, date, amount: amount!, reason: fineReason(text) });

const pounds = (fines: readonly SraFine[]) => Math.round(fines.reduce((sum, fine) => sum + fine.amount, 0) * 100) / 100;

export function sraRecords(fines: readonly SraFine[] = SRA_FINES): UKEnforcementSeedRecord[] {
  // The site shows one record for a page, day and amount, so a firm's fines on one day are one record with their total.
  const days = new Map<string, [SraFine, ...SraFine[]]>();
  for (const fine of fines) {
    const same = days.get(`${fine.id} ${fine.date}`);
    if (same) same.push(fine);
    else days.set(`${fine.id} ${fine.date}`, [fine]);
  }
  return [...days].map(([key, onTheDay]) => ({ fine: onTheDay[0], key, onTheDay })).map(({ fine, key, onTheDay }) => ({
    ...toRecord({
      ...REGULATORS.SRA,
      firmIndividual: fine.firm,
      firmCategory: "Legal services",
      amount: pounds(onTheDay),
      dateIssued: fine.date,
      breachType: "Law firm fine",
      breachCategories: [...new Set(onTheDay.map((each) => REASONS[each.reason].topic)), "MONETARY_PENALTY"],
      summary: `The Solicitors Regulation Authority fined ${fine.firm} £${pounds(onTheDay).toLocaleString("en-GB")}${onTheDay.length > 1 ? `, in ${onTheDay.length} fines on the same day:` : ""} ${onTheDay.map((each) => each.says ?? REASONS[each.reason].says).join(", and ")}.`,
      noticeUrl: `${SITE}/${fine.id}/`,
      sourceUrl: RECENT,
      sourceWindowNote: "Read from the SRA's published decision.",
    }),
    // One page holds every decision about a firm. Its number stays the same when the firm changes its name.
    identityFirm: key,
  }));
}

/** Firms and people in the list of latest decisions whose outcome could be a fine. */
export function recentSraPages(html: string) {
  const $ = cheerio.load(html);
  const items = $("a.list-group-item[href*='/solicitor-check/']").toArray();
  if (items.length === 0) throw new Error("SRA recent decisions list is empty; its layout may have changed");
  return [...new Set(items.filter((item) => /\bfine\b|agreement/i.test($(item).find(".summary").text())).map((item) => $(item).attr("href")!.match(/\/(\d+)\/?$/)?.[1]))]
    .filter((id): id is string => Boolean(id));
}

/** The SRA sometimes publishes one fine under two numbers for the same firm. It is still one fine. */
export function withoutRepeats(fines: SraFine[]): SraFine[] {
  const seen = new Set<string>();
  return fines.filter((fine) => {
    const key = [fine.firm.toLowerCase(), fine.date, fine.amount, fine.reason].join("|");
    return !seen.has(key) && Boolean(seen.add(key));
  });
}

/** Decisions the last run could not read with certainty. Kept on the run record so they are not lost quietly. */
export const unreadSraDecisions: string[] = [];

export async function scrapeSraEnforcement() {
  const known = new Set(SRA_FINES.map((fine) => `${fine.id} ${fine.date}`));
  const fresh: SraFine[] = [];
  const unread: string[] = [];
  // One page at a time: it is a small site and there are only a few to read.
  for (const id of recentSraPages(await fetchText(RECENT))) {
    for (const decision of sraDecisions(await fetchText(`${SITE}/${id}/`), id)) {
      if (known.has(`${id} ${decision.date}`) || (sraFines.read as string[]).includes(`${id} ${decision.date}`)) continue;
      if (decision.amount === null) unread.push(`${decision.firm}, ${decision.date} (${SITE}/${id}/)`);
      else fresh.push(toFine(decision));
    }
  }
  unreadSraDecisions.splice(0, unreadSraDecisions.length, ...unread);
  if (unread.length > 0) recordRunWarning(`SRA: ${unread.length} decision(s) to read and add to data/sraFines.json: ${unread.slice(0, 8).join("; ")}`);
  return sraRecords(withoutRepeats([...SRA_FINES, ...fresh]));
}

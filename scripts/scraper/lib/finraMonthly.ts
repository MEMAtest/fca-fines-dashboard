/**
 * Reads the text of one FINRA "Disciplinary and Other FINRA Actions" monthly
 * report (NASD's before mid 2007) into one row per party per case.
 *
 * The amount is the fine only: never restitution, disgorgement, interest, costs
 * or a sum quoted in the findings. Anything unclear (a shared fine, a decision
 * on appeal, a complaint) has no amount and says why. A missing amount is
 * acceptable; a wrong one is not.
 */

export interface FinraMonthlyEntry {
  /** One entry per case number when a case has several. */
  caseNumber: string;
  party: string;
  crd: string | null;
  isFirm: boolean;
  fine: number | null;
  /** Date the report gives for the action (ISO), when it gives one. */
  date: string | null;
  /** Why there is no fine, or what was taken when the notice splits it. */
  reason: string | null;
  /** What the case was about, in the report's words. Read for its subject, never shown. */
  findings?: string;
  /** "bar", "suspension" and so on, for this party. Empty when the entry does not say whose they are. */
  sanctions?: string[];
}

/** Barred only from being a principal or supervisor: the person can still work for a member. */
const SOME_ROLES = String.raw`(?:[^.;]|\.\d){0,70}?\bin (?:any|a|all) (?:and all )?[\w -]{0,40}?(?:principal|supervisory|proprietary)`;

const SANCTIONS: Array<[string, RegExp]> = [
  ["expulsion", /\bexpelled\b/i], ["bar", new RegExp(String.raw`\bbarred\b(?!${SOME_ROLES})`, "i")], ["role bar", new RegExp(String.raw`\bbarred\b(?=${SOME_ROLES})`, "i")], ["suspension", /\bsuspended\b/i], ["censure", /\bcensured\b/i],
  ["fine", /\bfined\b|\bfine of\b/i], ["restitution", /\brestitution\b/i], ["disgorgement", /\bdisgorge/i],
];

export const NO_FINE = "no fine";

type Section = "final" | "pending" | "complaint";

interface Party {
  name: string;
  crd: string;
  isFirm: boolean;
}

const MONTH_NAMES =
  "January|February|March|April|May|June|July|August|September|October|November|December";
const FURNITURE = new RegExp(
  `^(?:(?:NASD|FINRA)(?: NTM)? DISCIPLINARY ACTIONS(?:\\s.*)?|Disciplinary and Other (?:FINRA|NASD) Actions(?:\\s*\\|.*)?|(?:${MONTH_NAMES}) \\d{4}|D\\d{1,2}|\\d{1,3})$`,
  "i",
);
const HEADING_WORD =
  "(?:Firms?|Individuals?|Fined|Sanctioned|Expelled|Suspended|Barred|Censured|Cancelled|Revoked|Suspensions?|Bars?|and|or|,|/|&)";
const SANCTION_HEADING = new RegExp(`^(?:Firms?|Individuals?)(?:\\s*${HEADING_WORD})*[,]?$`);
const PENDING_HEADING = /^(?:(?:OHO|Office of Hearing Officers|NAC) )?Decisions? Issued$/i;
const COMPLAINT_HEADING = /^(?:Complaints? (?:Filed|Dismissed)|Complaint Dismissed)$/i;
const FINAL_HEADING = /^(?:NAC|SEC) Decisions?(?: Issued)?$/i;

const CASE_MARKER = /\(\s*(?:(?:FINRA|NASD|NYSE)®?\s*)?Cases?\s*(?:s\s+)?(?:#|No\.)\s*s?\s*([^()]*?)\)/g;
/** 2019064499301, C07050005, and NASD's district numbers such as C9B040033 or E9A2004001901. */
const CASE_ID = /\b(?=(?:[A-Z]*\d){5})[A-Z0-9]{5,}(?:-\d+)?\b/g;

const FIRM_NAME =
  /\b(?:Inc|LLC|L\.L\.C|LP|L\.P|LLP|Co|Corp|Corporation|Company|Securities|Capital|Financial|Investments?|Partners|Group|Advisors|Markets|Services|Bank|Trust|Limited|Ltd|Associates|Brokerage|Incorporated|Management|Holdings|International|Equities|Funding|Asset|Wealth|dba|Fund|Planning|Network|Trading)\b|&/i;

const flat = (value: string) => value.replace(/-\n(?=[a-z])/g, "-").replace(/\s+/g, " ").trim();

/** Report text cut into the sections that decide whether a fine is final. */
function sections(text: string): Array<{ section: Section; text: string }> {
  const parts: Array<{ section: Section; lines: string[] }> = [{ section: "final", lines: [] }];
  const push = (section: Section) => parts.push({ section, lines: [] });
  for (const raw of text.replace(/\f/g, "\n").split("\n")) {
    const line = raw.trim();
    if (!line || FURNITURE.test(line)) continue;
    if (PENDING_HEADING.test(line)) push("pending");
    else if (COMPLAINT_HEADING.test(line)) push("complaint");
    else if (FINAL_HEADING.test(line) || SANCTION_HEADING.test(line)) push("final");
    else parts[parts.length - 1]!.lines.push(line);
  }
  return parts.map((part) => ({ section: part.section, text: part.lines.join("\n") }));
}

/** Drop a section's introduction, or the tail of a list, from before a party's name. */
function nameBefore(text: string) {
  let start = 0;
  // A line that ends a sentence, or a bracket, ends whatever came before the name.
  const end = /(?:(?<!\b(?:Inc|Co|Corp|Ltd|Bros|Jr|Sr))(?<=[a-z]{3}|[”"])\.|\)|#\d{2}-\d{4,5}\S*)[ \t]*\n/g;
  for (const match of text.matchAll(end)) start = match.index! + match[0].length;
  const heading = text.slice(start).split("\n").filter((line) => !/^\(.*\)?$|^the entry\.?\)?$/i.test(line));
  return flat(heading.join("\n"))
    // A page's running title caught in front of the name.
    .replace(new RegExp(`^.*\\b(?:${MONTH_NAMES}) \\d{4}\\s+(?=[A-Z])`), "")
    .replace(/^.*\bRules? \d{4}(?:\([a-z]\))?\)?\.?\s+/, "")
    .replace(/^(?:(?:Firms?|Individuals?|and)\b[^.]*?\b(?:Fined|Sanctioned|Expelled|Suspended|Barred)\s+)+(?=[A-Z])/, "")
    .replace(/^[.,;\s]*(?:and\s+)?/i, "");
}

const CRD = /\(\s*(?:CRD|BD)®?\s*(?:#|No\.)\s*([\d,]+)[^()]*(?:\([^()]*\)[^()]*)?\)/g;
const ALIAS = /^\s*,?\s*(?:n\/?k\/?a|f\/?k\/?a|d\/?b\/?a|now known as|formerly known as|formerly)\b/i;

/** The parties named at the head of an entry, and where their names end. */
function partiesOf(chunk: string): { parties: Party[]; end: number } {
  const parties: Party[] = [];
  let end = 0;
  for (const match of chunk.matchAll(CRD)) {
    const gap = chunk.slice(end, match.index);
    let name: string;
    if (!parties.length) name = nameBefore(gap);
    else if (ALIAS.test(gap)) {
      end = match.index! + match[0].length;
      continue;
    } else {
      // A further party follows at once: ", " or " and ".
      name = flat(gap).replace(/^,?\s*(?:and\s+)?/i, "");
      if (gap.length > 120 || /\b(?:submitted|was|were|in which|appealed|violat)\b/i.test(name)) break;
    }
    name = name.replace(/[,;]+$/, "").trim();
    if (!name || name.length > 140) break;
    parties.push({ name, crd: (match[1] || "").replace(/,/g, ""), isFirm: FIRM_NAME.test(name) });
    end = match.index! + match[0].length;
  }
  return { parties, end };
}

const ABBREVIATION = /\b(?:Inc|Co|Corp|Ltd|Jr|Sr|St|Mr|Ms|Mrs|No|U\.S|L\.P|L\.L\.C|[A-Z])\.$/;

function sentences(text: string) {
  const out: string[] = [];
  let start = 0;
  for (const match of text.matchAll(/[.;](?:["”’])?\s+(?=[A-Z“"])/g)) {
    const end = match.index! + match[0].length;
    if (ABBREVIATION.test(text.slice(start, match.index! + 1))) continue;
    out.push(text.slice(start, end).trim());
    start = end;
  }
  out.push(text.slice(start).trim());
  return out.filter(Boolean);
}

/** Where the sanctions stop and the story of what happened starts. */
const FINDINGS =
  /Without admitting or denying|The findings (?:also )?(?:stated|included)|\b[Tt]he (?:sanctions? )?(?:was|were|is|are) based on|\bbased on (?:the )?findings|\b(?:The )?(?:NASD|FINRA|NAC|OHO|SEC) (?:also )?(?:found|determined) that|The findings\b/;
const PENDING =
  /(?:has|have) been (?:appealed|called for review)|not in effect pending|pending (?:the |an )?(?:appeal|review)|consideration of the appeal|appealed (?:th(?:is|e) )?(?:NAC )?(?:decision )?to the (?:SEC|NAC)|appealed (?:a|an|the) (?:NAC|OHO|SEC) decision|called (?:it |the matter |this matter )?for review|(?:is|are) on appeal/i;

const MONEY = /\$\s?(\d[\d,]*(?:\.\d+)?)(\s*(?:million|billion))?/g;
const FINE_BEFORE =
  /(?:\bfined?|\bfines? of|\bfine in the (?:total )?amount of|\bfines? totaling)[,\s]+(?:(?:a )?total of\s+|an additional\s+|a further\s+|jointly and severally(?:,)?\s+|an aggregate of\s+)?$/i;
const FINE_AFTER = /^\s*(?:deferred\s+)?fine\b/i;

function amountOf(digits: string, scale?: string) {
  const value = Number(digits.replace(/,/g, "").replace(/\.$/, ""));
  const factor = /billion/i.test(scale || "") ? 1e9 : /million/i.test(scale || "") ? 1e6 : 1;
  return Number.isFinite(value) && value > 0 ? Math.round(value * factor * 100) / 100 : null;
}

/** FINRA once printed "$700,00": 70,000 or 700,000 cannot be told, so the sum is not used. */
const misprinted = (digits: string) => !/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(digits.replace(/,+$/, ""));

interface Mention {
  misprinted: boolean;
  amount: number;
  start: number;
  end: number;
}

function fineMentions(sentence: string): Mention[] {
  const mentions: Mention[] = [];
  for (const match of sentence.matchAll(MONEY)) {
    const end = match.index! + match[0].length;
    if (!FINE_BEFORE.test(sentence.slice(0, match.index)) && !FINE_AFTER.test(sentence.slice(end))) continue;
    const amount = amountOf(match[1]!, match[2]);
    if (amount !== null) mentions.push({ amount, misprinted: misprinted(match[1]!), start: match.index!, end });
  }
  return mentions;
}

interface Share {
  fine: number | null;
  reason: string | null;
}

/** "fined $585,174.67, as disgorgement", "$154,048, with $144,048 representing disgorgement" */
const PART_IS_REPAYMENT =
  /^\$[\d,.]*\d(?:\s*million)?,?\s*(?:as(?! well)\b|with\b(?:[^.;]|\.\d){0,30}representing|representing\b|in (?:partial )?(?=disgorge|restitution)|which (?:represents|constitutes|is|was)\b|consisting of|comprised of)(?:[^.;]|\.\d){0,60}?(?:disgorge|restitution|commission|profit|ill-gotten|gains?\b|proceeds)/i;

/** Said anywhere in the sanctions, these leave no party's figure safe to show. */
const UNSAFE_SANCTIONS: Array<[RegExp, string]> = [
  [/amount paid to (?:NASD|FINRA)(?:[^.]|\.\d){0,80}(?:reduced|offset)|(?:shall|will) be reduced by \$|fines? (?:was |were |has been |is )?reduced\b|reduced (?:the|his|her|its) fine|credit(?:ed)? (?:against|toward) the fine/i,
    "fine reduced or offset"],
  [/\b(?:the|this|his|her|its) (?:\w+ )?fines? includes?\b(?:[^.]|\.\d){0,40}(?:disgorge|restitution|commission|profit)/i,
    "fine includes disgorgement or restitution"],
];

const OWN_SHARE =
  /(?:of which\s+\$([\d,.]+\d)\s+(?:is|was|shall be|will be|to be)?\s*(?:payable|paid|due)?\s*(?:to|solely to)\s+(?:FINRA|NASD)\b|\$([\d,.]+\d)\s+of which\s+(?:is|was|shall be|will be|to be)?\s*(?:payable|paid|due)\s+to\s+(?:FINRA|NASD)\b|(?:FINRA|NASD)(?:’s|'s)? (?:portion|share) (?:of the fine )?is\s+\$([\d,.]+\d))/i;

/** What one "fined $X" is worth to the party it is written about. */
function shareOf(mention: Mention, sentence: string, next: number): Share {
  const clause = sentence.slice(mention.start, next);
  const lead = sentence.slice(Math.max(0, mention.start - 50), mention.start);
  const no = (reason: string) => ({ fine: null, reason });
  if (mention.misprinted) return no("sum misprinted in the report");
  if (/includ\w*(?:[^.;]|\.\d){0,60}?(?:disgorge|restitution|commission|profit|interest|financial benefit|ill-gotten)|disgorg\w+ (?:is|was) included/i.test(clause)) {
    return no("fine includes disgorgement or restitution");
  }
  if (/would have|not (?:be )?imposed|waived|was reduced|reduced from|reduced to|vacated|set aside|reversed/i.test(clause)) {
    return no("fine reduced, waived or not imposed");
  }
  if (/(?:representing|equal to|which represents|reflecting)(?:[^.;]|\.\d){0,60}?(?:ill-gotten|disgorge|commissions|financial benefit|gains?\b|proceeds|convert)/i.test(clause)) {
    return no("fine includes disgorgement or restitution");
  }
  if (PART_IS_REPAYMENT.test(clause)) return no("fine includes disgorgement or restitution");
  const own = clause.match(OWN_SHARE);
  if (own) {
    const amount = amountOf(own[1] || own[2] || own[3] || "");
    if (amount !== null && amount <= mention.amount && !/joint(?:ly)? and several/i.test(clause)) {
      return { fine: amount, reason: `FINRA share of a $${mention.amount.toLocaleString("en-US")} fine` };
    }
    return no("split fine, share unclear");
  }
  if (/joint/i.test(clause) || /joint/i.test(lead)) {
    return no(/paid jointly|jointly to (?:FINRA|NASD)/i.test(clause) ? "shared with other bodies, FINRA share not stated" : "joint fine");
  }
  if (/\bof which\b|\$[\d,.]+ of which/i.test(clause)) return no("part of the fine is described separately");
  if (/(?:paid|payable|due) to (?:[^.;]|\.\d){0,120}?(?:Exchange|Nasdaq|NYSE|BATS|Cboe|SEC\b|State)/i.test(clause)
    || /\bfines? totaling\b/i.test(lead)) {
    return no("shared with other bodies, FINRA share not stated");
  }
  return { fine: mention.amount, reason: null };
}

const surnameOf = (name: string) =>
  name.replace(/,?\s+(?:Jr|Sr|II|III|IV|V)\.?$/i, "").split(/\s+/).pop()!.replace(/[^\p{L}'’-]/gu, "");
const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Which parties the words before a "fined $X" are about; null when unclear. */
function subjectsOf(parties: Party[], before: string, after: string): { who: Party[]; each: boolean } | null {
  const verb = "(?=(?:,[^,]{0,60},)?\\s+(?:also\\s+|each\\s+|both\\s+|separately\\s+|individually\\s+)?(?:was|were|is|are|be|also|has|have)\\b)";
  const tokens: Array<{ at: number; end: number; who: Party[] }> = [];
  const add = (pattern: string, who: Party[], flags = "gi") => {
    for (const match of before.matchAll(new RegExp(pattern, flags))) {
      tokens.push({ at: match.index!, end: match.index! + match[0].length, who });
    }
  };
  const firms = parties.filter((party) => party.isFirm);
  const people = parties.filter((party) => !party.isFirm);
  add(`\\b(?:the firm|it|the member)\\b${verb}`, firms);
  add(`\\b(?:they|the respondents|the firms|both)\\b${verb}`, parties);
  add(`\\b(?:he|she)\\b${verb}`, people);
  for (const party of parties) {
    const short = party.isFirm
      ? party.name.split(/[\s,]+/).filter((word) => !/^(?:the|&|and)$/i.test(word))[0]!
      : surnameOf(party.name);
    if (short.length > 1) add(`\\b${escape(short)}\\b(?:,? (?:Jr|Sr|III|II)\\.?)?${verb}`, [party], "g");
  }
  // "a fine of $5,000 against Smith"
  const against = after.match(/^\s*(?:was )?(?:imposed )?(?:against|on|upon)\s+(the firm|[A-Z][\p{L}'’-]+)/u)?.[1];
  if (against) {
    const who = /firm/.test(against) ? firms : parties.filter((party) => surnameOf(party.name) === against);
    return who.length === 1 ? { who, each: false } : null;
  }
  tokens.sort((a, b) => a.at - b.at);
  const last = tokens[tokens.length - 1];
  if (!last) return null;
  let who = last.who;
  // "Smith and Jones were", "the firm and Smith were"
  const joined = tokens.length > 1 ? tokens[tokens.length - 2] : null;
  const named = before.slice(0, last.at).match(/(?:\bthe firm|\b[\p{L}'’-]+)(?:,)? and\s+$/u);
  if (named) {
    const word = named[0].replace(/,? and\s+$/, "");
    const other = /^the firm$/i.test(word) ? firms : parties.filter((party) => !party.isFirm && surnameOf(party.name) === word);
    if (other.length) who = [...new Set([...other, ...who])];
    else if (joined) who = [...new Set([...joined.who, ...who])];
  }
  const each = /\beach\b/i.test(before.slice(named ? last.at - named[0].length : last.at)) || /^\s*each\b/i.test(after);
  return who.length ? { who, each } : null;
}

/** The fine each party of one final decision has to pay. */
function finesOf(parties: Party[], sanctions: string): Share[] {
  const unsafe = UNSAFE_SANCTIONS.find(([pattern]) => pattern.test(sanctions));
  if (unsafe && /\$\s?\d/.test(sanctions)) return parties.map(() => ({ fine: null, reason: unsafe[1] }));
  const found = parties.map((): Share[] => []);
  let unattributed = false;
  for (const sentence of sentences(sanctions)) {
    const mentions = fineMentions(sentence);
    mentions.forEach((mention, index) => {
      const next = mentions[index + 1]?.start ?? sentence.length;
      const share = shareOf(mention, sentence, next);
      const subject = parties.length === 1
        ? { who: parties, each: false }
        : subjectsOf(parties, sentence.slice(0, mention.start), sentence.slice(mention.end));
      if (!subject) {
        unattributed = true;
        return;
      }
      const shared = subject.who.length > 1 && !subject.each;
      for (const party of subject.who) {
        found[parties.indexOf(party)]!.push(shared && share.fine !== null ? { fine: null, reason: "joint fine" } : share);
      }
    });
  }
  return found.map((shares, index) => {
    // "fined an additional $12,000" on top of a share of the firm's joint fine.
    const sharesAnother = new RegExp(
      `joint\\w*(?: and sever\\w+)?,? with (?:[^.;$]{0,40}?\\b)?${escape(surnameOf(parties[index]!.name))}\\b`,
    ).test(sanctions);
    const firmShares = parties[index]!.isFirm && /joint\w*(?: and sever\w+)?,? with the firm\b/i.test(sanctions);
    if (firmShares || (sharesAnother && !parties[index]!.isFirm)) return { fine: null, reason: "also shares a joint fine" };
    if (unattributed) return { fine: null, reason: "cannot tell whose fine" };
    if (!shares.length) {
      const fined = /\bfined\b|\bfine of\b/i.test(sanctions) && parties.length === 1;
      return { fine: null, reason: fined ? "fine wording not read" : NO_FINE };
    }
    const blocked = shares.find((share) => share.fine === null);
    if (blocked) return blocked;
    if (new Set(shares.map((share) => share.fine)).size > 1) return { fine: null, reason: "several fine amounts" };
    return shares[0]!;
  });
}

/** What each party of one entry was given. Nothing is said about anybody when one sanction cannot be attributed. */
function sanctionsOf(parties: Party[], text: string): string[][] {
  if (parties.length === 1) return [SANCTIONS.filter(([, pattern]) => pattern.test(text)).map(([name]) => name)];
  const found = parties.map(() => new Set<string>());
  for (const sentence of sentences(text)) {
    for (const [name, pattern] of SANCTIONS) {
      const match = sentence.match(pattern);
      if (!match) continue;
      const subject = subjectsOf(parties, `${sentence.slice(0, match.index)}`, sentence.slice(match.index! + match[0].length));
      if (!subject) return parties.map(() => []);
      for (const party of subject.who) found[parties.indexOf(party)]!.add(name);
    }
  }
  return found.map((names) => SANCTIONS.map(([name]) => name).filter((name) => names.has(name)));
}

function isoDate(body: string) {
  const match = body.match(new RegExp(`^\\s*(${MONTH_NAMES}) (\\d{1,2}), (\\d{4})\\s*[–—-]`));
  if (!match) return null;
  const month = MONTH_NAMES.split("|").indexOf(match[1]!) + 1;
  return `${match[3]}-${String(month).padStart(2, "0")}-${match[2]!.padStart(2, "0")}`;
}

function entriesIn(section: Section, chunk: string, caseNumbers: string[]): FinraMonthlyEntry[] {
  const { parties, end } = partiesOf(chunk);
  if (!parties.length) return [];
  const body = flat(chunk.slice(end));
  const date = isoDate(body);
  const cut = body.search(FINDINGS);
  // An entry printed without a case number runs into the next; stop at its first party.
  const sanctions = (cut === -1 ? body : body.slice(0, cut)).split(/\(\s*(?:CRD|BD)®?\s*(?:#|No\.)/)[0]!;
  const complaint = section === "complaint" || /named (?:as )?(?:a )?respondents? in (?:a )?(?:FINRA |NASD )?complaint/i.test(sanctions);
  const pending = section === "pending" || PENDING.test(body);
  const shares = complaint
    ? parties.map(() => ({ fine: null, reason: "complaint, no decision" }))
    : pending
      ? parties.map(() => ({ fine: null, reason: "on appeal or under review" }))
      : finesOf(parties, sanctions);
  const given = sanctionsOf(parties, sanctions);
  return caseNumbers.flatMap((caseNumber) =>
    parties.map((party, index) => ({
      caseNumber,
      party: party.name,
      crd: party.crd || null,
      isFirm: party.isFirm,
      date,
      ...shares[index]!,
      findings: cut === -1 ? "" : body.slice(cut),
      sanctions: given[index]!,
    })),
  );
}

/** "See also Merrill Lynch, NASD Case #CLG050067, below." points to another entry; its number ends nothing. */
const POINTER = /See also [^()]{3,200}?Cases?\s+#[\w\s-]{5,30}?,\s+(?:above|below)\.?/g;

export function parseFinraMonthlyReport(text: string): FinraMonthlyEntry[] {
  const entries: FinraMonthlyEntry[] = [];
  for (const part of sections(text.replace(POINTER, ""))) {
    let start = 0;
    for (const marker of part.text.matchAll(CASE_MARKER)) {
      const chunk = part.text.slice(start, marker.index);
      start = marker.index! + marker[0].length;
      // A long number can be broken over two lines: "EAF03009 00002".
      const listed = flat(marker[1] || "").replace(/\b([A-Z]{1,4}\d{3,7}) (\d{3,})\b/g, "$1$2");
      const caseNumbers = [...new Set(listed.match(CASE_ID) || [])];
      // A list of people barred for not replying has no entry of its own.
      if (caseNumbers.length) entries.push(...entriesIn(part.section, chunk, caseNumbers));
    }
  }
  return entries;
}

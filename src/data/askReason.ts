import type { AskRecord } from "./ask.js";
import { formatBreachCategory, isThemeCategory } from "../utils/labelConversion.js";

/**
 * Says why a regulator acted in words anyone can follow. Everything here comes from
 * the stored notice wording and themes: rule numbers are swapped for what the rule
 * requires, and nothing is added that the record does not state.
 */
type Told = Pick<AskRecord, "regulator" | "firm"> & Partial<Pick<AskRecord, "reason" | "headline" | "topics">>;

const list = (items: string[]) => new Intl.ListFormat("en-GB").format(items);

/** What each FCA Principle for Businesses asks of a firm, as a failure to do it. */
const PRINCIPLES: Record<string, string> = {
  1: "did not act with integrity",
  2: "did not take enough skill, care and diligence",
  3: "did not have adequate controls and risk management",
  4: "did not keep adequate financial resources",
  5: "fell short of proper standards of market conduct",
  6: "did not treat customers fairly",
  7: "did not give customers clear and fair information",
  8: "did not manage conflicts of interest fairly",
  9: "did not take enough care that its advice was suitable",
  10: "did not protect client assets properly",
  11: "was not open and co-operative with regulators",
  12: "did not act to deliver good outcomes for retail customers",
};
/** The Statements of Principle for approved people. */
const PEOPLE: Record<string, string> = {
  1: "did not act with integrity",
  2: "did not act with enough skill, care and diligence",
  3: "fell short of proper standards of market conduct",
  4: "was not open and co-operative with regulators",
  5: "did not make sure the business was organised so it could be controlled",
  6: "did not manage the business with enough skill, care and diligence",
  7: "did not take reasonable steps to make sure the business followed the rules",
};
/** The conduct rules that replaced them. */
const CONDUCT: Record<string, string> = {
  1: "did not act with integrity",
  2: "did not act with enough skill, care and diligence",
  3: "was not open and co-operative with regulators",
  4: "did not treat customers fairly",
  5: "fell short of proper standards of market conduct",
};
const NUMBERS = "((?:\\d{1,2}(?!\\.?\\d)(?:\\s*(?:,|and|&)\\s*(?:(?:PRIN|APER|Statement of Principle|Principle)\\s*)?)?)+)";
const SCHEMES: [RegExp, Record<string, string>][] = [
  // Listing Principles share the word but not the meaning; RULES names them as listing rules.
  [new RegExp("\\bListing Principles?\\s*" + NUMBERS, "gi"), {}],
  [new RegExp("\\bPrinciples?\\s*" + NUMBERS + "(?=[^.]{0,80}(?:Statements? of Principle|Approved Persons))", "gi"), PEOPLE],
  [new RegExp("\\b(?:APER(?: Statements? of)?(?: Principles?)?|Statements? of Principles?(?: for Approved Persons)?)\\s*" + NUMBERS, "gi"), PEOPLE],
  [new RegExp("\\bIndividual Conduct Rules?\\s*" + NUMBERS, "gi"), CONDUCT],
  [new RegExp("\\b(?:PRIN|Principles?)\\s*" + NUMBERS, "gi"), PRINCIPLES],
];
/** Other rules, named only where the notice cites them. */
const RULES: [RegExp, string][] = [
  [/\bs\.?\s?55L\b|\bs\.?\s?204A\b|\bVREQ\b|voluntary requirement/i, "broke a requirement placed on its permission"],
  [/\bsection 63A\b/i, "worked in a controlled role without approval"],
  [/Money Laundering Regulations/i, "broke the Money Laundering Regulations"],
  [/\bsection 20\b/i, "acted outside its permission"],
  [/\bArticle 16\b[^.]*(?:\bMAR\b|Market Abuse)/i, "did not do enough to detect and report suspected market abuse"],
  [/\bMiFIR\b|\bEMIR\b|\bSUP 17\b/i, "did not report its transactions properly"],
  [/\bCASS\b/, "did not follow the rules that protect client money"],
  [/\bCONC\b/, "broke the consumer credit rules"],
  [/\bMCOB\b/, "broke the mortgage lending rules"],
  [/\bICOBS\b/, "broke the insurance selling rules"],
  [/\bDISP\b/, "broke the complaints handling rules"],
  [/\bListing (?:Rules?|Principles?)\b|\bDTR\b|Transparency Rules?/i, "broke the rules for listed companies"],
];

/** Subjects as the FCA writes them, reworded where the original is regulator shorthand. */
const SUBJECTS: [RegExp, string][] = [
  [/^the risk of financial crime$|^financial crime$/i, "financial crime controls"],
  [/^wholesale conduct$/i, "conduct in wholesale markets"],
  [/^culture\/governance$/i, "culture and governance"],
  [/^client money\/assets$/i, "client money and assets"],
  [/^market protection$/i, "protecting the market from abuse"],
];
/** Failings the FCA states in words, as the same failing written for a reader. */
const WORDED: [RegExp, string][] = [
  [/fail\w* to act with integrity|lack of (?:honesty and )?integrity/i, "did not act with integrity"],
  [/fail\w* to be open and co-?operative/i, "was not open and co-operative with regulators"],
  [/fail\w* to (?:act with|exercise) due (?:skill|care)/i, "did not act with enough skill, care and diligence"],
  [/lack of fitness/i, "was found not fit and proper for the role"],
];
const VAGUE = /^(?:conduct|the breaches?|governance)?$/i;
/** Subjects that only repeat one of the failings above. */
const REPEATS: [RegExp, RegExp][] = [
  [/integrity/i, /integrity/],
  [/skill|care and diligence|due care/i, /skill, care/],
  [/open and co-?operative/i, /open and co-operative/],
  [/treat\w* (?:of )?customers|unfair(?:ly)?/i, /treat customers fairly/],
  [/lack of fitness|^propriety$|fitness and propriety/i, /./],
  [/transaction reporting|report transactions/i, /report its transactions/],
  [/operate in accordance with permission|voluntary requirements?/i, /permission/],
];

/** Sentences that say what did not happen, or what happens next, are not the reason. */
const NOT_THE_REASON = /\bnot (?:a case|find|found|alleg\w*|suggest\w*|a finding|been found)\b|\bno (?:findings?|evidence|suggestion|criticism)\b|\breferred\b[^.]*\b(?:Tribunal|Notice)\b|\bappeal(?:s|ed|ing)?\b|\breflect the FCA['’]s\b|\bprovisional\b|\bdiscount\b/i;
const FAILING = /\b(?:fail\w*|breach\w*|did not|lack\w*|mis\w+|without|im?n?proper\w*|inadequa\w*|insufficient\w*|deficien\w*|weakness\w*|abus\w*|manipulat\w*|fraud\w*|forg\w+|theft|stole\w*|unauthori[sz]ed|unlawful\w*|illegal\w*|insider|inside information|dishonest\w*|integrity|reckless\w*|unsuitable|unfair\w*|unclear|false\w*|exposed|risks?|convict\w*|offences?|poor\w*|conceal\w*|wrong\w*|delay\w*|late|errors?)\b/i;

const company = (name: string) => /\b(?:limited|ltd|plc|llp|lp|ag|inc|bank|company|group|partners|partnership|services|insurance|society|sa|nv|corporation|international|management|securities|capital|markets|union|trust|associates|finance|investments?|mortgages?)\b/i.test(name);
/** The breach described belongs to someone other than the party on the record. */
function anothers(cited: string, firm: string) {
  if (!company(firm) && /\b(?:the|his|her|their|its) (?:firm|company|employer|bank)['’]s?\s/i.test(cited)) return true;
  const owner = cited.match(/((?:[A-Z][\w&.-]*\s?)+)['’]s?\s+(?:[\w-]+\s+){0,2}(?:breach|fail|contravention)/)?.[1];
  if (!owner) return false;
  const words = owner.toLowerCase().split(/\s+/).filter((word) => word.length > 2 && !/^(?:the|this|final|notice|limited|ltd|plc|llp|bank|fca|authority)$/.test(word));
  return words.length > 0 && !words.some((word) => firm.toLowerCase().includes(word));
}

const lower = (text: string) => (/^[A-Z][a-z]+(?:\s+[^A-Z]|$|[-/])/.test(text) && !/^(?:[A-Z][a-z]+ ){1,3}(?:Act|Regulations?|Directive|Bank|Limited|Ltd)\b/.test(text) ? text[0].toLowerCase() + text.slice(1) : text);
export const tidy = (text: string) => text
  .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16))).replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
  .replace(/&amp;/g, "&").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();

/** Splits on sentence ends, leaving "Inc.", "No. 5" and initials alone. */
export function sentencesOf(text: string) {
  const out: string[] = [];
  for (const part of text.split(/(?<=[.!?…])\s+(?=["“(]?[A-Z0-9])/)) {
    const last = out[out.length - 1];
    if (last && /(?:\b(?:Mr|Mrs|Ms|Dr|Ltd|Inc|Corp|Co|No|St|vs?|Art|para|approx|Sr|Jr|S\.p\.A|S\.A|N\.A|L\.P|U\.S|U\.K|Conn|Mass|Calif|Fla|Ill)|\b[A-Z])\.$/.test(last)) out[out.length - 1] = last + " " + part;
    else out.push(part);
  }
  return out;
}

/** English is what a visitor can read; other languages are described by theme instead. */
export function isEnglish(text: string) {
  const words = text.toLowerCase().match(/\p{L}+/gu) ?? [];
  if (/[\u0370-\u1fff\u3040-\ud7af]/.test(text)) return false;
  const foreign = words.filter((word) => /^(?:der|die|das|har|den|mod|på|ilagt|datert|udstedt|sayılı|tebliği|md|eylem|bir|und|hat|gegen|wegen|eine[nr]?|het|een|van|voor|heeft|wegens|boete|les|des|du|une|décision|sanction?s?|de|la|el|los|por|que|del|dell[ao]|di|il|per|sulla|em|não|da|do|og|til|som|av|ved|om|vedtak|afgørelse|artikel|nº|multa|coima|ihlal|ve|się|oraz|rozhodnutí|společnost)$/.test(word)).length;
  const english = words.filter((word) => /^(?:the|and|for|of|to|in|with|was|were|by|its|on|from|not|failing|failings|failures?|breach(?:es)?|charges?|fined|penalt(?:y|ies))$/.test(word)).length;
  return !words.length || (foreign ? english > foreign : true);
}

/** Wording that gives the outcome but not the reason. */
const NO_REASON = /^(?:(?:very )?serious infringements?|regulatory breach(?:es)?|other|administrative (?:fine|penalty)|(?:civil )?(?:money|financial|monetary) penalt(?:y|ies)|decision|final|n\/a|order)?\.?$/i;

/** The FCA's one-line notes, which mostly cite rules by number. */
function fromFca(text: string, firm: string, themes: string[]): string {
  const all = sentencesOf(text.replace(/^.{0,300}?Last updated: [\d/]+(?: See all updates)?\s*/, ""))
    .filter((sentence) => !/^(?:We (?:have )?(?:imposed|issued|fined)|The FCA imposed|A financial penalty has been|Our view is|This case was referred|Penalty revised)/i.test(sentence));
  const cites = (sentence: string) => /\b(?:COB|PRIN|APER|COCON|SYSC|SUP|COBS|CONC|CASS|MCOB|ICOBS|DISP|DTR|FIT|EMIR|MiFIR|MAR|FSMA|VREQ|REC)\b|\bPrinciples? \d|Statements? of Principle|\bs(?:ection|\.)? ?\d+[A-Z]*\b|\bArticle \d+|Listing (?:Rule|Principle)|Conduct Rule|Money Laundering Regulations/i.test(sentence);
  const isNote = (sentence: string) => /^(?:This|The) (?:Final|Decision) Notice|^For |^A final notice/i.test(sentence);
  // "For failing to protect client money." needs only a subject.
  const plain = all[0]?.replace(/ (?:under|in breach of) s(?:ection|\.)?\s?\d+[^.,]*/i, "");
  if (plain && /^For /.test(plain) && !cites(plain)) return `The FCA acted against ${firm} for ${lower(plain.slice(4)).replace(/\.$/, "")}.`;
  const worded = all.filter((sentence) => !NOT_THE_REASON.test(sentence));
  const release = text.match(/^(.{10,300}?)[\s.]*Last updated:/)?.[1];
  const pending = /\breferred\b[^.]*\bTribunal\b/i.test(text) ? " The decision was referred to the Upper Tribunal, so it is not final on this record." : "";
  if (release) {
    // A press release: its opening sentences, or its headline when those only cover procedure.
    const said = worded.slice(0, 2);
    return (said.some((sentence) => FAILING.test(sentence) || /\bfor\b/.test(sentence)) ? said.join(" ") : release).replace(/([^.!?])$/, "$1.") + pending;
  }
  if (worded.length && !isNote(all[0]) && worded.slice(0, 2).some((sentence) => FAILING.test(sentence)))
    return worded.slice(0, 2).join(" ").replace(/\ban? s\.?\s?\d+[\w/]*(?: FSMA)?(?:\/\d+)? offence/gi, "an offence").replace(/ (?:FCA )?PRIN \d+/g, " its principles").replace(/([^.!?])$/, "$1.");
  const told = worded.filter((sentence) => !isNote(sentence) && !cites(sentence) && sentence.length > 40 && FAILING.test(sentence));
  if (told.length) return told.slice(0, 2).join(" ").replace(/([^.!?])$/, "$1.");
  const note = all.filter(isNote).join(" ");
  if (!note) return "";
  const [cited, ...after] = note.split(/\b(?:which (?:all )?)?(?:relat(?:ed|es|ing) to|concerning|in relation to|in respect of)\b/i);
  const rest = after.join("relating to");
  const failings: string[] = [];
  const add = (failing: string) => { if (!failings.includes(failing)) failings.push(failing); };
  if (/\bknowing/i.test(note)) add(/Listing/i.test(note) ? "was knowingly involved in breaches of the rules for listed companies" : "was knowingly involved in breaches of the rules");
  else if (/\b(?:involvement|role|part) in\b/i.test(cited)) add("was involved in a breach of the rules");
  else if (!anothers(cited, firm)) {
    let left = cited;
    for (const [pattern, meaning] of SCHEMES) left = left.replace(pattern, (_, numbers: string) => {
      for (const number of numbers.match(/\d+/g) ?? []) if (meaning[number]) add(meaning[number]);
      return " ";
    });
    // A person can be cited for failings around rules that their firm broke, so only what is cited against them counts.
    const own = company(firm) && !anothers(note, firm) ? note : cited;
    for (const [pattern, meaning] of RULES) if (pattern.test(own)) add(meaning);
  }
  // "For failing to …" and "by failing to …" already say it.
  const stated = note.match(/\b(?:for|by) ((?:failing|failings|failure|not |knowingly|making|publishing|engaging|providing|carrying)[^.]+?)(?:\.|$)/i)?.[1];
  if (stated && !cites(stated)) return `The FCA acted against ${firm} for ${stated}.`;
  // The FCA often adds the failing in words after the rule numbers.
  for (const [said, failing] of WORDED) if (said.test(rest)) add(failing);
  let subject = rest.split(/\.(?:\s|$)/)[0]
    .replace(/,?\s*\b(?:in|and) the (?:in the )?[\w\s,/&-]*?\bsectors?\b.*$/i, "").replace(/\bin (?:the )?[\w\s/&-]*?\bsectors?\b.*$/i, "")
    .replace(/\(knowingly concerned\)/gi, "").trim();
  const parts = subject.split(/,\s*(?:and\s+)?|\s+and\s+(?=(?:a |the )?(?:lack|fail|mis-|wholesale|financial crime|unfair|breach|provision|client|conflicts))/i)
    .map((part) => part.replace(/[ ,]+$/, "").trim())
    .filter((part) => part && !VAGUE.test(part) && !cites(part))
    .filter((part) => !REPEATS.some(([said, failing]) => said.test(part) && failings.some((item) => failing.test(item))))
    .filter((part) => !/^for /i.test(part))
    .map((part) => SUBJECTS.find(([pattern]) => pattern.test(part))?.[1] ?? lower(part).replace(/\s*\/\s*/g, " and "));
  subject = parts.length ? list([...new Set(parts)]) : "";
  if (!subject && !failings.length) return "";
  // Nothing beyond the rule itself: the themes say what the case was about.
  if (!subject) {
    const further = themes.filter((theme) => !failings.some((failing) => (/client (?:money|assets)/.test(theme) && /client (?:money|assets)/.test(failing)) || (/report/.test(theme) && /report/.test(failing)) || (/market abuse/.test(theme) && /market abuse/.test(failing))));
    subject = further.length ? list(further.slice(0, 2)) : "";
  }
  return [
    failings.length ? `${firm} ${list(failings.slice(0, 4))}.` : "",
    subject ? `The case concerned ${subject}.` : "",
  ].filter(Boolean).join(" ");
}

/** Themes as they read inside a sentence. */
const THEME_WORDS: Record<string, string> = {
  AML: "money laundering controls", AML_CFT: "controls against money laundering and terrorist financing", SANCTIONS: "sanctions compliance", FRAUD: "fraud", BRIBERY: "bribery and corruption",
  DISCLOSURE: "disclosure to investors or regulators", GOVERNANCE: "governance", CONTROLS: "internal controls", SYSTEMS_AND_CONTROLS: "systems and controls", SYSTEMS_CONTROLS: "systems and controls",
  CONSUMER_PROTECTION: "treatment of customers", CLIENT_PROTECTION: "protecting clients", CLIENT_MONEY: "client money", CLIENT_ASSETS: "client assets", MIS_SELLING: "mis-selling", CONFLICTS: "conflicts of interest",
  MARKET_ABUSE: "market abuse", MARKET_MANIPULATION: "market manipulation", INSIDER_TRADING: "insider dealing", INSIDER_DEALING: "insider dealing", SHORT_SELLING: "short selling", MARKET_CONDUCT: "market conduct",
  REPORTING: "regulatory reporting", ACCOUNTING: "accounting", AUDIT: "audit", BOOKS_AND_RECORDS: "record keeping", RECORD_KEEPING: "record keeping", LICENSING: "licensing", AUTHORIZATION: "authorisation", AUTHORISATION: "authorisation",
  UNREGISTERED_ACTIVITY: "acting without registration", UNREGISTERED_ADVISORY: "giving advice without registration", UNAUTHORISED_ACTIVITY: "acting without permission", PRUDENTIAL: "financial soundness", CAPITAL_LIQUIDITY: "capital and liquidity", CAPITAL: "capital",
  DATA_PROTECTION: "data protection", COMPETITION: "competition", CRYPTO: "cryptoassets", FINANCIAL_PROMOTIONS: "promotions and public statements", MISLEADING_CONDUCT: "misleading conduct", INDIVIDUAL_ACCOUNTABILITY: "individual accountability", CONDUCT: "conduct",
};
/** Labels that name a rulebook, a kind of firm or nothing, not what went wrong. */
const NOT_A_REASON = new Set(["PRINCIPLES", "OTHER", "BANKING", "BANKING_SUPERVISION", "MARKETS_SUPERVISION", "PRUDENTIAL_SUPERVISION", "MARKET_INTERMEDIARY", "INVESTMENT", "INSURANCE", "PENSIONS", "PAYMENTS", "LENDING", "CAPITAL_MARKETS", "EXCHANGE_HOUSE", "FINANCE_COMPANY", "ADVISORY", "DEPOSIT_INSURANCE", "SEBI_ORDER", "INVESTIGATION", "MAR", "EMIR", "MIFID", "CONSUMER_CREDIT", "CONDUCT", "RESEARCH_ANALYST", "BROKERAGE", "TRADING"]);
export const saysWhy = (code: string) => isThemeCategory(code) && !NOT_A_REASON.has(code);
export const themeWords = (code: string) => THEME_WORDS[code] ?? formatBreachCategory(code).replace(/\b[A-Z][a-z]+/g, (word) => word.toLowerCase());
const themesOf = (record: Told) => [...new Set((record.topics ?? []).filter(saysWhy).map(themeWords))];

/** More than one company named on the record, such as "X Limited and Y Limited". */
const several = (firm: string) => /\b(?:Limited|Ltd|plc|LLP|LP|AG|Inc|Bank)\b.*(?:,| and | & ).*\b(?:Limited|Ltd|plc|LLP|LP|AG|Inc)\b/i.test(firm.replace(/\([^)]*\)/g, ""));

/** The reason for one record, or "" when the record does not give one. */
export function reasonFor(record: Told): string {
  const firm = /^(?:unnamed|unknown|not named)\b/i.test(record.firm) ? "The firm" : record.firm;
  const themes = themesOf(record);
  const raw = tidy(record.reason ?? "").replace(/(?<![.!?])…$/, "…");
  if (record.regulator === "FCA" && raw) {
    const said = fromFca(raw, firm, themes);
    if (said) return clip(several(firm) ? said.replace(firm + " was ", firm + " were ").replace(/( and|,) was (?=not open|found|knowingly)/g, "$1 were ") : said);
  }
  const text = raw
    .replace(/^.{2,200}? fined (?:[^\s]+(?: [\d.,]+)?(?: (?:million|billion|thousand))? )?by [A-Za-z ]{2,12} for\s+/i, "")
    .replace(/^Fines? on .{2,200}?: €[\d,]+(?: in total)?\. (?=\S)/, "") // AMF: the answer already gives the name and the fine
    .replace(/^.{2,200}? was sanctioned by the ECB for ([^.]+)\..*$/i, "$1")
    .replace(/^Monetary Authority of Singapore .*?IMMEDIATE RELEASE\s*/, "").replace(/^<\s*Summary\s*>\s*/i, "")
    .replace(/\bannounced today(?: \([^)]*\))? that/g, "announced that")
    .replace(/\b(The|the) (Securities and Exchange Commission|Securities and Futures Commission \(SFC\)|Hong Kong Monetary Authority \(HKMA\)) (?:today|has(?= (?:reprimanded|fined|imposed|suspended)))\b/g, "$1 $2")
    .replace(/ \((?:Note|Notes) [^)]*\)/g, "");
  const bare = /^Settlement Notice\b|subject to OCC|by the Federal Reserve Board|^[^.]{2,200}: Financial Penalty|^AMF Enforcement Committee decision of|^DNB fine of|^(?:Final )?Order in the matter of|civil money penalty \([^)]*\) with|was sanctioned by the Banco Central|^Official FSS|recorded \d+ IVASS|OFAC civil penalty|OSC delinquent|^S\/No\b|^News types|^In the Matter of .*Matter \d|: Administrative penalty|^Administrative Fine Imposed|^FINANCIAL INDUSTRY REGULATORY AUTHORITY|^SESC Latest|^S\/N |^Fine €[\d.,]+$/i;
  const complete = sentencesOf(text).filter((sentence, index, all) => !(index === all.length - 1 && index > 0 && !/[.!?]$/.test(sentence)));
  const useful = complete.filter((sentence) => sentence.length > 12 && !/^(?:For these violations|Accordingly|As a result, .*violated|Last updated|See all updates|Status:|Highlights )/i.test(sentence));
  const said = (useful.length ? useful : complete).slice(0, 2).join(" ");
  const onlyNames = said.length < 160 && (said.startsWith(record.firm) && said.length < record.firm.length + 4 || record.firm.startsWith(said) || (said.split(" ").length > 2 && !/\b(?!limited\b)[a-z]{4,}/.test(said)));
  if (said && !onlyNames && !bare.test(raw) && !NO_REASON.test(said) && isEnglish(said)) {
    // A few words copied from a table rather than a sentence.
    if (said.length < 110 && !/[.!?…]$/.test(said) && !/\b(?:was|were|is|has|had|pays?|paid|fines?|fined|charges|charged|imposes?|failed|sent)\b/i.test(said)) return `The case concerned ${lower(said)}.`;
    const whole = clip(/[.!?…]$/.test(said) ? said : said + ".");
    // An amount and a name are not a reason, so add what the case was about.
    return themes.length && !/\b(?:for|over|fail\w*|breach\w*|violat\w*|because|relat\w*|after|contraven\w*|charg\w*|fraud\w*|insider|mis\w+ing|without|deficien\w*)\b/i.test(whole) ? `${whole} The case concerned ${list(themes.slice(0, 3))}.` : whole;
  }
  return themes.length ? `The case concerned ${list(themes.slice(0, 3))}.` : "";
}

/** Ends on a whole sentence where there is one, and on a whole word where there is not. */
function clip(text: string, limit = 420) {
  if (text.length <= limit) return text;
  const first = sentencesOf(text)[0];
  if (first.length <= limit) return first;
  return first.slice(0, limit).replace(/\s+\S*$/, "") + "…";
}

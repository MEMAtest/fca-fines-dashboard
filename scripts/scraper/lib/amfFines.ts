/**
 * Reads who was fined how much from an AMF Enforcement Committee news release.
 *
 * The releases state every party's own fine in the opening lines ("fines of €300,000 and €80,000
 * respectively on MC Finances and its director, Claudio Muskus"). Each fine belongs to one party and
 * is never added to another. When the release says several were fined and their shares cannot be
 * read with certainty, `parties` is empty and `unclear` is true: the amount is then left blank.
 */
import { finalizeAmfName } from './partyDisplayNames.js';

export interface AmfFine {
  name: string;
  amount: number;
  individual: boolean;
}

export interface AmfFines {
  parties: AmfFine[];
  /** The release says fines were imposed, but not in a way that ties each to a party. */
  unclear: boolean;
  /** The total the release itself states, if any. */
  total: number | null;
}

const MONEY = String.raw`(?:€\s?\d[\d,]*(?:\.\d+)?(?:\s(?:million|billion))?(?:\seuros?)?|\d[\d,]*(?:\.\d+)?(?:\s(?:million|billion))?\seuros?)`;
const MONEY_LIST = String.raw`${MONEY}(?:(?:,\s|\sand\s|,\sand\s)${MONEY})*`;
/** Titles in front of a person's name. */
const COURTESY = /^(?:(?:Mr|Mrs|Ms|Mme|MM)\.?|M\.)\s+/;
/** "the asset management company", "its former directors", "two of its directors,": what a party is, not its name. */
const DESCRIPTION = /^(?:and\s+)?(?:(?:the|its|his|her|their|a|an|one|two|three|four|of|both|former|then|senior|current|executive|managing|chief|asset|portfolio|management|investment|financial|services?|provider|real|estate|danish|british|dutch|american|company|compan(?:y|ies)|firm|bank|fund|advisor|adviser|director|directors|manager|managers|managements?|officer|officers|executives?|chairman|chairwoman|chair|ceo|cfo|president|cousin|at|time|facts|during|period|and|legal|representatives?|shareholders?|issuer|depositary)\b[\s,]*)+/i;
const PERSON_ROLE = /\b(?:directors?|managers?|officers?|executives?|chairman|chairwoman|ceo|cfo|president|cousin|Mr|Ms|Mrs)\b/i;

export function parseAmfMoney(text: string): number | null {
  const match = text.match(/(\d[\d,]*(?:\.\d+)?)(?:\s(million|billion))?/);
  if (!match) return null;
  const value = Number.parseFloat(match[1]!.replace(/,/g, ''));
  if (!Number.isFinite(value)) return null;
  return Math.round(value * (match[2] === 'billion' ? 1e9 : match[2] === 'million' ? 1e6 : 1) * 100) / 100;
}

const moneyIn = (text: string) => [...text.matchAll(new RegExp(MONEY, 'g'))].map((m) => parseAmfMoney(m[0])).filter((v): v is number => v !== null);

/**
 * The release itself, without the page furniture. Every AMF page ends with a list of other cases'
 * headlines ("On the same topic"), and their totals were once stored as this case's fine.
 */
export function amfReleaseText(mainText: string, title = ''): string {
  let text = mainText.replace(/\s+/g, ' ').trim();
  const start = text.lastIndexOf('Print Download');
  if (start >= 0) text = text.slice(start + 'Print Download'.length).trim();
  if (title && text.startsWith(title)) text = text.slice(title.length).trim();
  text = text.split(/\s?(?:Keywords\s|On the same topic|Subscribe to our alerts|Read more\s)/)[0]!;
  return text
    .replace(/^Please note that the French version of this press release was published on \d{1,2} \w+ \d{4}\s?\.?\s?/i, '')
    .replace(/([.])(?=[A-Z])/g, '$1 ')
    .trim();
}

function cleanName(raw: string): { name: string; individual: boolean } | null {
  let text = raw.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').replace(/^[\s,]+|[\s,.]+$/g, '');
  const role = text.match(DESCRIPTION)?.[0] ?? '';
  text = text.slice(role.length).trim();
  const individual = PERSON_ROLE.test(role) || COURTESY.test(text);
  text = text.replace(COURTESY, '').replace(/,.*$/, '').trim();
  // A name starts with a capital and never contains a figure of money or a verb of the ruling.
  if (!/^[\p{Lu}\d]/u.test(text) || text.length > 80 || /€|\beuros?\b|\b(?:imposed|fined|issued|respectively|each|who|which)\b/i.test(text)) return null;
  // Older releases hide the names behind letters ("X and its manager, A").
  if (/^[A-Z]$/.test(text)) return null;
  const name = finalizeAmfName(text).name;
  return name ? { name, individual } : null;
}

/** "Uzès Gestion and its directors, Jean-Marie Godet and Christian Maugey" → three parties. */
function readNames(list: string, count: number): Array<{ name: string; individual: boolean }> | null {
  // "its directors, A and B": the role goes with the names that follow it, not on its own.
  const marked = list.replace(/((?:\band\s+|,\s*|^)(?:(?:one|two|three|four)\s+of\s+)?(?:its|his|her|their)\s[^,€]{3,60}),\s+/g, '$1 ');
  const pieces = marked.split(/,\s+and\s+|,\s+|\s+and\s+/).map((p) => p.trim()).filter(Boolean);
  if (pieces.length !== count) return null;
  let people = false;
  const names = pieces.map((piece) => {
    const read = cleanName(piece);
    if (read?.individual) people = true;
    return read ? { ...read, individual: read.individual || people } : null;
  });
  return names.every((n) => n !== null) ? names as Array<{ name: string; individual: boolean }> : null;
}

const NAMES_END = String.raw`(?=\sfor\s|\sin\srelation|\sin\sconnection|\sas\ssuccessor|\sand\s(?:issued|banned|ordered|a\swarning)|,\s(?:each|as\swell|for|in|with|together|and\s(?:issued|banned|ordered|fines?|a\sfine))|\.\s|\.$|,?\sand\s(?:a\s)?fines?\s|,?\s(?:and\s)?${MONEY})`;

/** What a sentence says: every fine with its party, or null when a fine in it has no certain party. */
function readSentence(sentence: string): AmfFine[] | null {
  const found: AmfFine[] = [];
  let rest = sentence;
  // "fined Sogenial Immobilier, an asset management company, and its chairman, Jean-Marie Souclier, €150,000 and €30,000 respectively"
  const listed = rest.match(new RegExp(String.raw`\bfined\s(?!a\stotal)(?!€)([^€]{2,160}?),?\s(${MONEY_LIST})\srespectively`));
  if (listed) {
    const amounts = moneyIn(listed[2]!);
    const names = readNames(listed[1]!.replace(/,\s(?:an?|the)\s[^,]{3,60}(?=,)/, ''), amounts.length);
    if (!names) return null;
    names.forEach((n, i) => found.push({ ...n, amount: amounts[i]! }));
    rest = rest.replace(listed[0], ' ');
  }
  // "fined Bourse Direct €800,000 and its director, Ms Catherine Nini, €50,000"
  const fined = rest.match(new RegExp(String.raw`\bfined\s(?!a\stotal)(?!€)(.{2,90}?),?\s(${MONEY})((?:(?:,|,?\sand)\s.{2,90}?,?\s${MONEY})*)`));
  if (fined) {
    const parts = [`${fined[1]} ${fined[2]}`, ...[...fined[3]!.matchAll(new RegExp(String.raw`(?:,|,?\sand)\s(.{2,90}?),?\s(${MONEY})`, 'g'))].map((m) => `${m[1]} ${m[2]}`)];
    for (const part of parts) {
      const money = part.match(new RegExp(String.raw`(${MONEY})$`))![1]!;
      const names = readNames(part.slice(0, -money.length).trim(), 1) ?? (() => { const one = cleanName(part.slice(0, -money.length)); return one ? [one] : null; })();
      if (!names) return null;
      found.push({ ...names[0]!, amount: parseAmfMoney(money)! });
    }
    rest = rest.replace(fined[0], ' ');
  }
  // "€500,000 on A, €60,000 on B", "€300,000 and €80,000 respectively on A and its director, B", "€75,000 each on its directors, A and B"
  const pattern = new RegExp(String.raw`(${MONEY_LIST})(\s(?:respectively|each))?(?:,[^,.€]{3,60},|\sand\s(?:a|issued\sa)\s(?:warning|reprimand))?\s(?:respectively\s)?(?:on|to)\s(?:both\s)?(.+?)${NAMES_END}`, 'g');
  for (const match of rest.matchAll(pattern)) {
    const amounts = moneyIn(match[1]!);
    if (match[2]?.trim() === 'each') {
      const names = [2, 3, 4, 5, 6].map((n) => readNames(match[3]!, n)).find(Boolean);
      if (!names || amounts.length !== 1) return null;
      names.forEach((n) => found.push({ ...n, amount: amounts[0]! }));
    } else {
      const names = readNames(match[3]!, amounts.length) ?? (amounts.length === 1 ? (() => { const one = cleanName(match[3]!); return one && !/\sand\s/.test(match[3]!) ? [one] : null; })() : null);
      if (!names) return null;
      names.forEach((n, i) => found.push({ ...n, amount: amounts[i]! }));
    }
  }
  return found.length === moneyIn(sentence).length || (/\seach\s/.test(sentence) && found.length > moneyIn(sentence).length) ? found : null;
}

/** "Mr Rodriguez" → "Gilbert Rodriguez", when the release gives the first name elsewhere. */
function fullName(fine: AmfFine, release: string): string {
  if (!fine.individual || /\s/.test(fine.name)) return fine.name;
  const surname = fine.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = release.match(new RegExp(String.raw`(?<![\p{L}-])(?!(?:Mr|Ms|Mrs|Mme|The|Both)\s)(\p{Lu}[\p{Ll}]+(?:-\p{Lu}[\p{Ll}]+)?)\s${surname}(?![\p{L}-])`, 'u'));
  return match ? `${match[1]} ${fine.name}` : fine.name;
}

/** The ruling may give the bare name ("€500,000 on Frédéric Marty") and say "Mr Marty" only later. */
function calledMrOrMs(name: string, release: string): boolean {
  const surname = name.split(/\s/).pop()!.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(String.raw`\b(?:Mr|Mrs|Ms|Mme)\.?\s(?:\p{Lu}[\p{L}-]+\s){0,2}${surname}(?![\p{L}-])`, 'u').test(release);
}

const STATED_TOTAL = new RegExp(String.raw`(?:a\stotal\sof|totalling|total\sof)\s(${MONEY})`, 'i');
const SEVERAL = /\band\s(?:its|his|two|three|four|several)\b|\b(?:two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s(?:\w+\s){0,3}(?:individuals|people|persons|entities|companies|employees|traders|executives)\b|\ba\stotal\sof\b|\btotalling\b|\bdirectors\b/i;

export function readAmfFines(title: string, release: string): AmfFines {
  const total = [title, release.slice(0, 700)].map((t) => t.match(STATED_TOTAL)?.[1]).map((t) => (t ? parseAmfMoney(t) : null)).find((t) => t !== null) ?? null;
  const sentences = release.replace(/\b(Mr|Ms|Mrs|Dr|St|no)\.\s/g, '$1 ').split(/(?<=[.])\s+(?=\p{Lu})/u);
  // What the Committee ruled, not what the business handled: only sentences that impose a fine count.
  const ruling = sentences.filter((s) => new RegExp(MONEY).test(s) && /\b(?:fined|fines?|penalt(?:y|ies))\b/i.test(s) && /\b(?:imposed|fined|handed\sdown|fines?\sof|received|given|ordered)\b/i.test(s)
    && !/\b(?:Conseil d.Etat|Council of State|appeal|Board had (?:proposed|requested)|College)\b/i.test(s) && !STATED_TOTAL.test(s));
  // Some releases write the sum in words ("one million euros"), or give a second party "the same amount".
  if (ruling.length === 0) return { parties: [], unclear: total !== null || /\bfine[sd]?\b/i.test(title), total };
  if (/\bin the same amount\b/i.test(release.slice(0, 700))) return { parties: [], unclear: true, total };
  const parties: AmfFine[] = [];
  for (const sentence of ruling.slice(0, 4)) {
    const read = /\bbetween\s€|\branging\b|\bfrom\s€/.test(sentence) ? null : readSentence(sentence);
    if (!read) return { parties: [], unclear: true, total };
    for (const fine of read.map((f) => ({ ...f, name: fullName(f, release), individual: f.individual || calledMrOrMs(f.name, release) }))) {
      if (!parties.some((p) => p.name === fine.name)) parties.push(fine);
    }
  }
  const sum = parties.reduce((all, p) => all + p.amount, 0);
  const certain = parties.length > 0 && (total === null ? parties.length > 1 || !SEVERAL.test(title) : Math.abs(sum - total) < 1);
  return certain ? { parties, unclear: false, total } : { parties: [], unclear: true, total };
}

/** What the page says about one party of a shared decision: its own fine first (as it stands after any appeal), then the ruling. */
export function amfPartySummary(fine: Pick<AmfFine, 'name' | 'amount'>, lead: string): string {
  const amount = `€${fine.amount.toLocaleString('en-GB')}`;
  if (/^Unnamed individuals/.test(fine.name)) return `Fines on unnamed individuals: ${amount} in total. ${lead}`.trim();
  // "Unnamed firm (AMF-X)": the release calls it X.
  const [, who, label] = /^Unnamed (individual|firm) \(AMF(?:-(.+))?\)$/.exec(fine.name) ?? [];
  return `Fine on ${who ? `an unnamed ${who}${label ? ` (${label.replace(/-/g, ' ')})` : ''}` : fine.name}: ${amount}. ${lead}`.trim();
}

/** The opening of the release, in whole sentences. */
export function amfLead(release: string, limit = 420): string {
  const sentences = release.replace(/\b(Mr|Ms|Mrs|Dr|St|no)\.\s/g, '$1 ').split(/(?<=[.])\s+(?=\p{Lu})/u);
  let lead = sentences[0] ?? '';
  for (const next of sentences.slice(1)) {
    // A heading run into the next paragraph ("against PrologueIn October") ends the opening.
    if (lead.length + next.length + 1 > limit || /\p{Ll}{2}\p{Lu}\p{Ll}/u.test(next)) break;
    lead += ` ${next}`;
  }
  return lead;
}

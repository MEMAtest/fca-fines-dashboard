import { relationship } from "./askRelationships.js";
import { isGarbageFirmName as isGarbage } from "../utils/firmName.js";

/**
 * Finds the names on our records that a person means when they type a company.
 *
 * The same business is recorded many ways ("GOLDMAN; SACHS & CO.", "Goldman
 * Sachs & Co. LLC"), and people type short names. Matching ignores case,
 * accents, punctuation, spacing and legal endings. A misspelling is only ever
 * offered as a suggestion: it never selects a company by itself.
 */
export interface NameRow {
  /** lower(trim(name)) as the database computes it, used to select records. */
  raw: string;
  name: string;
  n: number;
}
export interface NameOption {
  label: string;
  scope: "company" | "group";
  n: number;
}
export type NameMatch =
  | (NameOption & { kind: "match" })
  | { kind: "choices"; why: "contains" | "spelling" | "broad" | "related"; options: NameOption[] }
  | { kind: "none" };

export const LEGAL_ENDINGS = new Set(
  "ltd limited plc inc incorporated llc llp lp ag sa nv bv corp corporation co company gmbh se spa sarl uab dac pty ab asa oy sab cv kg ltda limitada berhad bhd na jsc pjsc srl sas pte sicav rl".split(" "),
);
const LEADING = [
  // The formal name of the Bank of Ireland.
  ["the", "governor", "and", "company", "of", "the"],
  ["la"], ["le"], ["societe"], ["grupo", "financiero"], ["casa", "de", "bolsa"], ["the"], ["banco"], ["bank"], ["banque"], ["banca"], ["credit"], ["grupo"], ["groupe"],
];
/** Everyday names that the records do not start with. */
const COMMON_NAMES: Record<string, string[]> = {
  natwest: ["natwest", "national westminster bank"],
  rbs: ["rbs", "royal bank of scotland"],
  wise: ["wise payments", "wise europe", "wise pagos", "wise us", "wise assets", "wise nuqud", "wise plc", "transferwise"],
  facebook: ["facebook", "meta platforms"],
  meta: ["meta platforms", "facebook"],
  gsk: ["gsk", "glaxosmithkline", "glaxo smith kline"],
  jpm: ["jpmorgan"],
  jpmorgan: ["jpmorgan"],
  citi: ["citi", "citigroup", "citibank", "citicorp"],
  bofa: ["bank of america", "bofa"],
  boa: ["bank of america", "bofa"],
  db: ["deutsche bank"],
  bankofireland: ["bank of ireland"],
  coopbank: ["co operative bank"],
  marksandspencer: ["marks and spencer"],
  mands: ["marks and spencer"],
  amex: ["american express", "amex"],
  stanchart: ["standard chartered"],
  socgen: ["societe generale"],
  pwc: ["pwc", "pricewaterhousecoopers"],
  ey: ["ernst and young", "ey"],
  schwab: ["charles schwab", "schwab"],
  anz: ["anz", "australia and new zealand banking"],
  cba: ["commonwealth bank of australia"],
  lloyds: ["lloyds"],
  gs: ["goldman sachs"],
  goldman: ["goldman sachs"],
  natwestgroup: ["natwest", "national westminster bank"],
  hl: ["hargreaves lansdown"],
  aib: ["allied irish banks"],
  ptsb: ["permanent tsb"],
  bny: ["bny", "bank of new york"],
  bnymellon: ["bny", "bank of new york"],
  bbva: ["bbva", "banco bilbao vizcaya"],
  csob: ["csob", "ceskoslovenska obchodni banka"],
  rbc: ["rbc", "royal bank of canada"],
  nab: ["national australia bank"],
  smbc: ["sumitomo mitsui banking"],
  icbc: ["icbc", "industrial and commercial bank of china"],
  ccb: ["china construction bank"],
  uob: ["uob", "united overseas bank"],
  gtbank: ["guaranty trust bank"],
  sbi: ["sbi", "state bank of india"],
  // Italian and German records use "Ing." as a title for engineers.
  ing: ["ing bank", "ing groep", "ing group", "ing direct", "ing financial", "ing luxembourg", "ing belgium", "ing belgie", "ing belgique", "ing nv", "ing nederland", "ing diba", "ing bsk"],
};
const COMMON_LABELS: Record<string, string> = {
  natwest: "NatWest", rbs: "RBS", wise: "Wise", jpm: "JPM", jpmorgan: "JPMorgan", citi: "Citi", bofa: "BofA", boa: "Bank of America", db: "Deutsche Bank", bankofireland: "Bank of Ireland", coopbank: "Co-operative Bank", marksandspencer: "Marks and Spencer", mands: "Marks and Spencer", amex: "Amex", stanchart: "StanChart", socgen: "SocGen",
  pwc: "PwC", ey: "EY", schwab: "Schwab", anz: "ANZ", cba: "CBA", lloyds: "Lloyds", gs: "GS", goldman: "Goldman", natwestgroup: "NatWest Group", hl: "HL", ing: "ING",
  aib: "AIB", ptsb: "PTSB", bny: "BNY", bnymellon: "BNY Mellon", bbva: "BBVA", csob: "ČSOB", rbc: "RBC", nab: "NAB", smbc: "SMBC", icbc: "ICBC", ccb: "CCB", uob: "UOB", gtbank: "GTBank", sbi: "SBI",
};
const GENERIC = new Set("bank trust capital group finance financial insurance securities holdings partners investments".split(" "));
/** Words that describe a part of one business rather than name a different one. */
const PART_OF = new Set(`${[...GENERIC].join(" ")} banking markets management services service wealth asset assets global international private fund funds life assurance payments payment pay direct online digital trading clearing
 investors health advisors advisers advisory broker brokers brokerage crypto exchange custody credit lending mortgage mortgages leasing pensions retail commercial corporate investor investment technologies technology solutions systems card cards money
 uk us usa europe european eu ireland france germany deutschland spain espana italy italia netherlands nederland belgium luxembourg switzerland austria sweden danmark denmark norway poland polska malta cyprus asia pacific singapore
 hong australia japan china india canada mexico brasil brazil chile america american americas north south east west latin africa middle dubai london new york and de del of plc s a do`.split(/\s+/));
/** Some records hold a headline or note where the name should be. */
const HEADLINE = /^\S.* (?:upholds|upheld|dismisses|fines|bans|charges|sentences|announces|issues|proposes|sets|secures|warns|wins|confirms|publishes|launches) \S/;
const isGarbageFirmName = (name: string) => isGarbage(name) || HEADLINE.test(name) || /^\S+(?: [a-z][\p{Ll}-]*){3,}$/u.test(name);
const isBusiness = (name: string) => nameTokens(name).some((word) => GENERIC.has(word) || LEGAL_ENDINGS.has(word));
/** Drop a closing aside such as (f/k/a ...) or ("the Firm"), but keep a place such as (UK) or (China). */
const withoutAside = (value: string) =>
  value.replace(/^(.*\p{L}.*?)\(([^()]*)\)?[\s;.,]*$/su, (whole, name: string, aside: string) =>
    /["“”']|\/|formerly|trading|antes|fusion|previously|known|arbn|\d/i.test(aside) || aside.trim().split(/\s+/).length > 3 ? name : whole);
/** More separate records of names than this means the phrase is too general to answer for. */
const BROAD = 400;

export function nameTokens(value: string): string[] {
  const words = value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/ı/g, "i").replace(/ß/g, "ss").replace(/ø/g, "o").replace(/ł/g, "l").replace(/æ/g, "ae")
    .replace(/['’`´]/g, "")
    .replace(/&/g, " and ")
    .replace(/(?<![\p{L}\p{N}])(\p{L})\.\s?(?=\p{L}(?![\p{L}\p{N}]))/gu, "$1")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
  // "J P Morgan" and "J.P. Morgan" are the same name.
  const joined: string[] = [];
  let open = false;
  for (const word of words) {
    const single = /^\p{L}$/u.test(word);
    if (single && open) joined[joined.length - 1] += word;
    else joined.push(word);
    open = single;
  }
  return joined;
}

/** The part of a name that identifies it, without legal endings or bracketed asides. */
export function coreTokens(value: string): string[] {
  const tokens = nameTokens(withoutAside(value));
  if (tokens.length > 1 && tokens[0] === "the") tokens.shift();
  // "La Banque Postale" and "Banque Postale" are one bank.
  if (tokens.length > 2 && ["la", "le"].includes(tokens[0]) && ["banque", "credit", "caisse", "compagnie", "societe"].includes(tokens[1])) tokens.shift();
  let dropped = false;
  while (tokens.length > 1) {
    const last = tokens[tokens.length - 1];
    if (last === "association" && tokens[tokens.length - 2] === "national" && tokens.length > 2) tokens.pop();
    else if (!LEGAL_ENDINGS.has(last) && !(dropped && (last === "and" || last === "de"))) break;
    tokens.pop();
    dropped = true;
  }
  return tokens;
}
/** "Plc" or "National Association" marks a full legal name; a leading "the" does not. */
const hasLegalEnding = (value: string) => { const name = value.trim().replace(/^the\s+/i, ""); return coreTokens(name).length < nameTokens(name).length; };
const compactKey = (value: string) => coreTokens(value).join("");

/** Consonant outline, so a name written down as it sounded can still be suggested. */
const outline = (value: string) =>
  value.replace(/x/g, "ks").replace(/ph/g, "f").replace(/[ckgq]/g, "k").replace(/m/g, "n").replace(/z/g, "s").replace(/[dt]/g, "t")
    .replace(/[bp]/g, "p").replace(/v/g, "f").replace(/[aeiouyhw]/g, "").replace(/(.)\1+/g, "$1");

/** Edit distance counting a swap of neighbouring letters once; stops early past the limit. */
export function distance(a: string, b: string, limit: number): number {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let before: number[] = [];
  let last = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1];
      let cost = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (same ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cost = Math.min(cost, before[j - 2] + 1);
      row.push(cost);
      if (cost < best) best = cost;
    }
    if (best > limit) return limit + 1;
    before = last;
    last = row;
  }
  return last[b.length];
}

/** Which letters a word uses, to skip hopeless comparisons quickly. */
const letters = (value: string) => [...value].reduce((mask, letter) => mask | (1 << (letter.charCodeAt(0) - 97) % 26), 0);
const differing = (a: number, b: number) => {
  let bits = a ^ b, count = 0;
  for (; bits; bits &= bits - 1) count++;
  return count;
};

/** Words after a legal ending that carry on the same name instead of starting another. */
const CARRIES_ON = new Set("of as for by in at de da do del e y formerly fka nka dba aka trading successor on its and".split(" "));
/** Where a second company starts in a joint record, such as "HSBC Bank plc, and Marks and Spencer Financial Services plc". */
function jointStarts(tokens: string[]): number[] {
  const starts: number[] = [];
  for (let at = 2; at < tokens.length - 1; at++) {
    if (!LEGAL_ENDINGS.has(tokens[at - 1])) continue;
    let from = at;
    while (["and", "the"].includes(tokens[from])) from++;
    if (!tokens[from] || LEGAL_ENDINGS.has(tokens[from]) || CARRIES_ON.has(tokens[from])) continue;
    if (tokens.slice(from + 1).some((word) => LEGAL_ENDINGS.has(word))) starts.push(from);
  }
  return starts;
}

interface Entry extends NameRow { key: string }

export class NameIndex {
  private readonly entries: Entry[] = [];
  private readonly keys = new Map<string, number[]>();
  private readonly prefixes = new Map<string, number[]>();
  private readonly words = new Map<string, number[]>();
  private readonly byLength = new Map<number, { key: string; letters: number; sound: string }[]>();
  readonly size: number;

  constructor(rows: Iterable<NameRow>) {
    const add = (map: Map<string, number[]>, key: string, id: number) => {
      const ids = map.get(key);
      if (!ids) map.set(key, [id]);
      else if (ids[ids.length - 1] !== id) ids.push(id);
    };
    for (const row of rows) {
      const tokens = nameTokens(row.name);
      if (!tokens.length) continue;
      const id = this.entries.length;
      const key = compactKey(row.name);
      this.entries.push({ ...row, key });
      add(this.keys, key, id);
      const starts = [0];
      for (const lead of LEADING)
        if (lead.every((word, i) => tokens[i] === word) && tokens.length > lead.length && !["of", "for", "and", "de", "del", "do", "generale"].includes(tokens[lead.length]) && !LEGAL_ENDINGS.has(tokens[lead.length])) starts.push(lead.length);
      starts.push(...jointStarts(tokens));
      for (const start of starts) {
        let phrase = "";
        for (const token of tokens.slice(start, start + 9)) add(this.prefixes, (phrase += token), id);
      }
      for (const token of new Set(tokens)) add(this.words, token, id);
    }
    this.size = this.entries.length;
    // "Natwets" is close to NatWest, even when the records only say National Westminster Bank.
    const everyday = Object.keys(COMMON_NAMES).filter((key) => key.length > 3 && !this.prefixes.has(key) && this.prefixIds(key).length);
    for (const key of [...this.prefixes.keys(), ...everyday]) {
      const list = this.byLength.get(key.length);
      const item = { key, letters: letters(key), sound: outline(key) };
      if (list) list.push(item);
      else this.byLength.set(key.length, [item]);
    }
  }

  private distinct(ids: number[]) {
    const totals = new Map<string, number>();
    for (const id of ids) totals.set(this.entries[id].key, (totals.get(this.entries[id].key) ?? 0) + this.entries[id].n);
    return totals;
  }
  private count = (ids: number[]) => ids.reduce((sum, id) => sum + this.entries[id].n, 0);

  private prefixIds(phrase: string): number[] {
    const key = compactKey(phrase);
    const common = COMMON_NAMES[key];
    if (common) return [...new Set(common.flatMap((name) => this.prefixes.get(nameTokens(name).join("")) ?? []))];
    return this.sameSpacing(phrase, this.prefixes.get(key) ?? []);
  }
  private wholeIds = (phrase: string) => this.sameSpacing(phrase, this.keys.get(compactKey(phrase)) ?? []);
  private sameSpacing(phrase: string, ids: number[]): number[] {
    // "Metro Bank" is not "Metrobank", although "JP Morgan" is "JPMorgan".
    const tokens = coreTokens(phrase);
    if (tokens.length < 2 || !GENERIC.has(tokens[tokens.length - 1])) return ids;
    const spaced = ids.filter((id) => ` ${nameTokens(this.entries[id].name).join(" ")} `.includes(` ${tokens.join(" ")} `));
    return spaced.length ? spaced : ids;
  }

  /** The best-written form of a name, without quotes or bracketed asides. */
  private display(ids: number[]): string {
    const mixed = (name: string) => (name === name.toUpperCase() ? 0 : 1);
    const best = [...ids].map((id) => this.entries[id]).sort((a, b) => mixed(b.name) - mixed(a.name) || b.n - a.n || a.name.length - b.name.length)[0];
    return withoutAside(best.name).replace(/["“”]/g, "").replace(/;/g, ",").replace(/\s+/g, " ").replace(/[\s,]+$/, "").trim();
  }

  /** The words of a recorded name that correspond to what was typed. */
  private wording(phrase: string, ids: number[]): string {
    const target = compactKey(phrase);
    const names = [...ids].sort((a, b) => this.entries[b].n - this.entries[a].n).slice(0, 200).map((id) => this.entries[id].name);
    names.sort((a, b) => Number(a === a.toUpperCase()) - Number(b === b.toUpperCase()));
    for (const name of names) {
      const words = name.split(/\s+/);
      for (let start = 0; start < Math.min(4, words.length); start++) {
        let made = "";
        for (let end = start; end < words.length && made.length < target.length; end++) {
          made = nameTokens(words.slice(start, end + 1).join(" ")).join("");
          if (made === target) {
            const text = words.slice(start, end + 1).join(" ").replace(/["“”(),;]+/g, "").trim();
            return text === text.toUpperCase() && text.length > 4 ? titled(text) : text;
          }
        }
      }
    }
    return titled(phrase);
  }

  /** Whether a phrase begins at least one recorded name. */
  has = (phrase: string) => this.prefixIds(phrase).length > 0;
  isWholeName = (phrase: string) => this.keys.has(compactKey(phrase));
  /** Whether a possessive such as "Moody’s" is part of the recorded name. In "Gold’s Gym" the next word settles it. */
  keepsPossessive = (word: string, next = "") => this.isWholeName(word) || compactKey(word) in COMMON_NAMES || (next.length > 2 && this.startsWith([word, next]));

  /** Records to include for a chosen name: every spelling of it, or every name starting with it. */
  raws(label: string, scope: string): string[] {
    const ids = scope === "group" ? this.prefixIds(label) : this.wholeIds(label);
    const raws = [...new Set(ids.map((id) => this.entries[id].raw))];
    // J.P. Morgan SE is the German bank. A record that only says "J.P. Morgan" is about the US group.
    return scope !== "group" && /^j\.? ?p\.? ?morgan se$/i.test(label.trim()) ? raws.filter((raw) => /\bse$/.test(raw)) : raws;
  }

  private option(phrase: string): NameOption | undefined {
    const profile = relationship(phrase);
    const ids = this.prefixIds(phrase);
    if (profile) {
      const brand = phrase.trim().toLowerCase() === profile.family.brand.toLowerCase();
      return { label: profile.name, scope: brand ? "group" : "company", n: this.count(brand ? ids : this.wholeIds(profile.name)) };
    }
    if (!ids.length) return undefined;
    const whole = this.wholeIds(phrase);
    if (whole.length && hasLegalEnding(phrase)) return { label: this.display(whole), scope: "company", n: this.count(whole) };
    // A full legal name we do not hold must not become a sister company.
    if (hasLegalEnding(phrase) && !(compactKey(phrase) in COMMON_NAMES)) return undefined;
    if (this.distinct(ids).size === 1) return { label: this.display(ids), scope: "company", n: this.count(ids) };
    return { label: COMMON_LABELS[compactKey(phrase)] ?? this.wording(phrase, ids), scope: "group", n: this.count(ids) };
  }

  private listed(ids: number[], limit: number): NameOption[] {
    return [...this.distinct(ids)].sort((a, b) => b[1] - a[1]).map(([key, n]) => ({ label: this.display(this.keys.get(key)!), scope: "company" as const, n }))
      .filter(({ label }) => !isGarbageFirmName(label) && !label.includes("..") && label.length <= 140).slice(0, limit);
  }

  private *near(length: number, reach: number) {
    for (let n = length - reach; n <= length + reach; n++) yield* this.byLength.get(n) ?? [];
  }

  /** Everyday short forms such as "EY" that are never ordinary words. */
  isShortForm = (word: string) => word in COMMON_NAMES;
  /** Whether a recorded name starts with exactly these separate words. */
  startsWith = (words: string[]) => this.prefixIds(words.join(" ")).some((id) => words.every((word, at) => nameTokens(this.entries[id].name)[at] === word));
  /** How many records begin with a phrase. */
  records = (phrase: string) => this.count(this.prefixIds(phrase));
  /** A one-word name heard as two, such as "wire card" for Wirecard. */
  asOneWord(phrase: string): string | undefined {
    const joined = nameTokens(phrase).join("");
    return joined.length > 4 && this.prefixIds(joined).some((id) => nameTokens(this.entries[id].name)[0] === joined) ? joined : undefined;
  }

  /**
   * Whether a short name stands for one business. "Santander" does; "Morgan"
   * begins Morgan Stanley and Morgan Keegan, which must not be added together.
   */
  oneBusiness = (phrase: string) => this.shareInOne(phrase) >= 0.9;
  private shareInOne(phrase: string): number {
    const tokens = coreTokens(phrase);
    if (relationship(phrase) || compactKey(phrase) === "deutsche" || compactKey(phrase) in COMMON_NAMES || (tokens.length > 1 && tokens.some((token) => token.length > 2 && !PART_OF.has(token)))) return 1;
    let same = 0, all = 0;
    for (const id of this.prefixIds(phrase)) {
      const { name, n } = this.entries[id];
      const words = nameTokens(name);
      const at = words.findIndex((_, i) => tokens.every((token, j) => words[i + j] === token));
      const next = at < 0 ? undefined : words[at + tokens.length];
      all += n;
      if (at >= 0 && (!next || PART_OF.has(next) || LEGAL_ENDINGS.has(next))) same += n;
    }
    return all ? same / all : 1;
  }

  /** The different businesses that begin with a short name, such as "Morgan Stanley" for "Morgan". */
  businesses(phrase: string, limit = 8): NameOption[] {
    const tokens = coreTokens(phrase);
    const starts = new Map<string, number>();
    for (const id of this.prefixIds(phrase)) {
      const words = nameTokens(this.entries[id].name);
      const at = words.findIndex((_, i) => tokens.every((token, j) => words[i + j] === token));
      if (at < 0) continue;
      const start = words.slice(at, at + tokens.length + (["and", "of", "de"].includes(words[at + tokens.length]) ? 2 : 1)).join(" ");
      starts.set(start, (starts.get(start) ?? 0) + this.entries[id].n);
    }
    // Mostly one group, such as Aviva: offer it whole as well as in parts.
    const whole = this.shareInOne(phrase) >= 0.5 && starts.size > 1 ? this.option(phrase) : undefined;
    const seen = new Set<string>(whole ? [whole.label] : []);
    return [...(whole ? [whole] : []), ...[...starts].sort((a, b) => b[1] - a[1]).flatMap(([start]) => {
      const option = this.option(start);
      if (!option || seen.has(option.label) || option.label.includes("..") || isGarbageFirmName(option.label)) return [];
      seen.add(option.label);
      return [option];
    })].slice(0, limit);
  }

  /** A match on one or two records of a person, which a close business name may outrank. */
  rareName = (phrase: string, match: NameOption) => match.n <= 3 && !this.prefixIds(phrase).some((id) => isBusiness(this.entries[id].name));

  /** Whether one slip of the finger separates a word from the start of a recorded name. */
  nearly = (word: string) => [...this.near(word.length, 1)].some(({ key }) => distance(word, key, 1) <= 1);

  /** Close spellings of a phrase, best first. */
  suggest(phrase: string, limit = 4): NameOption[] {
    const typed = compactKey(phrase);
    if (typed.length < 4 || nameTokens(phrase).every((token) => token.length < 3 || token === "and")) return [];
    const reach = typed.length <= 5 ? 1 : typed.length <= 11 ? 2 : 3;
    const found: { key: string; score: number }[] = [];
    const sound = outline(typed);
    const typedLetters = letters(typed);
    for (const { key, letters: used, sound: heard } of this.near(typed.length, reach)) {
      if (differing(used, typedLetters) > 2 * (reach + 1)) continue;
      const d = distance(typed, key, reach + 1);
      if (d > reach + 1) continue;
      const alike = sound.length > 1 && heard === sound;
      if (!alike && d > reach) continue;
      const first = key[0] === typed[0] || (alike && "mn".includes(key[0]) && "mn".includes(typed[0]));
      if (!first && !alike) continue;
      found.push({ key, score: d - (alike ? 1 : 0) + (first ? 0 : 0.6) });
    }
    if (!found.length) return [];
    const best = Math.min(...found.map(({ score }) => score));
    const seen = new Set<string>();
    const close = found.filter(({ score }) => score < best + 1)
      .map(({ key, score }) => ({ ids: this.prefixes.get(key) ?? this.prefixIds(key), key, score }))
      // Between equally close names, a business is likelier than a person.
      .map((item) => ({ ...item, n: this.count(item.ids), score: item.score - (item.ids.slice(0, 20).some((id) => isBusiness(this.entries[id].name)) ? 0.5 : 0) }))
      .sort((a, b) => a.score - b.score || b.n - a.n)
      .flatMap(({ key, ids }) => {
        const label = this.prefixes.has(key) ? this.wording(key, ids) : key;
        const option = compactKey(label) === key ? this.option(label) : undefined;
        if (!option || option.label.includes("..") || isGarbageFirmName(option.label) || seen.has(option.label)) return [];
        seen.add(option.label);
        return [option];
      })
      .slice(0, limit);
    // A person is only worth suggesting when no business is close.
    const firms = close.filter((option) => isBusiness(option.label) || option.scope === "group" || nameTokens(option.label).length === 1);
    return firms.length ? firms : close;
  }

  /** Names that contain the phrase as whole words, but do not start with it. */
  private containing(phrase: string): number[] {
    const tokens = coreTokens(phrase);
    if (tokens.join("").length < 4) return [];
    const lists = tokens.map((token) => this.words.get(token) ?? []).sort((a, b) => a.length - b.length);
    const wanted = tokens.join(" ");
    return lists[0].filter((id) => ` ${nameTokens(this.entries[id].name).join(" ")} `.includes(` ${wanted} `));
  }

  /**
   * People are recorded under full legal names: "Crispin Odey" is Robin Crispin William Odey.
   * These are only ever offered, because two people can share a name.
   */
  people(phrase: string): NameOption[] {
    // "Example Bank’s former officer Alex Example" is a record about Alex Example.
    const person = (name: string) => name.match(/[’']s\s+former\b.*\b(?:officer|director|executive|manager|president|employee|trader|member|CEO)\s+(.+)$/i)?.[1] ?? name;
    const tokens = nameTokens(phrase);
    const surname = tokens[tokens.length - 1];
    if (tokens.length < 2 || tokens.length > 4 || surname.length < 3 || GENERIC.has(surname) || LEGAL_ENDINGS.has(surname)) return [];
    const family = (this.words.get(surname) ?? []).map((id) => ({ id, words: nameTokens(person(this.entries[id].name)) }))
      .filter(({ id, words }) => words.length > 1 && words.length <= 6 && (words[words.length - 1] === surname || words[0] === surname) && !isBusiness(person(this.entries[id].name)) && !isGarbageFirmName(this.entries[id].name));
    const full = family.filter(({ words }) => tokens.every((token) => words.includes(token)));
    // "Jes Staley" is James: the surname has to be a rare one, and the initial has to agree.
    const alike = full.length || this.distinct(family.map(({ id }) => id)).size > 4 ? full : family.filter(({ words }) => words.some((word) => word !== surname && word[0] === tokens[0][0]));
    return this.listed(alike.map(({ id }) => id), 4);
  }

  resolve(typed: string): NameMatch {
    const phrase = ["deutsche", "db"].includes(compactKey(typed)) ? "Deutsche Bank" : typed;
    if (hasLegalEnding(phrase) && !this.isWholeName(phrase) && !relationship(phrase) && !(compactKey(phrase) in COMMON_NAMES)) {
      const near = this.listed(this.prefixIds(phrase), 6);
      if (near.length) return { kind: "choices", why: "related", options: near };
    }
    const option = this.option(phrase);
    if (option) {
      const ids = this.prefixIds(phrase);
      if (option.scope === "group" && !relationship(phrase) && ids.length > BROAD) return { kind: "choices", why: "broad", options: this.listed(ids, 6) };
      return { kind: "match", ...option };
    }
    const inside = this.containing(phrase);
    if (inside.length && inside.length <= BROAD) {
      const options = this.listed(inside, 6);
      if (options.length === 1 && this.distinct(inside).size === 1 && coreTokens(phrase).length > 1) return { kind: "match", ...options[0] };
      if (options.length) return { kind: "choices", why: "contains", options };
    }
    const people = this.people(phrase);
    if (people.length) return { kind: "choices", why: "related", options: people };
    const options = this.suggest(phrase);
    return options.length ? { kind: "choices", why: "spelling", options } : { kind: "none" };
  }
}

const titled = (text: string) =>
  text.toLowerCase().replace(/(^|[\s&-])(\p{L})/gu, (_, gap, letter) => gap + letter.toUpperCase()).replace(/\b(Of|And|De|Do|The)\b/g, (word) => word.toLowerCase()).replace(/^\p{L}/u, (letter) => letter.toUpperCase());

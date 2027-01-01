/** Reads the four official sanctions lists and counts the names linked to each country. */
import { resolveCountry } from "../../../src/data/countries.js";
import type { NameCounts, NameList, NameListId } from "../../../src/data/sanctionedNames.js";

/** Spellings our country list does not know, from the published files. */
const NAMES: Readonly<Record<string, string>> = {
  "bahamas, the": "BS", burma: "MM", "congo, democratic republic of the": "CD", "congo, republic of the": "CG",
  "congo (democratic republic)": "CD", congo: "CG", "cote d ivoire": "CI", dprk: "KP", "korea, north": "KP", "korea, south": "KR",
  "gambia, the": "GM", "the gambia": "GM", "man, isle of": "IM", "north macedonia, the republic of": "MK", "republic of palau": "PW",
  "saint kitts and nevis": "KN", "st kitts and nevis": "KN", "st kitts & nevis": "KN", "st. kitts & nevis": "KN", "st. kitts and nevis": "KN",
  "st lucia": "LC", "st vincent": "VC", "st. vincent and grenadines": "VC", "st. vincent and the grenadines": "VC",
  "sao tome & principe": "ST", "antigua & barbuda": "AG", "virgin islands, british": "VG", "china, hong kong special administrative region": "HK",
  "botswana false": "BW", "mozambique (false)": "MZ", "region: iran": "IR", "region: russia": "RU",
  palestinian: "PS", "state of palestine": "PS", "occupied palestinian territories": "PS", "west bank": "PS",
  "region: gaza": "PS", "region: north gaza": "PS", "region: northern gaza": "PS", "region: west bank": "PS",
  "region: northern mali": "ML", "iran (islamic republic of)": "IR", "united republic of tanzania": "TZ", kiribati: "KI", tuvalu: "TV",
  "micronesia (federated states of)": "FM", "micronesia, federated states of": "FM", "federated states of micronesia": "FM",
  "puerto rico": "PR", "sint maarten": "SX",
};
/** Values that name no single country, so they are left out on purpose. */
const NOT_A_COUNTRY = /^(|na|00|unknown|none identified|former soviet union|region: .*|an|cs)$/i;

const decode = (value: string) => value.replace(/&amp;/g, "&").replace(/&apos;|&#39;/g, "'").trim();

export interface ReadNames extends Omit<NameList, "readAt"> { unknown: string[] }

class Tally {
  countries: Record<string, NameCounts> = {};
  unknown = new Set<string>();
  records = 0;
  add(kind: 0 | 1 | 2, places: Iterable<string>) {
    this.records += 1;
    const codes = new Set<string>();
    for (const raw of places) {
      const place = decode(raw);
      if (NOT_A_COUNTRY.test(place)) continue;
      const code = NAMES[place.toLowerCase()] ?? resolveCountry(place)?.iso2 ?? (/^[A-Z]{2}$/.test(place) ? place : undefined);
      if (code) codes.add(code);
      else this.unknown.add(place);
    }
    for (const code of codes) (this.countries[code] ??= [0, 0, 0])[kind] += 1;
  }
}

const blocks = (xml: string, tag: string) => xml.match(new RegExp(`<${tag}(?: [^>]*)?>[\\s\\S]*?</${tag}>`, "g")) ?? [];
const values = (xml: string, tag: string) => [...xml.matchAll(new RegExp(`<${tag}>([^<]*)</${tag}>`, "g"))].map((match) => match[1]);
const day = (year: string, month: string, date: string) => `${year}-${month.padStart(2, "0")}-${date.padStart(2, "0")}`;

function published(id: NameListId, xml: string): string {
  const head = xml.slice(0, 5000);
  const iso = id === "un" ? /dateGenerated="(\d{4})-(\d\d)-(\d\d)/.exec(head) : id === "eu" ? /generationDate="(\d{4})-(\d\d)-(\d\d)/.exec(head) : null;
  if (iso) return day(iso[1], iso[2], iso[3]);
  const uk = id === "uk" ? /<DateGenerated>(\d\d?)\/(\d\d?)\/(\d{4})/.exec(head) : null;
  if (uk) return day(uk[3], uk[2], uk[1]);
  const us = id === "us" ? /<Publish_Date>(\d\d?)\/(\d\d?)\/(\d{4})/.exec(head) : null;
  if (us) return day(us[3], us[1], us[2]);
  throw new Error(`The ${id.toUpperCase()} list carries no date we can read`);
}

const READERS: Record<NameListId, (xml: string, tally: Tally) => void> = {
  un(xml, tally) {
    for (const [tag, kind] of [["INDIVIDUAL", 0], ["ENTITY", 1]] as const) {
      for (const record of blocks(xml, tag)) {
        tally.add(kind, [...blocks(record, "NATIONALITY").flatMap((item) => values(item, "VALUE")), ...blocks(record, `${tag}_ADDRESS`).flatMap((item) => values(item, "COUNTRY"))]);
      }
    }
  },
  uk(xml, tally) {
    for (const record of blocks(xml, "Designation")) {
      const kind = values(record, "IndividualEntityShip")[0];
      tally.add(kind === "Individual" ? 0 : kind === "Ship" ? 2 : 1, ["Nationality", "AddressCountry", "CurrentBelievedFlagOfShip"].flatMap((tag) => values(record, tag)));
    }
  },
  eu(xml, tally) {
    for (const record of blocks(xml, "sanctionEntity")) {
      tally.add(/<subjectType code="person"/.test(record) ? 0 : 1,
        [...record.matchAll(/<(?:citizenship|address) [^>]*countryIso2Code="([^"]*)"/g)].map((match) => match[1]));
    }
  },
  us(xml, tally) {
    for (const record of blocks(xml, "sdnEntry")) {
      const kind = values(record, "sdnType")[0];
      tally.add(kind === "Individual" ? 0 : kind === "Entity" ? 1 : 2, [...values(record, "country"), ...values(record, "vesselFlag")]);
    }
  },
};

/** Well under today's length, and well over what a cut-off or empty file would hold. */
export const FEWEST_RECORDS: Readonly<Record<NameListId, number>> = { un: 500, uk: 3500, eu: 4000, us: 10_000 };

export function readNames(id: NameListId, xml: string, fewest = FEWEST_RECORDS[id]): ReadNames {
  const tally = new Tally();
  READERS[id](xml, tally);
  if (tally.records < fewest) throw new Error(`Only ${tally.records} records in the ${id.toUpperCase()} list; expected at least ${fewest}`);
  return { id, publishedAt: published(id, xml), records: tally.records, countries: tally.countries, unknown: [...tally.unknown].sort() };
}

/** A list that suddenly shrinks by a quarter is more likely a bad file than a quarter of the world coming off sanctions. */
export const shrankTooMuch = (now: number, before: number | null) => before !== null && now < before * 0.75;

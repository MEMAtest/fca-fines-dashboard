/**
 * Places a reader may look for that have no rating of their own, so each gets an
 * honest answer instead of "not found". Never add a rated jurisdiction here.
 *
 *   territory        covered under the rating of the state it belongs to
 *   outside-control  not rated: disputed, or outside the recognised government's
 *                    control, so the related country's rating does not describe it
 *   no-population    nobody lives there permanently: a search answer, no page
 */
import { getCountryByIso2 } from "./countries.js";
import { nameInSentence, capital } from "./nameInSentence.js";

export type CoveredKind = "territory" | "outside-control" | "no-population";

export interface CoveredPlace {
  slug: string;
  name: string;
  /** Null where ISO 3166-1 gives the place no code of its own. */
  iso2: string | null;
  kind: CoveredKind;
  /** The state whose rating covers a territory, or the country a disputed area relates to. */
  related: string | null;
  /** What a territory is, as it follows "It is". */
  what?: string;
  /** The only facts we state about a place outside a government's control. */
  facts?: string;
  aliases: string[];
  /** "the Faroe Islands ... they are". */
  the?: boolean;
  plural?: boolean;
  /** The shape's name in world-countries-110m.json, where the map draws one. */
  mapName?: string;
}

type Extra = Pick<CoveredPlace, "the" | "plural" | "mapName">;

const territory = (slug: string, name: string, iso2: string, related: string, what: string, aliases: string[] = [], extra: Extra = {}): CoveredPlace =>
  ({ slug, name, iso2, kind: "territory", related, what, aliases, ...extra });
const outside = (slug: string, name: string, iso2: string | null, related: string, facts: string, aliases: string[], extra: Extra = {}): CoveredPlace =>
  ({ slug, name, iso2, kind: "outside-control", related, facts, aliases, ...extra });
const empty = (slug: string, name: string, iso2: string, aliases: string[] = [], extra: Extra = {}): CoveredPlace =>
  ({ slug, name, iso2, kind: "no-population", related: null, aliases, ...extra });

const BREAKAWAY_GEORGIA = "A breakaway region of Georgia outside the control of the Georgian government. Most countries treat it as part of Georgia.";
const ISLANDS = { the: true, plural: true } as const;

export const COVERED_PLACES: readonly CoveredPlace[] = [
  territory("greenland", "Greenland", "GL", "DK", "a self-governing territory in the Kingdom of Denmark", ["Kalaallit Nunaat"], { mapName: "Greenland" }),
  territory("faroe-islands", "Faroe Islands", "FO", "DK", "a self-governing territory in the Kingdom of Denmark", ["Faroes"], ISLANDS),
  territory("french-guiana", "French Guiana", "GF", "FR", "a French overseas department", ["Guyane"]),
  territory("guadeloupe", "Guadeloupe", "GP", "FR", "a French overseas department"),
  territory("martinique", "Martinique", "MQ", "FR", "a French overseas department"),
  territory("reunion", "Réunion", "RE", "FR", "a French overseas department", ["Reunion", "La Réunion"]),
  territory("mayotte", "Mayotte", "YT", "FR", "a French overseas department"),
  territory("saint-barthelemy", "Saint Barthélemy", "BL", "FR", "a French overseas collectivity", ["St Barts", "Saint Barthelemy", "St Barths"]),
  territory("saint-martin", "Saint Martin (French part)", "MF", "FR", "a French overseas collectivity", ["St Martin", "Saint Martin"]),
  territory("saint-pierre-and-miquelon", "Saint Pierre and Miquelon", "PM", "FR", "a French overseas collectivity"),
  territory("new-caledonia", "New Caledonia", "NC", "FR", "a French special collectivity", ["Nouvelle-Calédonie"], { mapName: "New Caledonia" }),
  territory("french-polynesia", "French Polynesia", "PF", "FR", "a French overseas collectivity", ["Tahiti"]),
  territory("wallis-and-futuna", "Wallis and Futuna", "WF", "FR", "a French overseas collectivity"),
  territory("caribbean-netherlands", "Bonaire, Sint Eustatius and Saba", "BQ", "NL", "special municipalities of the Netherlands", ["Bonaire", "Sint Eustatius", "Saba", "Statia", "BES islands", "Caribbean Netherlands"], { plural: true }),
  territory("falkland-islands", "Falkland Islands", "FK", "GB", "a British Overseas Territory", ["Falklands", "Islas Malvinas", "Malvinas"], { ...ISLANDS, mapName: "Falkland Is." }),
  territory("saint-helena", "Saint Helena, Ascension and Tristan da Cunha", "SH", "GB", "a British Overseas Territory", ["St Helena", "Saint Helena", "Ascension Island", "Tristan da Cunha"]),
  territory("pitcairn", "Pitcairn Islands", "PN", "GB", "a British Overseas Territory", ["Pitcairn"], ISLANDS),
  territory("norfolk-island", "Norfolk Island", "NF", "AU", "an Australian external territory"),
  territory("christmas-island", "Christmas Island", "CX", "AU", "an Australian external territory"),
  territory("cocos-keeling-islands", "Cocos (Keeling) Islands", "CC", "AU", "an Australian external territory", ["Cocos Islands", "Keeling Islands"], ISLANDS),
  territory("tokelau", "Tokelau", "TK", "NZ", "a territory of New Zealand"),
  territory("svalbard-and-jan-mayen", "Svalbard and Jan Mayen", "SJ", "NO", "part of Norway", ["Svalbard", "Spitsbergen", "Jan Mayen"], { plural: true }),
  territory("aland-islands", "Åland Islands", "AX", "FI", "an autonomous region of Finland", ["Aland", "Åland"], ISLANDS),
  territory("northern-mariana-islands", "Northern Mariana Islands", "MP", "US", "a US commonwealth", ["Saipan", "CNMI"], ISLANDS),

  outside("western-sahara", "Western Sahara", "EH", "MA",
    "Its status is disputed. It is on the United Nations list of non-self-governing territories. Most of it is administered by Morocco.",
    ["Sahrawi Arab Democratic Republic", "SADR", "Sahara Occidental"], { mapName: "W. Sahara" }),
  outside("northern-cyprus", "Northern Cyprus", null, "CY",
    "The northern part of Cyprus is not under the control of the Government of Cyprus. Only Türkiye recognises the administration there. EU law is suspended in the area, and assessments of Cyprus do not cover it.",
    ["TRNC", "Turkish Republic of Northern Cyprus", "North Cyprus", "KKTC"], { mapName: "N. Cyprus" }),
  outside("crimea", "Crimea and the occupied regions of Ukraine", null, "UA",
    "Crimea, Sevastopol and parts of the Donetsk, Luhansk, Kherson and Zaporizhzhia regions are part of Ukraine and are occupied by Russia. Ukraine's rating does not describe them. Separate sanctions apply to these regions.",
    ["Crimea", "Sevastopol", "Donetsk", "Luhansk", "Donbas", "DNR", "LNR", "DPR", "LPR", "Kherson", "Zaporizhzhia"], { plural: true }),
  outside("somaliland", "Somaliland", null, "SO",
    "Somaliland declared independence from Somalia in 1991 and runs its own administration. It is not a member of the United Nations and is not widely recognised.",
    ["Republic of Somaliland"], { mapName: "Somaliland" }),
  outside("transnistria", "Transnistria", null, "MD",
    "A breakaway region of Moldova outside the control of the Moldovan government. No United Nations member state recognises it.",
    ["Transdniestria", "Pridnestrovie", "PMR"]),
  outside("abkhazia", "Abkhazia", null, "GE", BREAKAWAY_GEORGIA, ["Apsny"]),
  outside("south-ossetia", "South Ossetia", null, "GE", BREAKAWAY_GEORGIA, ["Tskhinvali region"]),

  empty("antarctica", "Antarctica", "AQ", [], { mapName: "Antarctica" }),
  empty("bouvet-island", "Bouvet Island", "BV"),
  empty("heard-island-and-mcdonald-islands", "Heard Island and McDonald Islands", "HM"),
  empty("south-georgia-and-the-south-sandwich-islands", "South Georgia and the South Sandwich Islands", "GS", ["South Georgia"]),
  empty("french-southern-territories", "French Southern Territories", "TF", ["French Southern and Antarctic Lands", "Kerguelen"], { mapName: "Fr. S. Antarctic Lands" }),
  empty("british-indian-ocean-territory", "British Indian Ocean Territory", "IO", ["Chagos", "Diego Garcia"]),
  empty("us-minor-outlying-islands", "United States Minor Outlying Islands", "UM", ["US Minor Outlying Islands"]),
];

export const NO_POPULATION_ANSWER = "No permanent population. Not rated.";

const fold = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase()
  .replace(/[.,'’()]/g, "").replace(/\s+/g, " ");

const BY_SLUG = new Map(COVERED_PLACES.map((place) => [place.slug, place]));

/** A place with a page of its own. Places where nobody lives have none. */
export function getCoveredPage(slug: string): CoveredPlace | undefined {
  const place = BY_SLUG.get(slug.toLowerCase());
  return place && place.kind !== "no-population" ? place : undefined;
}

export const coveredPages = () => COVERED_PLACES.filter((place) => place.kind !== "no-population");
export const coveredPath = (place: CoveredPlace) => `/countries/${place.slug}`;

export const coveredPlaceByMapName = (name: string) => COVERED_PLACES.find((place) => place.mapName === name);

export const relatedName = (place: CoveredPlace) => (place.related ? getCountryByIso2(place.related)!.name : "");

/** Shown beside the name wherever a reader searches. */
export function coveredLabel(place: CoveredPlace): string {
  return place.kind === "territory" ? `Covered under ${nameInSentence(relatedName(place))}` : "Not rated";
}

/** Places matching a name, another name or a code, best first. 0 is exact, 1 starts with, 2 contains. */
export function matchCoveredPlaces(raw: string): Array<{ place: CoveredPlace; rank: number }> {
  const query = fold(raw);
  if (!query) return [];
  return COVERED_PLACES.flatMap((place) => {
    const names = [place.name, ...place.aliases].map(fold);
    const exact = names.includes(query) || place.iso2?.toLowerCase() === query;
    const starts = names.some((name) => name.startsWith(query));
    // Very short queries inside a name match almost anything.
    const includes = query.length > 2 && names.some((name) => name.includes(query));
    return exact || starts || includes ? [{ place, rank: exact ? 0 : starts ? 1 : 2 }] : [];
  }).sort((a, b) => a.rank - b.rank || a.place.name.localeCompare(b.place.name));
}

/** The place a typed or pasted name means exactly, if it is one of these. */
export const findCoveredPlace = (name: string): CoveredPlace | undefined => {
  const first = matchCoveredPlaces(name)[0];
  return first?.rank === 0 ? first.place : undefined;
};

export interface CoveredPageCopy {
  title: string;
  description: string;
  /** "Covered under Denmark's rating" or "Not rated". */
  status: string;
  paragraphs: string[];
  linkLabel: string;
}

const named = (place: CoveredPlace) => (place.the ? `the ${place.name}` : place.name);

/** The words on a covered place's page, shared by the live page and the prerendered one. */
export function coveredPageCopy(place: CoveredPlace): CoveredPageCopy {
  const parent = nameInSentence(relatedName(place));
  if (place.kind === "territory") {
    const own = `${place.plural ? "they have" : "it has"} no anti-money-laundering assessment of ${place.plural ? "their" : "its"} own`;
    return {
      title: `${place.name}: covered under ${parent}'s rating | RegActions`,
      description: `RegActions does not rate ${named(place)} separately. ${capital(place.plural ? "they are" : "it is")} ${place.what}. See ${parent}'s rating and what to check.`,
      status: `Covered under ${parent}'s rating`,
      paragraphs: [
        `We do not rate ${named(place)} separately. ${place.plural ? "They are" : "It is"} ${place.what}, and ${own}. Start from ${parent}'s rating, then check the facts of your own case: where the customer really lives or trades, where the money moves, and who the owners are.`,
      ],
      linkLabel: `See ${parent}'s rating`,
    };
  }
  const it = place.plural ? "them" : "it";
  return {
    title: `${place.name}: not rated | RegActions`,
    description: `RegActions does not rate ${place.name}. No assessment or World Bank figures exist for ${it}, and ${parent}'s rating does not describe ${it}.`,
    status: "Not rated",
    paragraphs: [
      place.facts!,
      `We do not rate ${it}. No anti-money-laundering assessment or World Bank figures exist for ${it}, and ${parent}'s rating does not describe ${it}. Treat any link to ${it} with extra care: find out who controls the counterparty and the payment route, and screen everyone involved against sanctions lists.`,
    ],
    // Western Sahara is disputed, so it is not described as part of Morocco.
    linkLabel: place.slug === "western-sahara" ? `For ${parent}, see its rating` : `For the rest of ${parent}, see its rating`,
  };
}

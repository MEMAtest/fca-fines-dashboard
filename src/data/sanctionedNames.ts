/**
 * How many people, organisations and ships on each official sanctions list are
 * linked to a country. A record counts once for each country it names as a
 * nationality, an address or a ship's flag. Place of birth does not count.
 *
 * It is a count, not a verdict: the four lists overlap, so their totals must
 * never be added together, and it never changes a score.
 */
export type NameListId = "un" | "uk" | "eu" | "us";

export const NAME_LISTS: Readonly<Record<NameListId, { label: string; name: string; page: string }>> = {
  un: { label: "UN", name: "UN Security Council list", page: "https://main.un.org/securitycouncil/en/content/un-sc-consolidated-list" },
  uk: { label: "UK", name: "UK Sanctions List", page: "https://www.gov.uk/government/publications/the-uk-sanctions-list" },
  eu: { label: "EU", name: "EU financial sanctions list", page: "https://data.europa.eu/data/datasets/consolidated-list-of-persons-groups-and-entities-subject-to-eu-financial-sanctions" },
  us: { label: "US", name: "US Treasury (OFAC) SDN list", page: "https://sanctionslist.ofac.treas.gov/Home/SdnList" },
};
export const NAME_LIST_IDS = Object.keys(NAME_LISTS) as NameListId[];

/** People, organisations, ships and aircraft. */
export type NameCounts = [people: number, organisations: number, craft: number];

export interface NameList {
  id: NameListId;
  /** Date the authority put on the list we read. */
  publishedAt: string;
  readAt: string;
  records: number;
  countries: Record<string, NameCounts>;
}

export const nameTotal = (counts: NameCounts | undefined) => (counts ?? []).reduce((sum, count) => sum + count, 0);

/** The highest count on any one list. Used for the map, because adding overlapping lists would count people twice. */
export const mostOnOneList = (lists: readonly NameList[], iso2: string) =>
  lists.reduce((most, list) => Math.max(most, nameTotal(list.countries[iso2])), 0);

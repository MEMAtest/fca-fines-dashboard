/** What the world map can show instead of the score: who is on which official list. */
import type { CountryIndexEntry } from "../../data/countryView.js";
import { EU_HIGH_RISK_LIST, EU_HIGH_RISK_PENDING } from "../../data/euHighRiskList.js";
import { EU_TAX_COMMITMENTS, isEuTaxListed } from "../../data/euTaxList.js";
import { FRENCH_TAX_LIST } from "../../data/frenchTaxList.js";
import { mostOnOneList, type NameList } from "../../data/sanctionedNames.js";
import { US_DRUG_LIST, US_TERRORISM_LIST } from "../../data/usCountryLists.js";

export const LAYERS = [
  { id: "score", label: "Risk score" },
  { id: "fatf", label: "FATF lists" },
  { id: "eu-high-risk", label: "EU high-risk" },
  { id: "tax", label: "Tax blacklists" },
  { id: "sanctions", label: "Country sanctions" },
  { id: "us-drugs", label: "US drug list" },
  { id: "us-terrorism", label: "US terrorism list" },
  { id: "names", label: "Sanctioned names" },
] as const;
export type LayerId = (typeof LAYERS)[number]["id"];
export const readLayer = (value: string | null): LayerId => LAYERS.find((layer) => layer.id === value)?.id ?? "score";

export interface LayerGroup { label: string; colour: string; codes: readonly string[] }
export interface MapLayer {
  id: LayerId;
  /** Heading for the places under the map. */
  title: string;
  about: string;
  groups: LayerGroup[];
  /** How many are on it. Left out when some groups are only being watched or about to join. */
  total?: number;
  /** What to call every other place. */
  rest: string;
}

/** Checked against each other for colour-blind readers. The legend and the list under the map carry the same facts in words. */
const RED = "#a3263a";
const AMBER = "#d98a1f";
const BLUE = "#2f6fb0";
const TEAL = "#2f9f86";
/** One hue, light to dark, for the counts. */
const STEPS = ["#b9d3ea", "#7faad3", "#3f78b3", "#173f70"];

const MIXED: readonly LayerId[] = ["eu-high-risk", "tax", "names"];

export function buildLayer(id: LayerId, index: readonly CountryIndexEntry[], names: readonly NameList[] = []): MapLayer | null {
  const layer = describe(id, [...index].sort((a, b) => a.country.name.localeCompare(b.country.name)), names);
  return layer && !MIXED.includes(id) ? { ...layer, total: membersOf(layer).length } : layer;
}

function describe(id: LayerId, index: readonly CountryIndexEntry[], names: readonly NameList[]): MapLayer | null {
  const codes = index.map((entry) => entry.country.iso2);
  const where = (test: (entry: CountryIndexEntry) => boolean) => index.filter(test).map((entry) => entry.country.iso2);
  switch (id) {
    case "score":
      return null;
    case "fatf":
      return {
        id, title: "On a FATF list", rest: "Not on a FATF list",
        about: "Countries FATF says have weak controls against money laundering and terrorist financing.",
        groups: [
          { label: "Black list", colour: RED, codes: where((entry) => entry.fatf?.listing === "call-for-action") },
          { label: "Grey list", colour: AMBER, codes: where((entry) => entry.fatf?.listing === "increased-monitoring") },
        ],
      };
    case "eu-high-risk": {
      const leaving: readonly string[] = EU_HIGH_RISK_PENDING.removed;
      const joining: readonly string[] = EU_HIGH_RISK_PENDING.added;
      return {
        id, title: "EU high-risk list", rest: "Not on the EU high-risk list",
        about: "The European Commission’s list of countries with weak money laundering controls, with changes agreed but not yet in force.",
        groups: [
          { label: "On the list", colour: RED, codes: codes.filter((code) => code in EU_HIGH_RISK_LIST && !leaving.includes(code)) },
          { label: "On the list, coming off", colour: AMBER, codes: codes.filter((code) => code in EU_HIGH_RISK_LIST && leaving.includes(code)) },
          { label: "Going on", colour: BLUE, codes: codes.filter((code) => !(code in EU_HIGH_RISK_LIST) && joining.includes(code)) },
        ].filter((group) => group.codes.length),
      };
    }
    case "tax": {
      const french = (code: string) => FRENCH_TAX_LIST.listed.includes(code);
      return {
        id, title: "EU and French tax lists", rest: "On neither tax list",
        about: "Places the EU or France says do not cooperate on tax. The EU watch list is for places still making changes they promised.",
        groups: [
          { label: "EU and French blacklists", colour: RED, codes: codes.filter((code) => isEuTaxListed(code) && french(code)) },
          { label: "EU blacklist only", colour: AMBER, codes: codes.filter((code) => isEuTaxListed(code) && !french(code)) },
          { label: "French blacklist only", colour: BLUE, codes: codes.filter((code) => !isEuTaxListed(code) && french(code)) },
          { label: "EU watch list only", colour: TEAL, codes: codes.filter((code) => !isEuTaxListed(code) && !french(code) && EU_TAX_COMMITMENTS.has(code)) },
        ].filter((group) => group.codes.length),
      };
    }
    case "sanctions":
      return {
        id, title: "Under country sanctions", rest: "No country sanctions",
        about: "Sanctions the UN, UK, EU or US aim at the country itself. People and firms can be sanctioned anywhere, so always screen names. Ukraine is not coloured, but its occupied regions are under UK, EU and US bans.",
        groups: [
          { label: "Comprehensive", colour: RED, codes: where((entry) => entry.sanctionsGroup === "comprehensive") },
          { label: "Sectoral", colour: AMBER, codes: where((entry) => entry.sanctionsGroup === "sectoral") },
          { label: "Arms embargo only", colour: TEAL, codes: where((entry) => entry.sanctionsGroup === "arms-embargo") },
          { label: "Targeted", colour: BLUE, codes: where((entry) => entry.sanctionsGroup === "targeted") },
        ].filter((group) => group.codes.length),
      };
    case "us-drugs": {
      const failed: readonly string[] = US_DRUG_LIST.failed;
      return {
        id, title: "On the US drug list", rest: "Not on the US drug list",
        about: "Where the US says illegal drugs are produced or pass through on a large scale. Being listed is not in itself a criticism of the government.",
        groups: [
          { label: "Listed, and failed commitments", colour: RED, codes: codes.filter((code) => failed.includes(code)) },
          { label: "Listed", colour: AMBER, codes: codes.filter((code) => (US_DRUG_LIST.listed as readonly string[]).includes(code) && !failed.includes(code)) },
        ],
      };
    }
    case "us-terrorism":
      return {
        id, title: "US State Sponsors of Terrorism", rest: "Not on the US terrorism list",
        about: "Countries the US says have repeatedly supported acts of international terrorism.",
        groups: [{ label: "Listed", colour: RED, codes: codes.filter((code) => code in US_TERRORISM_LIST.listed) }],
      };
    case "names": {
      const most = codes.map((code) => [code, mostOnOneList(names, code)] as const).sort((a, b) => b[1] - a[1]);
      const between = (low: number, high: number) => most.filter(([, count]) => count >= low && count <= high).map(([code]) => code);
      return {
        id, title: "Most sanctioned names", rest: "No names",
        about: "People, organisations and ships linked to each place by nationality, address or flag, on whichever UN, UK, EU or US list has the most. A count, not a verdict on the country.",
        groups: [
          { label: "1,000 or more", colour: STEPS[3], codes: between(1000, Infinity) },
          { label: "100 to 999", colour: STEPS[2], codes: between(100, 999) },
          { label: "10 to 99", colour: STEPS[1], codes: between(10, 99) },
          { label: "1 to 9", colour: STEPS[0], codes: between(1, 9) },
        ],
      };
    }
  }
}

export const membersOf = (layer: MapLayer) => layer.groups.flatMap((group) => group.codes.map((code) => ({ code, group })));

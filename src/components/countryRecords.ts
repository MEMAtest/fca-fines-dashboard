import type { CountryInfo, CountryRegulatorInfo } from "../data/countryRegulatorMapping.js";
import type { FiguresByCode, FiguresState, RegulatorFigures } from "../hooks/useRegulatorFigures.js";

export interface RegulatorLine {
  regulator: CountryRegulatorInfo;
  /** Missing while loading, or if the figures could not be read. */
  figures?: RegulatorFigures;
}

const REGIONS: Record<string, string> = {
  UK: "Europe",
  APAC: "Asia-Pacific",
  MENA: "Middle East and North Africa",
  Offshore: "Offshore centre",
};
const SHORT_NAMES: Record<string, string> = { US: "US", GB: "UK", AE: "UAE", EU: "EU" };

export const regionName = (region: string) => REGIONS[region] ?? region;

/** "View US data" rather than "View United States data". */
export const shortCountryName = (country: CountryInfo) => SHORT_NAMES[country.countryCode] ?? country.countryName;

/** The explorer opens on exactly the records counted here. */
export const countryRecordsPath = (iso2: string) => `/search?country=${iso2}`;

export const formatCount = (value: number) => value.toLocaleString("en-GB");

/** A country's regulators, the one with most records first. */
export function regulatorLines(country: CountryInfo, figures: FiguresState): RegulatorLine[] {
  const countOf = (code: string) => (figures as FiguresByCode | undefined)?.get(code.toUpperCase());
  return country.regulators
    .map((regulator) => ({ regulator, figures: figures ? countOf(regulator.code) ?? { count: 0, total: 0, maxFine: 0 } : undefined }))
    .sort((a, b) => (b.figures?.count ?? 0) - (a.figures?.count ?? 0));
}

export const totalRecords = (lines: RegulatorLine[]) =>
  lines.every((line) => line.figures) ? lines.reduce((sum, line) => sum + line.figures!.count, 0) : null;

/**
 * Country-to-Regulator Mapping
 *
 * Maps ISO 3166-1 alpha-2 country codes to regulator coverage data
 * for interactive globe visualization.
 */

import {
  LIVE_REGULATOR_NAV_ITEMS,
  PIPELINE_REGULATOR_NAV_ITEMS,
} from './regulatorCoverage.js';

export interface CountryRegulatorInfo {
  code: string;
  fullName: string;
  region: string;
  count: number;
  stage: 'live' | 'pipeline';
}

export interface CountryInfo {
  countryCode: string;
  countryName: string;
  flag?: string;
  regulators: CountryRegulatorInfo[];
  region: string;
  hasData: boolean;
  totalRecords: number;
}

/** The UAE's first regulator is listed under its financial centre, which is not the country. */
const COUNTRY_NAMES: Record<string, string> = { AE: 'United Arab Emirates' };

/**
 * Build mapping from country codes to regulators
 */
function buildCountryMapping(): Map<string, CountryInfo> {
  const mapping = new Map<string, CountryInfo>();

  // Group live regulators by country code
  LIVE_REGULATOR_NAV_ITEMS.forEach(reg => {
    const existing = mapping.get(reg.countryCode);

    if (existing) {
      // Add to existing country
      existing.regulators.push({
        code: reg.code,
        fullName: reg.fullName,
        region: reg.region,
        count: reg.count,
        stage: 'live',
      });
      existing.totalRecords += reg.count;
    } else {
      // Create new country entry
      mapping.set(reg.countryCode, {
        countryCode: reg.countryCode,
        countryName: COUNTRY_NAMES[reg.countryCode] ?? reg.country,
        flag: reg.flag,
        regulators: [{
          code: reg.code,
          fullName: reg.fullName,
          region: reg.region,
          count: reg.count,
          stage: 'live',
        }],
        region: reg.region,
        hasData: true,
        totalRecords: reg.count,
      });
    }
  });

  return mapping;
}

// Build mapping at module load time
const COUNTRY_REGULATOR_MAP = buildCountryMapping();

function buildPipelineCountryMapping(): Map<string, CountryInfo> {
  const mapping = new Map<string, CountryInfo>();

  PIPELINE_REGULATOR_NAV_ITEMS.forEach(reg => {
    const existing = mapping.get(reg.countryCode);
    const regulator: CountryRegulatorInfo = {
      code: reg.code,
      fullName: reg.fullName,
      region: reg.region,
      count: 0,
      stage: 'pipeline',
    };

    if (existing) {
      existing.regulators.push(regulator);
      return;
    }

    mapping.set(reg.countryCode, {
      countryCode: reg.countryCode,
      countryName: COUNTRY_NAMES[reg.countryCode] ?? reg.country,
      flag: reg.flag,
      regulators: [regulator],
      region: reg.region,
      hasData: false,
      totalRecords: 0,
    });
  });

  return mapping;
}

const PIPELINE_COUNTRY_REGULATOR_MAP = buildPipelineCountryMapping();

/**
 * Get regulator info for a country code
 *
 * @param countryCode - ISO 3166-1 alpha-2 country code (e.g., "GB", "US", "DE")
 * @returns Country info with regulators, or null if no coverage
 */
export function getRegulatorsForCountry(countryCode: string): CountryInfo | null {
  return COUNTRY_REGULATOR_MAP.get(countryCode) || null;
}

/**
 * Get all countries with regulator coverage
 *
 * @returns Array of ISO 3166-1 alpha-2 country codes
 */
export function getCoveredCountries(): string[] {
  return Array.from(COUNTRY_REGULATOR_MAP.keys());
}

/**
 * Get total number of countries with coverage
 */
export function getCoveredCountryCount(): number {
  return COUNTRY_REGULATOR_MAP.size;
}

/**
 * Get all country info objects
 */
export function getAllCountryInfo(): CountryInfo[] {
  return Array.from(COUNTRY_REGULATOR_MAP.values());
}

/** Countries with implemented or researched regulator feeds that have not yet
 * passed the production promotion gates. Kept separate from live coverage so
 * the globe can show progress without inflating its live country count. */
export function getPipelineRegulatorsForCountry(countryCode: string): CountryInfo | null {
  return PIPELINE_COUNTRY_REGULATOR_MAP.get(countryCode) || null;
}

export function getPipelineCountries(): string[] {
  return Array.from(PIPELINE_COUNTRY_REGULATOR_MAP.keys());
}

export function getAllPipelineCountryInfo(): CountryInfo[] {
  return Array.from(PIPELINE_COUNTRY_REGULATOR_MAP.values());
}

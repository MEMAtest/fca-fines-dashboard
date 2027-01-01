import { describe, expect, it } from 'vitest';
import { extractNaturalSearchFacets, extractYearFromQuery } from './naturalSearchQuery.js';

describe('extractYearFromQuery', () => {
  it('extracts standalone years with or without prepositions', () => {
    expect(extractYearFromQuery('fines in 2023')).toEqual({ year: 2023, remaining: 'fines' });
    expect(extractYearFromQuery('fines 2024')).toEqual({ year: 2024, remaining: 'fines' });
    expect(extractYearFromQuery('2023 fines')).toEqual({ year: 2023, remaining: 'fines' });
    expect(extractYearFromQuery('UK fines from 2019')).toEqual({ year: 2019, remaining: 'UK fines' });
    expect(extractYearFromQuery('fines for cash failures in 2023')).toEqual({
      year: 2023,
      remaining: 'fines for cash failures',
    });
  });

  it('preserves company names starting with a year', () => {
    expect(extractYearFromQuery('2020 Financial Ltd')).toEqual({
      year: null,
      remaining: '2020 Financial Ltd',
    });
    expect(extractYearFromQuery('2020 Capital Group')).toEqual({
      year: null,
      remaining: '2020 Capital Group',
    });
  });
});

describe('extractNaturalSearchFacets', () => {
  it('parses pure faceted year/fines/country/regulator queries', () => {
    expect(extractNaturalSearchFacets('fines in 2023')).toEqual({
      applied: true,
      yearHint: 2023,
      countryHints: [],
      regulatorHints: [],
      finesOnly: true,
      themePatterns: null,
      residualQuery: '',
    });

    expect(extractNaturalSearchFacets('UK fines in 2023')).toMatchObject({
      applied: true,
      yearHint: 2023,
      countryHints: ['GB'],
      finesOnly: true,
      residualQuery: '',
    });

    expect(extractNaturalSearchFacets('FCA fines 2023')).toMatchObject({
      applied: true,
      yearHint: 2023,
      regulatorHints: ['FCA'],
      finesOnly: true,
      residualQuery: '',
    });

    expect(extractNaturalSearchFacets('actions in 2023')).toMatchObject({
      applied: true,
      yearHint: 2023,
      finesOnly: false,
      residualQuery: '',
    });
  });

  it('parses theme + facet queries cleanly without breaking bare topic queries', () => {
    const aml2023 = extractNaturalSearchFacets('AML fines in 2023');
    expect(aml2023.applied).toBe(true);
    expect(aml2023.yearHint).toBe(2023);
    expect(aml2023.finesOnly).toBe(true);
    expect(aml2023.residualQuery).toBe('');
    expect(aml2023.themePatterns).toEqual(expect.arrayContaining(['%aml%', '%anti%money%laundering%']));

    // Bare topic queries without year/fines/country/regulator stay untouched
    expect(extractNaturalSearchFacets('AML enforcement').applied).toBe(false);
    expect(extractNaturalSearchFacets('serious fraud cases').applied).toBe(false);
    expect(extractNaturalSearchFacets('China CITIC Bank AML').applied).toBe(false);
    expect(extractNaturalSearchFacets('Barclays Bank plc enforcement').applied).toBe(false);
    expect(extractNaturalSearchFacets('Enforcement Consultants Ltd').applied).toBe(false);
    expect(extractNaturalSearchFacets('NatWest').applied).toBe(false);
  });

  it('extracts year and fines intent while keeping firm names intact', () => {
    expect(extractNaturalSearchFacets('Barclays fines in 2023')).toEqual({
      applied: true,
      yearHint: 2023,
      countryHints: [],
      regulatorHints: [],
      finesOnly: true,
      themePatterns: null,
      residualQuery: 'Barclays fines',
    });
  });
});

/** Lookups, SQL fragments and response shapes used by the enforcement search API (api/search.ts). */

import { PUBLIC_REGULATOR_CODES } from '../../src/data/regulatorCoverage.js';
import { UK_ENFORCEMENT_REGULATOR_CODES } from '../../src/data/ukEnforcement.js';
import { getSqlClient } from '../db.js';
import { buildFuzzyCandidatePrefixes, type PreparedEnforcementSearch } from './enforcementSearch.js';
import { type SearchAnalyticsRecord } from './searchAnalytics.js';
import { FIRM_ALIAS_GROUPS } from './firmAliases.js';

export const SEARCHABLE_REGULATOR_CODES = [
  ...new Set([...PUBLIC_REGULATOR_CODES, ...UK_ENFORCEMENT_REGULATOR_CODES]),
];
const FUZZY_PREFIX_SUFFIXES = new Set([
  "ag", "bv", "co", "company", "corp", "corporation", "dac", "gmbh", "inc",
  "incorporated", "limited", "llc", "llp", "ltd", "nv", "plc", "pty", "sa",
  "sarl", "se", "sicav", "spa", "sro", "uab",
]);

function sqlLiteral(value: string) {
  return `'${value.replace(/'/g, "''")}'`;
}

const KNOWN_FIRM_ALIAS_VALUES = FIRM_ALIAS_GROUPS.flatMap((group) => {
  const aliasText = [group.canonical, ...group.aliases].join(' ');
  return [...new Set([group.canonical, ...group.aliases])].map(
    (alias) => `(${sqlLiteral(alias)}, ${sqlLiteral(aliasText)})`,
  );
}).join(',\n      ');

const KNOWN_FIRM_ALIAS_CTE = KNOWN_FIRM_ALIAS_VALUES
  ? `
  known_firm_aliases(alias_name, alias_text) AS (
    VALUES
      ${KNOWN_FIRM_ALIAS_VALUES}
  ),`
  : `
  known_firm_aliases(alias_name, alias_text) AS (
    SELECT NULL::text, NULL::text WHERE false
  ),`;

export interface SearchRow {
  id: string;
  regulator: string;
  regulator_full_name: string;
  country_code: string;
  country_name: string;
  firm_individual: string;
  firm_category: string;
  amount_original: string | number | null;
  currency: string;
  amount_gbp: string | number | null;
  amount_eur: string | number | null;
  amount_quality: string | null;
  requires_amount_review: boolean | null;
  date_issued: string;
  year_issued: number;
  month_issued: number;
  breach_type: string | null;
  breach_categories: string[];
  summary: string | null;
  notice_url: string | null;
  source_url: string | null;
  created_at: string;
  relevance_score: string | number;
  snippet: string | null;
  concept_match_score: string | number;
  concept_match_reasons: string[] | null;
  total_count: number;
}

type SearchQueryMode = 'firm_lookup' | 'mixed' | 'theme';

export interface FirmCandidateSignal {
  strong: boolean;
  candidateCount: number;
  bestTier: number;
}

export const FIRM_NORMALIZATION_JOIN = `
  CROSS JOIN LATERAL (
    SELECT TRIM(
      REGEXP_REPLACE(
        LOWER(COALESCE(firm_individual, '')),
        '[^a-z0-9]+',
        ' ',
        'g'
      )
    ) AS normalized_name
  ) AS firm_norm
  CROSS JOIN LATERAL (
    SELECT TRIM(
      REGEXP_REPLACE(
        firm_norm.normalized_name,
        '([[:space:]]+(limited|ltd|plc|llc|llp|inc|incorporated|corp|corporation|company|co|ag|sa|se|nv|bv|gmbh|pte|pty|dac|uab|sicav|sarl|spa|sro))+$',
        '',
        'i'
      )
    ) AS legal_stripped_name
  ) AS firm_legal
`;

export const SEARCHABLE_ENFORCEMENT_CTE = `
  ${KNOWN_FIRM_ALIAS_CTE}
  searchable_enforcement AS (
    SELECT
      id,
      regulator,
      regulator_full_name,
      country_code,
      country_name,
      firm_individual,
      firm_category,
      amount_original,
      currency,
      amount_gbp,
      amount_eur,
      date_issued,
      year_issued,
      month_issued,
      breach_type,
      breach_categories,
      summary,
      notice_url,
      source_url,
      created_at,
      public_case_id AS canonical_case_id,
      duplicate_count,
      amount_quality,
      requires_amount_review,
      amount_verification_url,
      amount_override_reason,
      COALESCE(known_firm_aliases.alias_text, '') AS search_aliases,
      search_vector || to_tsvector('english', COALESCE(known_firm_aliases.alias_text, '')) AS search_vector
    FROM public.all_regulatory_fines_trusted
    LEFT JOIN known_firm_aliases
      ON LOWER(known_firm_aliases.alias_name) = LOWER(firm_individual)
  )
`;

export function toFiniteNumber(value: string | number | null | undefined) {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function toNullableFiniteNumber(value: string | number | null | undefined) {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export async function queryRows<T>(
  query: string,
  params: unknown[] = [],
) {
  const sql = getSqlClient();
  const label = query.includes('AS metadata_specificity')
    ? 'fuzzy-candidates'
    : query.includes('AS candidate_tier')
      ? 'firm-candidate-signal'
      : query.includes('COUNT(*) OVER() AS total_count')
        ? 'ranked-search'
        : query.trimStart().startsWith('INSERT')
          ? 'search-analytics'
          : 'other';
  const shouldExplain =
    (label === 'fuzzy-candidates' && process.env.SEARCH_DIAGNOSTICS === 'explain') ||
    (label === 'ranked-search' && process.env.SEARCH_DIAGNOSTICS === 'explain-all');
  if (shouldExplain) {
    const plan = await sql(`EXPLAIN (FORMAT JSON) ${query}`, params);
    console.info(JSON.stringify({ searchDiagnostic: 'query-plan', stage: label, plan: plan[0]?.['QUERY PLAN'] }));
  }
  if (
    process.env.SEARCH_DIAGNOSTICS !== 'timing' &&
    process.env.SEARCH_DIAGNOSTICS !== 'explain' &&
    process.env.SEARCH_DIAGNOSTICS !== 'explain-all'
  ) {
    return sql(query, params) as Promise<T[]>;
  }
  const startedAt = performance.now();
  let outcome = 'ok';
  try {
    return await sql(query, params) as T[];
  } catch (error) {
    outcome = 'error';
    throw error;
  } finally {
    console.info(JSON.stringify({ searchDiagnostic: 'query-timing', stage: label, elapsedMs: Math.round(performance.now() - startedAt), outcome }));
  }
}

export function firmBoundaryCondition(expression: string, placeholder: string) {
  return `(
    ${placeholder} <> ''
    AND (
      ${expression} = ${placeholder}
      OR ${expression} LIKE ${placeholder} || ' %'
      OR ${expression} LIKE '% ' || ${placeholder} || ' %'
      OR ${expression} LIKE '% ' || ${placeholder}
    )
  )`;
}

export function firmTokenBoundaryCondition(expression: string, placeholder: string) {
  return `(
    SELECT COUNT(*)::int
    FROM unnest(${placeholder}::text[]) AS token
    WHERE token <> ''
      AND (
        ${expression} = token
        OR ${expression} LIKE token || ' %'
        OR ${expression} LIKE '% ' || token || ' %'
        OR ${expression} LIKE '% ' || token
      )
  )`;
}

export function determineSearchQueryMode(
  prepared: PreparedEnforcementSearch,
  firmCandidateSignal: FirmCandidateSignal,
): SearchQueryMode {
  if (prepared.isShortFirmLikeQuery && firmCandidateSignal.strong) {
    return 'firm_lookup';
  }

  if (
    prepared.firmIntentTerms.length > 0 &&
    (
      prepared.regulatorHints.length > 0 ||
      prepared.countryHints.length > 0 ||
      prepared.categoryHints.length > 0 ||
      prepared.meaningfulTerms.length !== prepared.firmIntentTerms.length
    )
  ) {
    return 'mixed';
  }

  return 'theme';
}

export async function recordSearchAnalytics(record: SearchAnalyticsRecord) {
  try {
    await queryRows(
      `
      INSERT INTO public.search_query_analytics (
        query_hash,
        query_text,
        query_normalized,
        query_mode,
        query_length,
        meaningful_term_count,
        firm_intent_term_count,
        short_query,
        strong_firm_candidate,
        regulator_hint_count,
        country_hint_count,
        category_hint_count,
        filters_applied,
        result_count,
        zero_result,
        low_signal,
        correction_count,
        corrected_query,
        correction_pairs,
        fuzzy_suppressed_by_firm_candidate,
        top_firms,
        top_regulators,
        latency_ms
      )
      VALUES (
        $1,
        $2,
        $3,
        $4,
        $5,
        $6,
        $7,
        $8,
        $9,
        $10,
        $11,
        $12,
        $13::jsonb,
        $14,
        $15,
        $16,
        $17,
        $18,
        $19::jsonb,
        $20,
        $21::jsonb,
        $22::jsonb,
        $23
      )
      `,
      [
        record.queryHash,
        record.queryText,
        record.queryNormalized,
        record.queryMode,
        record.queryLength,
        record.meaningfulTermCount,
        record.firmIntentTermCount,
        record.shortQuery,
        record.strongFirmCandidate,
        record.regulatorHintCount,
        record.countryHintCount,
        record.categoryHintCount,
        JSON.stringify(record.filtersApplied),
        record.resultCount,
        record.zeroResult,
        record.lowSignal,
        record.correctionCount,
        record.correctedQuery,
        JSON.stringify(record.correctionPairs),
        record.fuzzySuppressedByFirmCandidate,
        JSON.stringify(record.topFirms),
        JSON.stringify(record.topRegulators),
        record.latencyMs,
      ],
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    if (message.includes('search_query_analytics')) {
      console.warn('⚠️ search_query_analytics table not available yet');
      return;
    }
    console.warn('⚠️ Failed to record search analytics', error);
  }
}

export async function fetchFuzzyCandidatePhrases({
  regulator,
  countryCode,
  year,
  meaningfulTerms,
}: {
  regulator: string | undefined;
  countryCode: string | null;
  year: string | undefined;
  meaningfulTerms: string[];
}) {
  const conditions: string[] = [`firm_individual IS NOT NULL`, `firm_individual <> ''`, `firm_category IS DISTINCT FROM 'Unnamed party'`];
  const params: Array<string | number | readonly string[]> = [];
  const candidatePrefixes = buildFuzzyCandidatePrefixes(
    meaningfulTerms.filter((term) => !FUZZY_PREFIX_SUFFIXES.has(term)),
  );
  if (candidatePrefixes.length === 0) return [];

  if (regulator) {
    params.push(regulator);
    conditions.push(`regulator = $${params.length}`);
  } else {
    params.push(SEARCHABLE_REGULATOR_CODES);
    conditions.push(`regulator = ANY($${params.length})`);
  }

  if (countryCode) {
    params.push(countryCode);
    conditions.push(`country_code = $${params.length}`);
  }

  if (year) {
    const yearNum = Number.parseInt(year, 10);
    if (!Number.isNaN(yearNum)) {
      params.push(yearNum);
      conditions.push(`year_issued = $${params.length}`);
    }
  }

  if (candidatePrefixes.length > 0) {
    params.push(candidatePrefixes);
    conditions.push(`
      EXISTS (
        SELECT 1
        FROM unnest($${params.length}::text[]) AS prefix
        WHERE LOWER(COALESCE(firm_individual, '')) LIKE prefix || '%'
          OR LOWER(COALESCE(regulator_full_name, '')) LIKE prefix || '%'
          OR LOWER(COALESCE(country_name, '')) LIKE prefix || '%'
      )
    `);
  }

  const rows = await queryRows<{
      firm_individual: string | null;
      regulator: string | null;
      regulator_full_name: string | null;
      country_name: string | null;
    }>(
    `
      SELECT
        firm_individual,
        regulator,
        regulator_full_name,
        country_name,
        (SELECT COALESCE(MAX(LENGTH(prefix)), 0)
         FROM unnest($${params.length}::text[]) AS prefix
         WHERE LOWER(COALESCE(firm_individual, '')) LIKE prefix || '%') AS prefix_specificity,
        (SELECT COALESCE(MAX(LENGTH(prefix)), 0)
         FROM unnest($${params.length}::text[]) AS prefix
         WHERE LOWER(COALESCE(regulator_full_name, '')) LIKE prefix || '%'
            OR LOWER(COALESCE(country_name, '')) LIKE prefix || '%') AS metadata_specificity
      FROM (
        SELECT DISTINCT ON (firm_individual)
          firm_individual,
          regulator,
          regulator_full_name,
          country_name,
          date_issued
        FROM public.all_regulatory_fines_trusted
        WHERE ${conditions.join(' AND ')}
        ORDER BY firm_individual, date_issued DESC
      ) AS candidate_phrases
      ORDER BY
        prefix_specificity DESC,
        metadata_specificity DESC,
        firm_individual
      LIMIT 1200
    `,
    params,
  );

  return rows.flatMap((row) =>
    [
      row.firm_individual,
      row.regulator,
      row.regulator_full_name,
      row.country_name,
    ].filter((value): value is string => Boolean(value && value.trim())),
  );
}

/** The given words that already appear, whole, in a stored firm name. They are spelt correctly. */
export async function fetchStoredFirmWords(terms: string[]) {
  const words = [...new Set(terms.map((term) => term.toLowerCase()))].filter((term) => term.length >= 4);
  if (words.length === 0) return [];
  const rows = await queryRows<{ stored_word: string }>(
    `
      SELECT word AS stored_word
      FROM unnest($1::text[]) AS word
      WHERE EXISTS (
        SELECT 1
        FROM public.all_regulatory_fines_trusted
        WHERE position(word IN LOWER(firm_individual)) > 0
          AND word = ANY(regexp_split_to_array(LOWER(firm_individual), '[^[:alnum:]]+'))
      )
    `,
    [words],
  );
  return rows.map((row) => row.stored_word).filter(Boolean);
}

export async function fetchStrongFirmCandidateSignal({
  regulator,
  countryCode,
  year,
  prepared,
}: {
  regulator: string | undefined;
  countryCode: string | null;
  year: string | undefined;
  prepared: PreparedEnforcementSearch;
}): Promise<FirmCandidateSignal> {
  if (!prepared.isShortFirmLikeQuery) {
    return { strong: false, candidateCount: 0, bestTier: 0 };
  }

  const firmQuery = prepared.firmIntentQuery;
  const firmQueryWithoutLegalSuffix = prepared.firmIntentQueryWithoutLegalSuffix;
  if (!firmQueryWithoutLegalSuffix) {
    return { strong: false, candidateCount: 0, bestTier: 0 };
  }

  const params: Array<string | number | readonly string[]> = [
    firmQuery,
    firmQueryWithoutLegalSuffix,
    prepared.firmIntentTerms,
    prepared.searchPatterns,
  ];
  const conditions: string[] = [];

  if (regulator) {
    params.push(regulator);
    conditions.push(`regulator = $${params.length}`);
  } else {
    params.push(SEARCHABLE_REGULATOR_CODES);
    conditions.push(`regulator = ANY($${params.length})`);
  }

  if (countryCode) {
    params.push(countryCode);
    conditions.push(`country_code = $${params.length}`);
  }

  if (year) {
    const yearNum = Number.parseInt(year, 10);
    if (!Number.isNaN(yearNum)) {
      params.push(yearNum);
      conditions.push(`year_issued = $${params.length}`);
    }
  }

  const filterWhereClause =
    conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const wholeFirmQueryCondition = firmBoundaryCondition(
    'firm_norm.normalized_name',
    '$2',
  );
  const tokenBoundaryMatchCount = firmTokenBoundaryCondition(
    'firm_norm.normalized_name',
    '$3',
  );

  const rows = await queryRows<{
      firm_individual: string | null;
      candidate_tier: number;
    }>(
    `
      WITH ${SEARCHABLE_ENFORCEMENT_CTE},
      candidates AS (
        SELECT
          firm_individual,
          CASE
            WHEN $1 <> '' AND firm_norm.normalized_name = $1 THEN 5
            WHEN $2 <> '' AND firm_legal.legal_stripped_name = $2 THEN 5
            WHEN $2 <> '' AND firm_norm.normalized_name = $2 THEN 4
            WHEN $2 <> '' AND COALESCE(search_aliases, '') ILIKE '%' || $2 || '%' THEN 3
            WHEN $2 <> '' AND firm_norm.normalized_name LIKE $2 || ' %' THEN 3
            WHEN EXISTS (
              SELECT 1
              FROM unnest($4::text[]) AS pattern
              WHERE COALESCE(search_aliases, '') ILIKE pattern
            ) THEN 2
            WHEN ${wholeFirmQueryCondition} THEN 2
            WHEN ${tokenBoundaryMatchCount} > 0 THEN 1
            ELSE 0
          END AS candidate_tier
        FROM searchable_enforcement
        ${FIRM_NORMALIZATION_JOIN}
        ${filterWhereClause}
      )
      SELECT DISTINCT ON (firm_individual)
        firm_individual,
        candidate_tier
      FROM candidates
      WHERE candidate_tier > 0
      ORDER BY firm_individual, candidate_tier DESC
      LIMIT 30
    `,
    params,
  );

  const candidateCount = rows.length;
  const bestTier = rows.reduce(
    (highest, row) => Math.max(highest, Number(row.candidate_tier ?? 0)),
    0,
  );
  const strong =
    bestTier >= 3 ||
    (bestTier >= 2 && candidateCount <= 20) ||
    (bestTier === 1 && candidateCount <= 10);

  return { strong, candidateCount, bestTier };
}

export function buildEmptySearchResponse({
  query,
  regulator,
  country,
  year,
  minAmount,
  maxAmount,
  currency,
  limit,
  offset,
  searchTerms,
  reason,
}: {
  query: string;
  regulator: string | null;
  country: string | null;
  year: string | undefined;
  minAmount: string | undefined;
  maxAmount: string | undefined;
  currency: string;
  limit: number;
  offset: number;
  searchTerms: string[];
  reason: string;
}) {
  return {
    query,
    results: [],
    pagination: {
      total: 0,
      limit,
      offset,
      hasMore: false,
      pages: 0,
      currentPage: 1,
    },
    filters: {
      query,
      regulator,
      country,
      year: year ? Number.parseInt(year, 10) : null,
      minAmount: minAmount ? Number.parseFloat(minAmount) : null,
      maxAmount: maxAmount ? Number.parseFloat(maxAmount) : null,
      currency,
      minRelevance: 0,
    },
    searchTerms,
    metadata: {
      searchMethod: 'hybrid',
      indexType: 'full-text + ilike fallback',
      language: 'english',
      reason,
      indexSignals: {
        conceptEnrichment: true,
        breachCategoryFallback: true,
        categoryHints: true,
        lowSignalGuard: true,
      },
      weights: {
        firm: 'exact / phrase firm matches',
        fullText: 'search_vector full-text ranking',
        fallback: 'phrase and token fallback matching',
      },
    },
  };
}

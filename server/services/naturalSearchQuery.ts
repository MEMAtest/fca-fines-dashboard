import { PUBLIC_REGULATOR_NAV_ITEMS } from '../../src/data/regulatorCoverage.js';
import { UK_ENFORCEMENT_REGULATORS } from '../../src/data/ukEnforcement.js';
import { expandSearchTerms, prepareEnforcementSearch } from './enforcementSearch.js';

const FINE_INTENT_WORDS = new Set([
  'fine',
  'fines',
  'fined',
  'penalty',
  'penalties',
  'monetary',
]);

const GENERIC_ACTION_WORDS = new Set([
  'a',
  'action',
  'actions',
  'all',
  'an',
  'and',
  'at',
  'by',
  'case',
  'cases',
  'during',
  'enforcement',
  'for',
  'from',
  'in',
  'latest',
  'notice',
  'notices',
  'of',
  'on',
  'order',
  'orders',
  'recent',
  'regulator',
  'regulators',
  'regulatory',
  'the',
  'with',
]);

const COMPANY_FOLLOWERS = new Set([
  'advisors',
  'advisers',
  'asset',
  'assets',
  'bank',
  'capital',
  'co',
  'company',
  'corp',
  'corporation',
  'financial',
  'fund',
  'funds',
  'group',
  'holding',
  'holdings',
  'inc',
  'incorporated',
  'insurance',
  'investment',
  'investments',
  'limited',
  'llc',
  'llp',
  'ltd',
  'management',
  'partners',
  'plc',
  'securities',
  'services',
  'trust',
  'ventures',
]);

const COUNTRY_TOKEN_HINTS = new Set([
  'austria', 'austrian', 'belgium', 'belgian', 'brazil', 'brazilian', 'britain', 'british',
  'canada', 'canadian', 'cayman', 'chile', 'czech', 'denmark', 'danish', 'dubai',
  'eu', 'europe', 'european', 'finland', 'finnish', 'france', 'french', 'germany', 'german',
  'hong', 'kong', 'india', 'indian', 'ireland', 'irish', 'italy', 'italian',
  'japan', 'japanese', 'kingdom', 'luxembourg', 'malta', 'maltese', 'mexico', 'mexican',
  'morocco', 'netherlands', 'dutch', 'new', 'zealand', 'nigeria', 'nigerian', 'norway', 'norwegian',
  'portugal', 'portuguese', 'singapore', 'singaporean', 'south', 'africa', 'spain', 'spanish',
  'states', 'sweden', 'swedish', 'switzerland', 'swiss', 'taiwan',
  'uae', 'uk', 'united', 'arab', 'emirates', 'us', 'usa',
]);

const THEME_PHRASE_PATTERNS: Record<string, string[]> = {
  aml: ['%aml%', '%anti%money%laundering%'],
  'anti money laundering': ['%aml%', '%anti%money%laundering%'],
  'aml cft': ['%aml%', '%anti%money%laundering%', '%terrorist%financing%'],
  cft: ['%terrorist%financing%', '%aml%cft%'],
  ctf: ['%terrorist%financing%', '%aml%cft%'],
  'terrorist financing': ['%terrorist%financing%', '%aml%cft%'],
  fraud: ['%fraud%'],
  sanctions: ['%sanction%'],
  'market abuse': ['%market%abuse%', '%market%manipulation%', '%insider%'],
  'insider trading': ['%insider%trading%', '%insider%dealing%'],
  'insider dealing': ['%insider%dealing%', '%insider%trading%'],
  'market manipulation': ['%market%manipulation%'],
  governance: ['%governance%', '%senior%management%', '%board%oversight%'],
  'consumer protection': ['%consumer%protection%', '%treating%customers%fairly%'],
  'data protection': ['%data%protection%', '%gdpr%', '%personal%data%'],
  crypto: ['%crypto%', '%virtual%asset%', '%digital%asset%'],
  bribery: ['%bribery%', '%corruption%'],
  accounting: ['%accounting%', '%audit%'],
  prudential: ['%prudential%', '%capital%', '%liquidity%'],
  misselling: ['%mis%selling%', '%misselling%', '%unsuitable%'],
  'mis selling': ['%mis%selling%', '%misselling%', '%unsuitable%'],
  licensing: ['%licensing%', '%unauthorised%', '%unauthorized%', '%unregistered%'],
  'unregistered activity': ['%unregistered%', '%unauthorised%', '%unauthorized%'],
  reporting: ['%reporting%'],
  'systems and controls': ['%systems%controls%', '%internal%controls%'],
  disclosure: ['%disclosure%'],
  'books and records': ['%books%records%', '%record%keeping%', '%recordkeeping%'],
  competition: ['%competition%', '%antitrust%'],
  'short selling': ['%short%selling%'],
  'financial promotions': ['%financial%promotion%'],
};

const REGULATOR_MATCH_TOKENS = new Set<string>();
for (const item of [...PUBLIC_REGULATOR_NAV_ITEMS, ...UK_ENFORCEMENT_REGULATORS]) {
  for (const part of [item.code, item.name, item.fullName]) {
    for (const token of part.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)) {
      REGULATOR_MATCH_TOKENS.add(token);
    }
  }
}

export interface ExtractedYear {
  year: number | null;
  remaining: string;
}

export interface NaturalSearchFacets {
  applied: boolean;
  yearHint: number | null;
  countryHints: string[];
  regulatorHints: string[];
  finesOnly: boolean;
  themePatterns: string[] | null;
  residualQuery: string;
}

/**
 * Extract an unambiguous 4-digit year phrase (e.g. "in 2023", "from 2024", "2023")
 * from a search query without misreading company names such as "2020 Financial Ltd".
 */
export function extractYearFromQuery(
  rawQuery: string,
  currentYear = new Date().getUTCFullYear(),
): ExtractedYear {
  const trimmed = rawQuery.trim();
  if (!trimmed) return { year: null, remaining: '' };

  const pattern = /(?:^|\s)((?:(?:in|from|for|during|of)\s+)?(199\d|20[0-3]\d))(?=$|\s|[.,;?!])/gi;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(trimmed)) !== null) {
    const parsedYear = Number(match[2]);
    if (!Number.isInteger(parsedYear) || parsedYear < 1990 || parsedYear > currentYear + 1) {
      continue;
    }
    const afterIndex = match.index + match[0].length;
    const afterSlice = trimmed.slice(afterIndex).trim();
    const nextWord = afterSlice.split(/[^a-z0-9]+/i)[0]?.toLowerCase() ?? '';
    const hasPreposition = /^(?:in|from|for|during|of)\s+/i.test(match[1]);
    if (!hasPreposition && nextWord && COMPANY_FOLLOWERS.has(nextWord)) {
      continue;
    }
    const before = trimmed.slice(0, match.index).trim();
    const remaining = `${before} ${afterSlice}`.replace(/\s+/g, ' ').trim();
    return { year: parsedYear, remaining };
  }

  return { year: null, remaining: trimmed };
}

/**
 * Parse natural-language facet queries like:
 * - "fines in 2023" / "fines 2024" / "2023 fines"
 * - "UK fines in 2023" / "FCA fines in 2023"
 * - "actions in 2023" / "penalties in 2023"
 * - "AML fines in 2023" / "Barclays fines in 2023"
 *
 * Leaves firm-name, mixed firm+topic, and bare topic queries ("AML enforcement",
 * "serious fraud cases", "China CITIC Bank AML", "Barclays Bank plc enforcement")
 * completely untouched on their existing paths.
 */
export function extractNaturalSearchFacets(
  rawQuery: string,
  options: { currentYear?: number } = {},
): NaturalSearchFacets {
  const { year: yearHint, remaining } = extractYearFromQuery(rawQuery, options.currentYear);
  const tokens = remaining
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

  const hasFineIntentWord = tokens.some((token) => FINE_INTENT_WORDS.has(token));
  const prepared = remaining ? prepareEnforcementSearch(remaining) : null;
  const countryHints = prepared?.countryHints ?? [];
  const regulatorHints = prepared?.regulatorHints ?? [];

  const explainedRegulatorTokens = new Set<string>();
  if (regulatorHints.length > 0) {
    for (const code of regulatorHints) {
      explainedRegulatorTokens.add(code.toLowerCase());
      const found = [...PUBLIC_REGULATOR_NAV_ITEMS, ...UK_ENFORCEMENT_REGULATORS].find(
        (item) => item.code.toLowerCase() === code.toLowerCase(),
      );
      if (found) {
        for (const part of [found.name, found.fullName]) {
          for (const t of part.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)) {
            explainedRegulatorTokens.add(t);
          }
        }
      }
    }
  }

  const unexplainedTokens = tokens.filter((token) => {
    if (FINE_INTENT_WORDS.has(token) || GENERIC_ACTION_WORDS.has(token)) return false;
    if (countryHints.length > 0 && COUNTRY_TOKEN_HINTS.has(token)) return false;
    if (regulatorHints.length > 0 && explainedRegulatorTokens.has(token)) return false;
    return true;
  });

  const hasFacetSignal =
    yearHint !== null ||
    hasFineIntentWord ||
    countryHints.length > 0 ||
    regulatorHints.length > 0;

  // 1. Pure faceted query (e.g. "fines in 2023", "UK fines in 2023", "FCA fines 2023", "actions in 2023")
  if (unexplainedTokens.length === 0 && hasFacetSignal) {
    return {
      applied: true,
      yearHint,
      countryHints,
      regulatorHints,
      finesOnly: hasFineIntentWord,
      themePatterns: null,
      residualQuery: '',
    };
  }

  // 2. Pure theme + facet query (e.g. "AML fines in 2023", "UK AML fines", "fraud fines 2024")
  if (unexplainedTokens.length > 0 && hasFacetSignal) {
    const themeKey = unexplainedTokens.join(' ');
    const matchedTheme = THEME_PHRASE_PATTERNS[themeKey];
    if (matchedTheme) {
      const expanded = expandSearchTerms(unexplainedTokens).map(
        (term) => `%${term.replace(/\s+/g, '%')}%`,
      );
      return {
        applied: true,
        yearHint,
        countryHints,
        regulatorHints,
        finesOnly: hasFineIntentWord,
        themePatterns: [...new Set([...matchedTheme, ...expanded])],
        residualQuery: '',
      };
    }
  }

  // 3. Firm / general text + explicit year (e.g. "Barclays fines in 2023", "NatWest 2023")
  if (yearHint !== null) {
    return {
      applied: true,
      yearHint,
      countryHints: [],
      regulatorHints: [],
      finesOnly: hasFineIntentWord,
      themePatterns: null,
      residualQuery: remaining,
    };
  }

  return {
    applied: false,
    yearHint: null,
    countryHints: [],
    regulatorHints: [],
    finesOnly: false,
    themePatterns: null,
    residualQuery: rawQuery.trim(),
  };
}

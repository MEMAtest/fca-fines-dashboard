/**
 * Convert raw database enum values to human-readable display labels
 */

const LABELS: Record<string, string> = {
  'AML': 'AML',
  'MARKET_ABUSE': 'Market Abuse',
  'GOVERNANCE': 'Governance',
  'CONDUCT': 'Conduct',
  'CLIENT_MONEY': 'Client Money',
  'REPORTING': 'Reporting',
  'SYSTEMS_CONTROLS': 'Systems & Controls',
  'FINANCIAL_PROMOTIONS': 'Financial Promotions',
  'CLIENT_ASSETS': 'Client Assets',
  'FINANCIAL_CRIME': 'Financial Crime',
  'PRUDENTIAL': 'Prudential',
  'CONSUMER_PROTECTION': 'Consumer Protection',
  'PRINCIPLES': 'Principles',
  'AUTHORISATION': 'Authorisation',
  'INSIDER_DEALING': 'Insider Dealing',
};

/**
 * Words that stay upper-case when title-casing an unmapped value.
 *
 * Without this, "AML" would come back as "Aml".
 */
const ACRONYMS = new Set(['AML', 'CASS', 'FCA', 'PRA', 'KYC', 'CFD', 'ESG', 'IT', 'UK', 'EU', 'AI', 'CFT', 'SEC', 'CEO', 'ICO', 'FATF', 'US']);

/** Small words that stay lower-case unless they lead the label. */
const MINOR_WORDS = new Set(['and', 'or', 'of', 'the', 'to', 'in', 'for', 'a', 'an']);

export function formatBreachCategory(raw: string): string {
  const mapped = LABELS[raw];
  if (mapped) return mapped;
  if (raw === THEME_NOT_RECORDED) return raw;

  // The previous fallback was `raw.replace(/_/g, ' ').replace(/\b\w/g, upper)`,
  // which only ever upper-cased first letters. It left the rest of the string
  // untouched, so a value already stored as "MIS SELLING" (no underscores to
  // strip) rendered as "MIS SELLING" — shouting next to "Client Money" and
  // "Governance" in the same table.
  const text = raw.replace(/_/g, ' ').trim();
  // Mixed-case source titles ("SEC Charges ... CEO ... SpaceX ... Pre-IPO") are published
  // as written: a token that already carries a capital is never re-cased, so SEC, CEO,
  // SpaceX and Pre-IPO survive. Only fully lower-case tokens are capitalised.
  if (/[a-z]/.test(text) && /[A-Z]/.test(text)) {
    return text
      .split(/\s+/)
      .filter(Boolean)
      .map((word, index) => {
        if (/[A-Z]/.test(word)) return word;
        if (ACRONYMS.has(word.toUpperCase())) return word.toUpperCase();
        if (index > 0 && MINOR_WORDS.has(word)) return word;
        return word.charAt(0).toUpperCase() + word.slice(1);
      })
      .join(' ');
  }
  return text
    .split(/\s+/)
    .filter(Boolean)
    .map((word, index) => {
      const upper = word.toUpperCase();
      if (ACRONYMS.has(upper)) return upper;
      const lower = word.toLowerCase();
      if (index > 0 && MINOR_WORDS.has(lower)) return lower;
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(' ');
}

export function formatBreachCategories(categories: string[]): string[] {
  return categories.map(formatBreachCategory);
}

/**
 * `breach_categories` mixes two different kinds of value in one field.
 *
 * Some describe WHAT THE REGULATOR DID — the instrument or outcome:
 * SUPERVISORY_SANCTION, NON_MONETARY_ORDER, PROHIBITION, CEASE_AND_DESIST.
 * Others describe WHAT IT WAS ABOUT — the subject matter: AML, GOVERNANCE,
 * MARKET_ABUSE, DISCLOSURE.
 *
 * The enforcement table wants those in separate columns. `breach_type` cannot
 * supply the first: it holds the raw notice headline, e.g. "Announcement: FMA
 * imposes sanction on Raiffeisenverband Salzburg eGen for breaches of
 * organisational rules". Parsing that prose would be guesswork.
 *
 * So the action types are enumerated explicitly below and everything else is
 * treated as subject matter. A value we have not seen therefore shows up as a
 * theme rather than being silently dropped or mislabelled as an action, which
 * is the safe direction to fail: 88 distinct values are live today and the
 * scrapers add more.
 */
const ACTION_TYPE_CATEGORIES = new Set([
  "SUPERVISORY_SANCTION",
  "MONETARY_PENALTY",
  "MONETARY_SANCTION",
  "NON_MONETARY_ORDER",
  "ENFORCEMENT_ORDER",
  "ENFORCEMENT_ACTION",
  "ENFORCEMENT",
  "PROHIBITION",
  "INDIVIDUAL_PROHIBITION",
  "CEASE_AND_DESIST",
  "DECISION_NOTICE",
  "SETTLEMENT_NOTICE",
  "WRITTEN_AGREEMENT",
  "DISCIPLINARY_ACTION",
  "DISCIPLINARY_OUTCOME",
  "DISCIPLINARY_SANCTION",
  "HEARING_PANEL",
  "SRO_ENFORCEMENT",
  "PUBLIC_CENSURE",
  "PUBLIC_STATEMENT",
  "CRIMINAL_ACTION",
  "APPEAL_OUTCOME",
  "INJUNCTION",
  "RESTITUTION",
  "FINDING",
  "NON_MONETARY_ACTION",
  "SUPERVISORY_ACTION",
  "CENSURE",
  "WARNING",
  "SETTLEMENT_AGREEMENT",
  "LICENCE_REVOCATION",
  "LICENCE_CESSATION",
  "LICENCE_SUSPENSION",
  "LICENCE_OR_PROHIBITION",
  "SUSPENSION",
  "DISQUALIFICATION",
  "COMPLIANCE_ORDER",
  "SEC_ENFORCEMENT",
]);

/**
 * Severity markers. Neither an action nor a subject, and a table cell reading
 * "Very Serious" under a Theme heading is noise, so they are excluded from
 * both columns rather than given a third.
 */
const SEVERITY_CATEGORIES = new Set(["SERIOUS", "VERY_SERIOUS", "MINOR", "OTHER"]);

/** Which arm of the regulator acted. Stamped on every record, so it says nothing about the case. */
const SUPERVISION_CATEGORIES = new Set([
  "DEPOSIT_INSURANCE",
  "MARKETS_SUPERVISION",
  "BANKING_SUPERVISION",
  "PRUDENTIAL_SUPERVISION",
  "SUPERVISION",
  "SUPERVISION_EXAMINATION",
]);

/** Every stored category that is not a subject, for queries that have to leave them out. */
export const NON_THEME_CATEGORIES: readonly string[] = [
  ...ACTION_TYPE_CATEGORIES,
  ...SEVERITY_CATEGORIES,
  ...SUPERVISION_CATEGORIES,
  "OTHER / NOT CLASSIFIED",
];

function normaliseCategory(value: string): string {
  return value.trim().toUpperCase().replace(/[\s-]+/g, "_");
}

export function isActionTypeCategory(value: string): boolean {
  return ACTION_TYPE_CATEGORIES.has(normaliseCategory(value));
}

/** True when a category says what the case was about. */
export function isThemeCategory(value: string): boolean {
  const code = normaliseCategory(value);
  return code !== "" && !ACTION_TYPE_CATEGORIES.has(code) && !SEVERITY_CATEGORIES.has(code)
    && !SUPERVISION_CATEGORIES.has(code) && code !== "OTHER_/_NOT_CLASSIFIED";
}

/** What a Theme cell says when nothing we hold states the subject. */
export const THEME_NOT_RECORDED = "Not recorded";

/**
 * Split a record's categories into the regulator's action and the subject
 * matter. Either may be null; the caller says so in words rather than guessing.
 * A case can have several themes: one the reader filtered by (`wanted`, comma
 * separated) is shown first, so an AML list does not read "Client Money".
 */
export function splitBreachCategories(categories: readonly string[] | null | undefined, wanted = ""): {
  action: string | null;
  theme: string | null;
} {
  const values = (categories ?? []).map((value) => String(value)).filter(Boolean);
  const action = values.find((value) => isActionTypeCategory(value)) ?? null;
  const themes = values.filter(isThemeCategory);
  const theme = themes.find((value) => wanted.split(",").includes(value)) ?? themes[0] ?? null;
  return { action, theme };
}

/**
 * Which records an article may be written from: clean names, official sources, no copies, on the topic.
 * Split from articleData.ts, which reads them from the database.
 */
import { isOfficialRegulatorySource } from './editorialWorkflow.js';
import { hasGroundedCyberConcept } from './articleEvidenceContract.js';
import { resolveEnforcementConcept } from '../../src/data/enforcementConcepts.js';
import type { EnforcementRecord } from './articleData.js';

const TOPIC_STOP_WORDS = new Set([
  'action', 'actions', 'across', 'analysis', 'and', 'anti', 'board', 'building',
  'compliance', 'conduct', 'control', 'controls', 'effective', 'enforcement',
  'failure', 'focus', 'global', 'guide', 'into', 'market', 'money', 'operational',
  'risk', 'rising', 'the', 'trends', 'with',
]);

const INVALID_ENTITY_PATTERNS = [
  // An article cannot name a party the regulator did not name, or one written only in another script.
  /^unnamed\b/i,
  /^[^A-Za-z\u00C0-\u024F]+$/,
  /^(?:in particular|mr|unknown|n\/?a|not specified|unnamed subject)$/i,
  /^(?:firm|issuer|investment adviser|company|bank|broker-dealer)$/i,
  /^(?:a|an|the)\s+(?:branch|foreign bank|retail investor|public company officer)\b/i,
  /^(?:former public company officer|redress system reforms|insider trading(?: case)?|market manipulation case|pushpay shares)\b/i,
  /^\d+\s+(?:individuals?|firms?|companies|employees)\b/i,
  /^(?:fca|sec|finra|regulator)\s+(?:appoints|announces|publishes|proposes|seeks|launches|updates)\b/i,
  /^(?:alleged|investigation|enforcement|case involving)\b/i,
  /^(?:imposes sanctions|charges|orders)\b/i,
  /^(?:mmt)\s+sanctions\b/i,
  /^(?:cma|regulator)\s+(?:finds|charges|fines|orders)\b/i,
  /^(?:drug companies|medical device company|brazilian meat producers|financial institution|investment firm|asset management company)(?:…|\.\.\.)?$/i,
  /^(?:[a-z-]+)\s+(?:firms?|companies|media companies)$/i,
  /^(?:two|three|four|five|six|seven|eight|nine|ten|twenty-six)\b.*\b(?:firms?|companies|employees)\b/i,
  /^(?:£|\$|€|GBP|USD|EUR)\s*\d/i,
];

const HEADLINE_ACTION = /(?:,\s*|\s+)(?:and\s+)?(?:admits? to|agrees? to (?:pay|a )|paying|to pay|charged with|faces? charges|fines?\s+of(?:euros?)?|fined|ordered to pay|sentenced|settles?|sanctioned)\b/i;
const LEADING_ENTITY_DESCRIPTOR = /^(?:petrochemical manufacturer|global software company|movie producer|transfer agent)\s+/i;
const MONETARY_FIGURE_PATTERNS = [
  /(?:£|\$|€)\s*\d[\d,.]*(?:\s*(?:billion|million|thousand|bn|mn|m|k))?/gi,
  /\b(?:AED|AUD|BRL|CAD|CHF|CLP|CNY|DKK|EUR|GBP|HKD|INR|JPY|KRW|MXN|NOK|NZD|SAR|SEK|SGD|TWD|USD|ZAR)\s*\d[\d,.]*(?:\s*(?:billion|million|thousand|bn|mn|m|k))?/gi,
  /\b\d[\d,.]*\s*(?:billion|million|thousand|bn|mn)\s*(?:pounds?|dollars?|euros?)\b/gi,
];

export function canonicaliseEntityName(value: string, summary = ''): string | null {
  let entity = value.replace(/\s+/g, ' ').replace(/\s*\(PDF\)\.?$/i, '')
    // Case captions: "X Limited, et. al. d/b/a Y" and "X, Inc. Attachment A: Statement of Facts".
    .replace(/,?\s+et\.?\s+al\b.*$/i, '').replace(/\s+Attachment [A-Z]:.*$/, '').trim();
  if (!entity || INVALID_ENTITY_PATTERNS.some((pattern) => pattern.test(entity))) return null;

  const actionIndex = entity.search(HEADLINE_ACTION);
  if (actionIndex > 0) entity = entity.slice(0, actionIndex).trim();
  if (/\s+fest$/i.test(entity) && /bu(?:ß|ss)geld/i.test(summary)) {
    entity = entity.replace(/\s+fest$/i, '').trim();
  }
  if (entity.length <= 8 && entity.includes('.') && summary) {
    const escapedEntity = entity.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\.$/, '\\.?');
    const completion = summary.match(new RegExp(`\\b${escapedEntity}\\.?\\s+([A-Z][\\p{L}.-]+(?:\\s+(?:SE|AG|GmbH|plc|Ltd\\.?|Inc\\.?|Bank))?)`, 'u'));
    if (completion?.[0]) entity = completion[0].trim();
  }
  entity = entity.replace(LEADING_ENTITY_DESCRIPTOR, '').replace(/[,:;\-\s]+$/, '').trim();

  const jointRespondents = summary.match(
    /\bfined\s+(?:Mr|Ms|Mrs|Dr)\.?\s+([A-Z][\p{L}'-]+(?:\s+[A-Z][\p{L}'-]+)+)\s+and\s+(?:(?:his|her|their)\s+[^,]+,\s*)?(?:Mr|Ms|Mrs|Dr)\.?\s+([A-Z][\p{L}'-]+(?:\s+[A-Z][\p{L}'-]+)+),?\s+(?:a\s+)?(?:combined\s+)?total\s+of\b/iu,
  );
  if (jointRespondents?.[1] && jointRespondents[2]
    && entity.toLowerCase().includes(jointRespondents[1].toLowerCase())) {
    entity = `${jointRespondents[1]} and ${jointRespondents[2]}`;
  }

  if (!entity || entity.length < 2 || entity.length > 120) return null;
  if (INVALID_ENTITY_PATTERNS.some((pattern) => pattern.test(entity))) return null;
  return entity;
}

export function redactUnverifiedMonetaryFigures(value: string): string {
  let redacted = value;
  for (const pattern of MONETARY_FIGURE_PATTERNS) {
    pattern.lastIndex = 0;
    redacted = redacted.replace(pattern, '[unverified monetary figure removed]');
  }
  return redacted;
}

export function normaliseUrlForEvidence(value: string) {
  try {
    const url = new URL(value);
    url.hash = '';
    url.search = '';
    return url.toString().replace(/\/$/, '').toLowerCase();
  } catch {
    return '';
  }
}

export function evidenceSourceUrl(record: EnforcementRecord) {
  const candidates = [record.notice_url, record.source_url];
  return candidates.find((url) => isOfficialRegulatorySource(url)) || '';
}

function evidenceRecordKey(record: EnforcementRecord) {
  const url = normaliseUrlForEvidence(evidenceSourceUrl(record));
  if (url) return `url:${url}`;
  const breach = record.breach_type.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  return [record.regulator, record.firm_individual, record.date_issued, breach]
    .map((value) => value.toLowerCase().trim())
    .join('|');
}

function evidenceRichness(record: EnforcementRecord) {
  return (record.amount_verified ? 1_000 : 0)
    + (evidenceSourceUrl(record) ? 500 : 0)
    + Math.min(record.summary.length, 400)
    + Math.min(record.breach_type.length, 120);
}

/** The same party, regulator and day, however the register punctuated the name: "Ptacek, Jr." and "Ptacek; Jr.". */
const samePartyKey = (record: EnforcementRecord) =>
  [record.regulator, record.date_issued, record.firm_individual.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')].join('|');

const keepRichest = (records: EnforcementRecord[], keyOf: (record: EnforcementRecord) => string) => {
  const kept = new Map<string, EnforcementRecord>();
  for (const record of records) {
    const existing = kept.get(keyOf(record));
    if (!existing || evidenceRichness(record) > evidenceRichness(existing)) kept.set(keyOf(record), record);
  }
  return [...kept.values()];
};

export const dedupeEvidenceRecords = (records: EnforcementRecord[]) =>
  keepRichest(keepRichest(records, evidenceRecordKey), samePartyKey);

function meaningfulTopicTerms(keywords: string[]) {
  const terms = new Set<string>();
  for (const keyword of keywords) {
    const phrase = keyword.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    // A phrase counts only as a whole: "third party" must not match every "party".
    if (phrase && !TOPIC_STOP_WORDS.has(phrase)) terms.add(phrase);
  }
  return [...terms];
}

function evidenceRelevance(record: EnforcementRecord, terms: string[]) {
  if (terms.length === 0) return 1;
  const breach = record.breach_type.toLowerCase();
  // A firm called "Outsourcing Internacional" says nothing about outsourcing.
  const entity = record.firm_individual.toLowerCase();
  const summary = (entity ? record.summary.toLowerCase().split(entity).join(' ') : record.summary.toLowerCase());
  const containsTerm = (value: string, term: string) => {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '[\\s-]+');
    return new RegExp(`(?:^|[^a-z0-9])${escaped}(?:e?s)?(?:$|[^a-z0-9])`, 'i').test(value);
  };
  let corroboratedOutsideClassification = false;
  const score = terms.reduce((total, term) => {
    const summaryMatch = containsTerm(summary, term);
    if (summaryMatch) corroboratedOutsideClassification = true;
    return total + (containsTerm(breach, term) ? 3 : 0) + (summaryMatch ? 4 : 0);
  }, 0);
  return corroboratedOutsideClassification ? score : 0;
}

function parseSourceAmount(raw: string, magnitude?: string) {
  const trimmed = raw.trim();
  const europeanThousands = /^\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(trimmed);
  const normalised = europeanThousands
    ? trimmed.replace(/\./g, '').replace(',', '.')
    : trimmed.replace(/,/g, '');
  let value = Number(normalised);
  if (!Number.isFinite(value)) return 0;
  const scale = (magnitude || '').toLowerCase();
  if (['billion', 'bn', 'b'].includes(scale)) value *= 1_000_000_000;
  else if (['million', 'mn', 'm'].includes(scale)) value *= 1_000_000;
  else if (['thousand', 'k'].includes(scale)) value *= 1_000;
  return value;
}

export function hasMaterialSourceAmountConflict(record: Pick<EnforcementRecord, 'amount' | 'currency' | 'summary' | 'breach_type'>) {
  if (!(record.amount > 0)) return false;
  const aliases: Record<string, string> = {
    GBP: '(?:£|GBP)',
    USD: '(?:\\$|USD)',
    EUR: '(?:€|EUR|&#x20AC;|&euro;)',
    AUD: '(?:A\\$|AUD)',
    CAD: '(?:C\\$|CAD)',
    SGD: '(?:S\\$|SGD)',
    NZD: '(?:NZ\\$|NZD|\\$)',
    HKD: '(?:HK\\$|HKD)',
  };
  const alias = aliases[record.currency.toUpperCase()];
  if (!alias) return false;
  const suffixAliases: Record<string, string> = {
    GBP: '(?:GBP|pounds?)',
    USD: '(?:USD|US dollars?|dollars?)',
    EUR: '(?:EUR|euros?)',
    AUD: '(?:AUD|Australian dollars?)',
    CAD: '(?:CAD|Canadian dollars?)',
    SGD: '(?:SGD|Singapore dollars?)',
    NZD: '(?:NZD|New Zealand dollars?)',
    HKD: '(?:HKD|Hong Kong dollars?)',
  };
  const corpus = `${record.breach_type} ${record.summary}`;
  const pattern = new RegExp(`${alias}\\s*([0-9]+(?:,[0-9]{3})*(?:\\.[0-9]+)?)(?:\\s*(billion|million|thousand|bn|mn|m|k|b))?`, 'gi');
  const suffixPattern = new RegExp(`([0-9][0-9.,]*)(?:\\s*(billion|million|thousand|bn|mn|m|k|b))?\\s*${suffixAliases[record.currency.toUpperCase()]}`, 'gi');
  const matches = [...corpus.matchAll(pattern), ...corpus.matchAll(suffixPattern)]
    .map((match) => ({
      amount: parseSourceAmount(match[1] || '', match[2]),
      index: match.index || 0,
      text: match[0],
    }))
    .filter((match) => match.amount > 0);
  const figures = matches.map((match) => match.amount);
  if (figures.length === 0) return true;
  const penaltyFigures = matches
    .filter((match) => {
      const priorFullStop = corpus.lastIndexOf('.', match.index - 1);
      const priorNewline = corpus.lastIndexOf('\n', match.index - 1);
      const start = Math.max(priorFullStop, priorNewline) + 1;
      const nextFullStop = corpus.indexOf('.', match.index + match.text.length);
      const nextNewline = corpus.indexOf('\n', match.index + match.text.length);
      const endings = [nextFullStop, nextNewline].filter((position) => position >= 0);
      const end = endings.length > 0 ? Math.min(...endings) : corpus.length;
      const context = corpus.slice(start, end);
      return /\b(fine[ds]?|penalt(?:y|ies)|penalised|penalized)\b/i.test(context);
    })
    .map((match) => match.amount);
  const uniquePenaltyFigures = [...new Set(penaltyFigures)];
  if (uniquePenaltyFigures.length > 0) {
    const matchesStored = uniquePenaltyFigures.some((amount) =>
      Math.max(amount, record.amount) / Math.min(amount, record.amount) <= 1.02
    );
    const penaltyTotal = uniquePenaltyFigures.reduce((sum, amount) => sum + amount, 0);
    const matchesPenaltyTotal = penaltyTotal > 0
      && Math.max(penaltyTotal, record.amount) / Math.min(penaltyTotal, record.amount) <= 1.02;
    if (!matchesStored && !matchesPenaltyTotal) return true;
  }
  const uniqueFigures = [...new Set(figures)];
  if (uniqueFigures.length === 1) {
    const onlyFigure = uniqueFigures[0]!;
    if (Math.max(onlyFigure, record.amount) / Math.min(onlyFigure, record.amount) > 1.02) return true;
  }
  return figures.some((amount) => {
    const ratio = Math.max(amount, record.amount) / Math.min(amount, record.amount);
    return ratio >= 100;
  });
}

export function hasUnresolvedJointPenaltyAttribution(
  record: Pick<EnforcementRecord, 'firm_individual' | 'summary' | 'breach_type'>,
) {
  const corpus = `${record.breach_type} ${record.summary}`;
  // "Fines of €300,000 and €80,000 respectively on A and B": the stored sum belongs to neither of them.
  if (/\b(?:fine[ds]?|penalt(?:y|ies))\b[^\n]{0,160}\brespectively\b/i.test(corpus)) return true;
  const jointTotal = /\b(?:fined|penalised|penalized)\b[^.]{0,240}\b(?:and|alongside|together with)\b[^.]{0,180}\b(?:a\s+)?(?:combined\s+)?total\s+of\b/i.test(corpus);
  if (!jointTotal) return false;

  const namedParties = [...corpus.matchAll(/\b(?:Mr|Ms|Mrs|Dr)\.?\s+([A-Z][\p{L}'-]+(?:\s+[A-Z][\p{L}'-]+)+)/gu)]
    .map((match) => match[1]!.toLowerCase());
  const uniqueParties = [...new Set(namedParties)];
  if (uniqueParties.length < 2) return true;
  const entity = record.firm_individual.toLowerCase();
  return !uniqueParties.slice(0, 2).every((name) => entity.includes(name));
}

export function prepareEvidenceRecords(records: EnforcementRecord[], keywords: string[] = []) {
  const terms = meaningfulTopicTerms(keywords);
  const cyberFocused = resolveEnforcementConcept(terms.join(' ')) !== null;
  const canonical = records.map((record) => ({
    ...record,
    raw_firm_individual: record.raw_firm_individual || record.firm_individual,
    // The FCA register labels some notices with their year: "Sajad Akhtar 2026".
    firm_individual: canonicaliseEntityName(
      (record.raw_firm_individual || record.firm_individual).replace(new RegExp(`\\s+${record.date_issued.slice(0, 4)}$`), ''),
      record.summary,
    ) || '',
  }));
  const eligible = cyberFocused ? canonical.filter(hasGroundedCyberConcept) : canonical;
  return dedupeEvidenceRecords(eligible)
    .map((record) => ({ record, relevance: evidenceRelevance(record, terms) }))
    .filter(({ record, relevance }) =>
      Boolean(record.firm_individual)
      && Boolean(record.regulator)
      && Boolean(record.date_issued)
      && Boolean(evidenceSourceUrl(record))
      && (terms.length === 0 || relevance >= 4))
    .sort((a, b) =>
      Number(b.record.amount_verified) - Number(a.record.amount_verified)
      || b.relevance - a.relevance
      || b.record.date_issued.localeCompare(a.record.date_issued))
    .map(({ record }) => record);
}

/** Below this many cases, an article has room for more from the regulators it already covers. */
const ENOUGH_CASES = 12;

/**
 * Each regulator's most relevant case first, then its others in turn, so no single register fills the list:
 * without a limit, FinCEN supplied 22 of 30 cases on payment services, many of them corner shops in 2011.
 */
export function selectEvidenceSample(records: EnforcementRecord[], limit: number, perRegulator = 6) {
  const groups = new Map<string, EnforcementRecord[]>();
  for (const record of records) groups.set(record.regulator, [...(groups.get(record.regulator) ?? []), record]);
  const inTurn: EnforcementRecord[] = [];
  for (let round = 0; inTurn.length < records.length; round++) {
    for (const group of groups.values()) if (group[round]) inTurn.push(group[round]!);
  }
  const used = new Map<string, number>();
  const within = inTurn.filter((record) => {
    const count = (used.get(record.regulator) ?? 0) + 1;
    used.set(record.regulator, count);
    return count <= perRegulator;
  });
  const extra = inTurn.filter((record) => !within.includes(record)).slice(0, Math.max(0, ENOUGH_CASES - within.length));
  return [...within, ...extra].slice(0, limit);
}

/** Cases from the last ten years, unless that leaves too few to write from. */
export function preferRecent(records: EnforcementRecord[], now = new Date()) {
  const cutoff = `${now.getUTCFullYear() - 10}${now.toISOString().slice(4, 10)}`;
  const recent = records.filter((record) => record.date_issued >= cutoff);
  return recent.length >= ENOUGH_CASES ? recent : records;
}

/**
 * A month's article leads with its largest confirmed penalties, then one case from each other regulator,
 * so "December" never means only the last ten days of it. No regulator takes more than four of the lead places.
 */
export function selectMonthSample(records: EnforcementRecord[], limit = 25) {
  const lead: EnforcementRecord[] = [];
  const perRegulator = new Map<string, number>();
  for (const record of records.filter((item) => item.amount_verified).sort((a, b) => b.amount_gbp - a.amount_gbp)) {
    const used = perRegulator.get(record.regulator) ?? 0;
    if (lead.length >= 12) break;
    if (used >= 4) continue;
    lead.push(record);
    perRegulator.set(record.regulator, used + 1);
  }
  const chosen = new Set(lead.map((record) => record.id));
  const others = records.filter((record) => !chosen.has(record.id));
  const unseen = others.filter((record) => !perRegulator.has(record.regulator));
  const seen = others.filter((record) => perRegulator.has(record.regulator));
  const rest = selectEvidenceSample([...unseen, ...seen], Math.max(0, limit - lead.length));
  return [...lead, ...rest].slice(0, limit);
}

/** Enough to write from: at least five official cases, from at least two regulators to compare. */
export function evidenceShortfall(records: Array<Pick<EnforcementRecord, 'regulator'>>): string | null {
  if (records.length < 5) return `Insufficient credible evidence: ${records.length} official-source records; minimum is 5.`;
  const regulators = new Set(records.map((record) => record.regulator)).size;
  return regulators < 2 ? 'Insufficient credible evidence: every record comes from one regulator, so there is nothing to compare.' : null;
}

export function getCitationEligibleEntities(records: EnforcementRecord[]) {
  return [...new Set(records.map((record) => record.firm_individual).filter(Boolean))];
}

export function getRequiredCaseCitationCount(records: EnforcementRecord[]) {
  return Math.min(5, getCitationEligibleEntities(records).length);
}

export function getRequiredVerifiedAmountCount(records: EnforcementRecord[]) {
  const amounts = new Set(
    records
      .filter((record) => record.amount_verified && record.amount > 0)
      .map((record) => `${record.currency}:${record.amount}`),
  );
  return Math.min(3, amounts.size);
}

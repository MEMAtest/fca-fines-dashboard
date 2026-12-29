/**
 * Editorial Calendar — Topic Selection + Rotation
 *
 * Mon/Wed/Fri cycle:
 *  - Monday:    Timely data-driven roundup (enforcement weekly/monthly)
 *  - Wednesday: Thematic deep-dive (AML trends, market abuse, etc.)
 *  - Friday:    Board/practitioner guide (governance, compliance ops)
 *
 * A topic that is already live is never picked again, except as a new year's edition.
 */

import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import type { TimelyWindow } from './articleData.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const DATA_DIR = join(__dirname, '..', 'data');
const TOPICS_FILE = join(DATA_DIR, 'published-topics.json');

export type TopicTrack = 'timely' | 'evergreen-thematic' | 'evergreen-guide';

export interface TopicSelection {
  track: TopicTrack;
  title: string;
  slug: string;
  category: string;
  keywords: string[];       // DB search keywords for data fetching
  dataType: 'timely' | 'thematic';
  /** The dates a timely article covers. */
  window?: TimelyWindow;
}

export function getEditorialArticleType(topic: TopicSelection): "monthly" | "thematic" | "trends" {
  if (topic.track === "timely") return "monthly";
  if (topic.track === "evergreen-thematic" && /\b(?:trend|trends|trajectory|over time)\b/i.test(topic.title)) {
    return "trends";
  }
  return "thematic";
}

interface PublishedTopic {
  slug: string;
  title: string;
  track: TopicTrack;
  publishedAt: string;  // ISO date
}

// ─── Topic Pools ───────────────────────────────────────────────────────────────

const TIMELY_TEMPLATES: Array<{ titleTemplate: string; slugTemplate: string }> = [
  { titleTemplate: 'Regulatory Fines and Bans: {dateRange}', slugTemplate: 'enforcement-weekly-{week}' },
  { titleTemplate: 'Largest Regulatory Fines: {highlight}', slugTemplate: 'enforcement-spotlight-{week}' },
  { titleTemplate: 'Regulatory Fines {month} {year}: The Main Cases', slugTemplate: 'regulatory-roundup-{month}-{year}' },
];

interface EvergreenTheme {
  title: string;
  slug: string;
  keywords: string[];
  category: string;
}

/**
 * Titles use the words people search for (our Search Console: "fca fines 2026", "aml fines", "enforcement notices").
 * Never change the address of a topic that has been published.
 *
 * Keywords are matched as whole phrases in the regulator's own words. Keep them specific:
 * "board" or "party" alone brings in cases that have nothing to do with the topic.
 */
const EVERGREEN_THEMATIC: EvergreenTheme[] = [
  { title: 'AML Fines and KYC Failures Across Regulators', slug: 'aml-kyc-enforcement-trends', keywords: ['AML', 'KYC', 'money laundering', 'anti-money laundering'], category: 'Enforcement Analysis' },
  { title: 'Insider Dealing and Market Abuse Fines Compared', slug: 'market-abuse-insider-dealing-analysis', keywords: ['market abuse', 'insider dealing', 'insider trading', 'market manipulation'], category: 'Enforcement Analysis' },
  { title: 'Consumer Protection Fines: What Firms Got Wrong', slug: 'consumer-protection-conduct-risk', keywords: ['consumer protection', 'consumer credit', 'mis-selling', 'treating customers fairly', 'retail clients', 'unfair terms'], category: 'Enforcement Analysis' },
  { title: 'Cyber Security Fines on Financial Firms', slug: 'cyber-operational-resilience-enforcement', keywords: ['cyber', 'operational resilience', 'IT failure', 'technology risk'], category: 'Enforcement Analysis' },
  { title: 'Sanctions Breach Fines: OFAC, OFSI and Others', slug: 'sanctions-compliance-enforcement', keywords: ['economic sanctions', 'sanctions regulations', 'OFAC', 'embargo'], category: 'Enforcement Analysis' },
  { title: 'Misleading Financial Promotions: Fines and Cases', slug: 'misleading-financial-promotions-fines', keywords: ['financial promotion', 'misleading statement', 'misleading information', 'misleading advertising', 'failed to disclose', 'failure to disclose', 'disclosure obligation', 'marketing communication', 'advertising'], category: 'Enforcement Analysis' },
  { title: 'Cross-Border Enforcement: Cases With Two or More Regulators', slug: 'cross-border-enforcement-cases', keywords: ['cross-border', 'IOSCO', 'foreign regulator', 'overseas regulator', 'memorandum of understanding'], category: 'Enforcement Analysis' },
  { title: 'Whistleblowing Fines and Cases in Financial Services', slug: 'whistleblowing-fines-financial-services', keywords: ['whistleblower', 'whistleblowing', 'protected disclosure'], category: 'Enforcement Analysis' },
  { title: 'Payment Firm Fines: AML, Safeguarding and Licensing', slug: 'payment-firm-fines', keywords: ['payment institution', 'payment services', 'payment service', 'e-money', 'electronic money', 'safeguarding requirement', 'safeguarding of funds', 'safeguard customer funds', 'money remittance', 'money transmitter', 'money services business'], category: 'Enforcement Analysis' },
  { title: 'Bank Capital and Liquidity Breaches: Fines and Orders', slug: 'bank-capital-liquidity-breaches-fines', keywords: ['own funds', 'capital adequacy', 'capital requirement', 'capital ratio', 'liquidity requirement', 'liquidity coverage', 'liquidity risk', 'solvency', 'large exposure', 'prudential requirement'], category: 'Enforcement Analysis' },
];

const EVERGREEN_GUIDES: EvergreenTheme[] = [
  { title: 'Board Guide to AML Controls: Lessons from Fines', slug: 'board-guide-aml-controls', keywords: ['AML', 'money laundering', 'anti-money laundering'], category: 'Board Governance' },
  { title: 'Board Guide to Cyber Resilience: Lessons from Fines', slug: 'board-guide-cyber-resilience', keywords: ['cyber', 'operational resilience', 'technology risk'], category: 'Board Governance' },
  { title: 'How to Respond to a Regulator: Lessons from Fines', slug: 'how-to-respond-to-a-regulator', keywords: ['failure to cooperate', 'failed to cooperate', 'failed to respond', 'failure to respond', 'failed to provide information', 'failure to provide information', 'requests for information', 'false information', 'misleading information'], category: 'Practitioner Guide' },
  { title: 'Senior Manager Fines and Bans: Personal Accountability Cases', slug: 'senior-manager-fines-and-bans', keywords: ['senior manager', 'chief executive officer', 'managing director', 'fit and proper', 'prohibition order', 'senior management'], category: 'Board Governance' },
  { title: 'Transaction and Regulatory Reporting Fines: Common Errors', slug: 'regulatory-reporting-fines', keywords: ['transaction reporting', 'regulatory reporting', 'regulatory return', 'reporting obligation', 'failed to report', 'failure to report', 'failed to file', 'failed to submit', 'late filing', 'late submission'], category: 'Practitioner Guide' },
  { title: 'Transaction Monitoring Failures: Fines and Lessons', slug: 'transaction-monitoring-failures-fines', keywords: ['transaction monitoring', 'suspicious activity', 'suspicious transaction', 'suspicious matter', 'monitoring system'], category: 'Practitioner Guide' },
  { title: 'Outsourcing and Third-Party Risk Fines: What Went Wrong', slug: 'outsourcing-third-party-risk-fines', keywords: ['outsourcing', 'outsourced', 'third-party provider', 'third-party vendor', 'third-party service provider', 'third-party arrangement', 'external service provider'], category: 'Practitioner Guide' },
  { title: 'Governance Failures: Fines on Boards and Directors', slug: 'governance-failures-fines-boards', keywords: ['corporate governance', 'governance arrangements', 'governance failings', 'board of directors', 'supervisory board', 'management body', 'internal control', 'risk culture'], category: 'Board Governance' },
];

// ─── Public API ────────────────────────────────────────────────────────────────

export interface TopicOptions {
  now?: Date;
  /** Every address already in use, so a topic that is live is never written again only to be refused. */
  liveSlugs?: ReadonlySet<string>;
}

/**
 * Today's topics in the order to try them. The first with enough evidence is written.
 *
 * The starting point moves on each week, so a topic that is short of evidence or keeps failing review
 * cannot hold up the ones behind it (the cyber guide did exactly that from November to Christmas 2026).
 */
export function listTopicCandidates(overrideTopic?: string, { now = new Date(), liveSlugs = new Set() }: TopicOptions = {}): TopicSelection[] {
  if (overrideTopic) return [buildOverrideTopic(overrideTopic)];
  const track = getTrackForToday(now);
  if (track === 'timely') return buildTimelyTopics(now).filter((topic) => !liveSlugs.has(topic.slug));

  const pool = track === 'evergreen-thematic' ? EVERGREEN_THEMATIC : EVERGREEN_GUIDES;
  const fresh = pool.filter((theme) => !liveSlugs.has(theme.slug));
  const start = fresh.length ? getISOWeek(now) % fresh.length : 0;
  const ordered = [...fresh.slice(start), ...fresh.slice(0, start)];
  return [...ordered, ...yearlyEditions(pool, now, liveSlugs)].map((theme) => ({ track, ...theme, dataType: 'thematic' as const }));
}

export const selectTopic = (overrideTopic?: string, options?: TopicOptions): TopicSelection | undefined =>
  listTopicCandidates(overrideTopic, options)[0];

/** Once a topic has been written, it comes round again only as a new year's edition with its own address. */
function yearlyEditions(pool: EvergreenTheme[], now: Date, liveSlugs: ReadonlySet<string>): EvergreenTheme[] {
  const year = now.getUTCFullYear();
  const lastPublished = new Map<string, string>();
  for (const { slug, publishedAt } of loadHistory()) {
    const base = slug.replace(/-20\d{2}$/, '');
    if (publishedAt > (lastPublished.get(base) ?? '')) lastPublished.set(base, publishedAt);
  }
  return pool
    .filter((theme) => liveSlugs.has(theme.slug) && !liveSlugs.has(`${theme.slug}-${year}`))
    .filter((theme) => Number((lastPublished.get(theme.slug) ?? `${year}`).slice(0, 4)) < year)
    .sort((a, b) => lastPublished.get(a.slug)!.localeCompare(lastPublished.get(b.slug)!))
    .map((theme) => ({ ...theme, slug: `${theme.slug}-${year}`, title: `${theme.title} (${year})` }));
}

/**
 * Record a published topic, so a later year's edition knows when it last ran.
 */
export function recordPublishedTopic(topic: TopicSelection): void {
  const history = loadHistory();
  history.push({
    slug: topic.slug,
    title: topic.title,
    track: topic.track,
    publishedAt: new Date().toISOString().slice(0, 10),
  });
  saveHistory(history);
}

/**
 * Get the editorial track for the day.
 */
export function getTrackForToday(now = new Date()): TopicTrack {
  const day = now.getUTCDay(); // 0=Sun, 1=Mon, ... 5=Fri
  if (day === 1) return 'timely';           // Monday
  if (day === 3) return 'evergreen-thematic'; // Wednesday
  return 'evergreen-guide';                  // Friday (default)
}

// ─── Internal Helpers ──────────────────────────────────────────────────────────

const isoDay = (date: Date) => date.toISOString().slice(0, 10);

/** In the first half of a month there is too little to round up, so the roundup covers the month before. */
function roundupMonth(now: Date) {
  const offset = now.getUTCDate() <= 14 ? 1 : 0;
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1));
  const last = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0));
  return { start, end: offset ? last : now };
}

function buildTimelyTopics(now: Date): TopicSelection[] {
  const week = getISOWeek(now);
  const year = now.getUTCFullYear();
  const period = roundupMonth(now);
  const month = period.start.toLocaleString('en-US', { month: 'long', timeZone: 'UTC' });
  const fortnightAgo = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);

  // Each week starts from the next kind of article; the others stand in when that one is already live.
  return TIMELY_TEMPLATES.map((_, step) => TIMELY_TEMPLATES[(week + step) % TIMELY_TEMPLATES.length]!).map((template) => {
    const monthly = template.slugTemplate.includes('{month}');
    const templateYear = String(monthly ? period.start.getUTCFullYear() : year);
    return {
      track: 'timely',
      title: template.titleTemplate
        .replace('{month}', month)
        .replace('{year}', templateYear)
        .replace('{highlight}', '{dateRange}')
        .replace('{dateRange}', `${formatShortDate(fortnightAgo)} to ${formatShortDate(now)}`),
      slug: template.slugTemplate
        .replace('{week}', `${year}-w${week}`)
        .replace('{month}', month.toLowerCase())
        .replace('{year}', templateYear),
      category: 'Enforcement Roundup',
      keywords: [],
      dataType: 'timely',
      window: monthly ? { start: isoDay(period.start), end: isoDay(period.end) } : 'rolling',
    };
  });
}

function buildOverrideTopic(topic: string): TopicSelection {
  const slug = topic.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  const guide = /\b(board guide|checklist|what (?:boards|firms) should do)\b/i.test(topic);
  return {
    track: guide ? 'evergreen-guide' : 'evergreen-thematic',
    title: topic,
    slug,
    category: guide ? 'Board Governance' : 'Enforcement Analysis',
    keywords: getOverrideTopicKeywords(topic),
    dataType: 'thematic',
  };
}

const OVERRIDE_TOPIC_FAMILIES: Array<{ pattern: RegExp; keywords: string[] }> = [
  { pattern: /\b(?:aml|kyc|money laundering|financial crime)\b/i, keywords: ['AML', 'KYC', 'money laundering', 'anti-money', 'transaction monitoring', 'suspicious activity', 'customer due diligence', 'terrorist financing', 'beneficial ownership', 'Geldwäsche', 'GwG'] },
  { pattern: /\b(?:market abuse|insider dealing|insider trading|manipulation)\b/i, keywords: ['market abuse', 'insider dealing', 'insider trading', 'market manipulation'] },
  { pattern: /\b(?:consumer duty|consumer protection|conduct risk|mis-selling)\b/i, keywords: ['Consumer Duty', 'consumer protection', 'conduct risk', 'consumer credit', 'mis-selling', 'suitability', 'threshold condition', 'Principle 11'] },
  { pattern: /\b(?:cyber|operational resilience|technology failure|it failure)\b/i, keywords: ['cyber', 'operational resilience', 'technology failure', 'IT failure'] },
  { pattern: /\b(?:sanctions|embargo)\b/i, keywords: ['sanctions', 'embargo', 'designated person'] },
];

const OVERRIDE_STOP_WORDS = new Set([
  'across', 'analysis', 'board', 'building', 'effective', 'enforcement', 'focus',
  'global', 'guide', 'rising', 'the', 'trends', 'with',
]);

export function getOverrideTopicKeywords(topic: string) {
  const family = OVERRIDE_TOPIC_FAMILIES.find(({ pattern }) => pattern.test(topic));
  if (family) return family.keywords;
  return topic
    .split(/[^a-z0-9]+/i)
    .map((word) => word.trim())
    .filter((word) => word.length >= 3 && !OVERRIDE_STOP_WORDS.has(word.toLowerCase()));
}

function loadHistory(): PublishedTopic[] {
  if (!existsSync(TOPICS_FILE)) return [];
  try {
    return JSON.parse(readFileSync(TOPICS_FILE, 'utf-8'));
  } catch {
    return [];
  }
}

function saveHistory(history: PublishedTopic[]): void {
  writeFileSync(TOPICS_FILE, JSON.stringify(history, null, 2), 'utf-8');
}

function getISOWeek(date: Date): number {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  return Math.ceil(((d.getTime() - Date.UTC(d.getUTCFullYear(), 0, 1)) / 86_400_000 + 1) / 7);
}

function formatShortDate(date: Date): string {
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
}

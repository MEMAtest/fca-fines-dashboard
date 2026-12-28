/**
 * Homepage — redesign stage 2.
 *
 * Structure (top to bottom; the month, week, research and questions sections share one tabbed space):
 * - Hero: search-first, real stat tiles, "try" chips built from live theme data
 * - Ticker: scrolling rail of the most recent enforcement actions (live)
 * - This month's five largest disclosed fines + deterministic observations (live)
 * - This week in enforcement + "the record so far" (live totals/median/largest/themes)
 * - Four ways in (static navigation cards — no factual claims, so no data needed)
 * - Coverage: the existing interactive GlobeHero, left untouched, wrapped in its
 *   own section (see note below — it cannot be sliced apart without editing a
 *   file this task does not own)
 * - Weekly email (existing DigestSubscribeForm, restyled)
 * - Research: latest published articles (real, from the same data module Blog.tsx uses)
 * - Coverage rail: scrolling regulator logo strip (live regulator list)
 * - Quick links (existing, kept — internal links to /roadmap, /features, /blog)
 * - Common questions, with the line about getting in touch, are the last tab
 * - Footer (existing homepage-specific footer, kept)
 *
 * All figures are fetched live from /api/unified/overview (unfiltered — the
 * public regulator set) and /api/site/unified/search (sorted by date). Nothing here
 * is hardcoded to a single regulator or a snapshot number. See homepage.css.
 */

import { Waiting } from "../components/Waiting.js";
import { motion, useReducedMotion } from 'framer-motion';
import { useEffect, useMemo, useState, Suspense, lazy, type FormEvent, type KeyboardEvent } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { ArrowRight, Globe2, Search as SearchIcon } from 'lucide-react';
import { useHomepageVisit } from '../hooks/useHomepageVisit.js';
import { useMediaQuery } from '../components/explorer/useMediaQuery.js';
import { useFirmSuggestions } from '../hooks/useFirmSuggestions.js';
import { useWorkspaceOverview } from '../hooks/useWorkspaceOverview.js';
import { fetchUnifiedSearch, type UnifiedSearchResponse } from '../api.js';
import { Toast } from '../components/Toast.js';
import { SectionTabs } from '../components/SectionTabs.js';
import { InsightDialog } from '../components/insight/InsightDialog.js';
import { DigestSubscribeForm } from '../components/DigestSubscribeForm.js';
import { RegulatorMark } from '../components/RegulatorMark.js';
import { MonthlyFinesMap } from '../components/MonthlyFinesMap.js';
import { EnforcementTicker, WeeklyEnforcementSection } from '../components/HomeRecentEnforcement.js';
import { Figure, compactCount, formatShortDate, gbpCompact } from '../components/homeFormat.js';
import { trackOwnedEvent } from '../utils/ownedAnalytics.js';
import { getHomepageFaqs, generateFaqSchema } from '../data/faqData.js';
import { BLOG_ARTICLE_INDEX, BLOG_ARTICLE_COUNT } from '../data/blogArticleIndex.js';
import { PUBLIC_REGULATOR_NAV_ITEMS, PUBLIC_REGULATOR_CODES } from '../data/regulatorCoverage.js';
import { artForList } from '../data/researchArt.js';
import { ArtImage } from '../components/research/ArtImage.js';
import '../styles/homepage.css';
import '../styles/homepage-research.css';
import '../styles/contact.css';
import '../styles/homepage-compact.css';
import { formatBreachCategory, isThemeCategory } from '../utils/labelConversion.js';
import { explorerPath } from '../utils/periodInsight.js';
import { isGarbageFirmName } from '../utils/firmName.js';
import {
  buildMonthlyFineInsights,
  monthlyFineAmount,
  selectMonthlyTopFines,
} from '../utils/monthlyFineInsights.js';

const HOMEPAGE_FAQS = getHomepageFaqs();
const PUBLIC_REGULATOR_COUNT = PUBLIC_REGULATOR_CODES.length;
const REGION_COUNT = new Set(PUBLIC_REGULATOR_NAV_ITEMS.map((r) => r.region)).size;
// The index is already sorted newest-first and carries only the six fields
// these cards render. Importing blogArticles.ts here pulled the body of every
// article on the site into the homepage bundle: 985 KB on the wire.
const LATEST_ARTICLES = BLOG_ARTICLE_INDEX.slice(0, 3);
const LATEST_ART = artForList(LATEST_ARTICLES.map((article) => article.slug));
const TOTAL_ARTICLE_COUNT = BLOG_ARTICLE_COUNT;
const COVERAGE_RAIL_ITEMS = [...PUBLIC_REGULATOR_NAV_ITEMS].sort((a, b) => a.code.localeCompare(b.code));
const MONTHLY_TOP_FINES_LIMIT = 5;
const MONTHLY_TOP_FINES_FETCH_LIMIT = 12;
const MONTHLY_COUNTING_NOTE = 'Amounts still being checked are left out. Other currencies are converted to pounds at the rate on the notice date, and money credited between regulators is counted once.';

// Lazy load globe components (unchanged — GlobeHero.tsx is out of scope for this stage)
const GlobeHero = lazy(() => import('../components/GlobeHero.js').then(m => ({ default: m.GlobeHero })));
const CountryModal = lazy(() => import('../components/CountryModal.js').then(m => ({ default: m.CountryModal })));

const PeriodInsightDialog = lazy(() => import('../components/insight/PeriodInsightDialog.js').then(m => ({ default: m.PeriodInsightDialog })));

type ToastState = { message: string; type: 'success' | 'error' } | null;
type SearchResult = UnifiedSearchResponse['results'][number];

export function Homepage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { markHomepageVisited } = useHomepageVisit();
  const [selectedCountry, setSelectedCountry] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState>(null);

  // Mark homepage as visited when component mounts
  useEffect(() => {
    markHomepageVisited();
  }, [markHomepageVisited]);

  // Handle verification/unsubscribe query params and show toast
  useEffect(() => {
    const verified = searchParams.get('verified');
    const unsubscribed = searchParams.get('unsubscribed');
    const error = searchParams.get('error');

    if (verified) {
      const dedupeKey = `owned-analytics:signup-completed:${verified}`;
      if (!window.sessionStorage.getItem(dedupeKey)) {
        if (trackOwnedEvent('signup_completed', { flow: `${verified}_verified` })) {
          window.sessionStorage.setItem(dedupeKey, '1');
        }
      }
      const messages: Record<string, string> = {
        alert: `Email verified! You'll now receive alerts.`,
        watchlist: `Email verified! You'll be notified when watched firms receive fines.`,
        digest: `Email verified! You're subscribed to the digest.`,
      };
      setToast({
        message: messages[verified] || 'Email verified successfully!',
        type: 'success',
      });
      setSearchParams({}, { replace: true });
      return;
    } else if (unsubscribed) {
      const messages: Record<string, string> = {
        alert: 'You have been unsubscribed from alerts.',
        watchlist: 'Firm removed from your watchlist.',
        digest: 'You have been unsubscribed from the digest.',
      };
      setToast({
        message: messages[unsubscribed] || 'Unsubscribed successfully.',
        type: 'success',
      });
      setSearchParams({}, { replace: true });
      return;
    } else if (error) {
      const messages: Record<string, string> = {
        invalid_token: 'Invalid or expired verification link.',
        invalid_or_expired_token: 'Invalid or expired verification link.',
        token_expired: 'Verification link has expired. Please subscribe again.',
        already_verified: 'This subscription is already verified.',
        not_found: 'Subscription not found.',
        not_found_or_already_unsubscribed:
          'Subscription not found or already unsubscribed.',
        verification_failed: 'Unable to verify subscription. Please try again.',
        unsubscribe_failed: 'Unable to unsubscribe. Please try again.',
      };
      setToast({
        message: messages[error] || 'An error occurred.',
        type: 'error',
      });
      setSearchParams({}, { replace: true });
      return;
    }
  }, [searchParams, setSearchParams]);

  // Auto-dismiss toast after 6 seconds
  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(null), 6000);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  // Inject FAQ JSON-LD into <head> for SEO
  useEffect(() => {
    const script = document.createElement('script');
    script.type = 'application/ld+json';
    script.setAttribute('data-faq-ld', 'true');
    script.textContent = JSON.stringify(generateFaqSchema(HOMEPAGE_FAQS));
    document.head.appendChild(script);
    return () => { script.remove(); };
  }, []);

  return (
    <div className="homepage homepage-3d">
      {toast && (
        <Toast
          message={toast.message}
          type={toast.type}
          onDismiss={() => setToast(null)}
        />
      )}

      <HeroSection onCountryClick={setSelectedCountry} />
      <EnforcementTicker />
      <SectionTabs
        label="What is happening"
        tabs={[
          { id: 'month', label: 'Largest fines this month', content: <MonthlyTopFinesSection /> },
          { id: 'week', label: 'Latest actions and totals', content: <WeeklyEnforcementSection /> },
          ...(LATEST_ARTICLES.length ? [{ id: 'research', label: 'Latest research', content: <ResearchSection /> }] : []),
          { id: 'questions', label: 'Common questions', content: <QuestionsSection /> },
        ]}
      />
      <FourWaysInSection />

      <Suspense fallback={null}>
        <CountryModal
          countryCode={selectedCountry}
          onClose={() => setSelectedCountry(null)}
        />
      </Suspense>

      <BriefingSection />
      <CoverageRailSection />
    </div>
  );
}

/* ============================================================================
 * This month's largest monetary penalties + evidence-derived explanation
 * ==========================================================================*/

function useMonthlyTopFines() {
  const now = new Date();
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth() + 1;
  const [results, setResults] = useState<SearchResult[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    setError(false);
    fetchUnifiedSearch({
      year,
      month,
      minAmount: 1,
      currency: 'GBP',
      sortBy: 'amount_gbp',
      order: 'desc',
      limit: MONTHLY_TOP_FINES_FETCH_LIMIT,
    })
      .then((response) => {
        if (!active) return;
        const usable = response.results.filter(
          (record) => !isGarbageFirmName(String(record.firm_individual ?? '')),
        );
        setResults(selectMonthlyTopFines(usable, MONTHLY_TOP_FINES_LIMIT));
      })
      .catch(() => {
        if (active) setError(true);
      });

    return () => { active = false; };
  }, [month, year]);

  return { results, error, month, year, now };
}

function monthlyFineSource(record: SearchResult): string | null {
  return record.official_publication_url
    || record.detail_url
    || record.notice_url
    || record.source_url
    || null;
}

function MonthlyTopFinesSection() {
  const { results, error, month, year, now } = useMonthlyTopFines();
  const [showMonth, setShowMonth] = useState(false);
  const phone = useMediaQuery('(max-width: 640px)');
  const insights = useMemo(
    () => (results ? buildMonthlyFineInsights(results) : null),
    [results],
  );
  const monthLabel = new Intl.DateTimeFormat('en-GB', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(now);
  const asAtLabel = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(now);
  const resultCount = results?.length ?? 0;
  const countWord = resultCount === 5 ? 'five' : String(resultCount);
  const monthFinesPath = explorerPath({ year, month, finesOnly: true });

  return (
    <section className="ra-monthly" aria-labelledby="ra-monthly-title">
      <div className="ra-monthly__inner">
        <header className="ra-monthly__head">
          <div>
            <span className="ra-eyebrow">{monthLabel} · up to {asAtLabel}</span>
            <h2 id="ra-monthly-title" className="ra-monthly__title">This month’s largest fines</h2>
            <p className="ra-monthly__lede">
              Five of the largest disclosed penalties from {PUBLIC_REGULATOR_COUNT} regulators.
              Amounts show financial penalties only.
            </p>
          </div>
          <Link className="ra-monthly__view-all" to={monthFinesPath}>
            All fines this month <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </header>

        {error && (
          <p className="ra-monthly__status" role="status">
            This month’s ranking is temporarily unavailable. The full enforcement record is still searchable.
          </p>
        )}

        {!error && !results && (
          <Waiting rows={6}>Loading this month’s largest fines…</Waiting>
        )}

        {!error && results && results.length === 0 && (
          <p className="ra-monthly__status" role="status">
            No disclosed monetary penalties have been published in {monthLabel} yet.
          </p>
        )}

        {!error && results && results.length > 0 && insights && (
          <div className="ra-monthly__content">
            <div className="ra-monthly__showcase">
              <div className="ra-monthly__where">
                <MonthlyFinesMap records={results} />
                <aside className="ra-monthly__analysis" aria-label="What this month tells us">
                  <span className="ra-monthly__analysis-icon" aria-hidden="true">
                    <i /><i /><i />
                  </span>
                  <span className="ra-monthly__analysis-rule" aria-hidden="true" />
                  <span className="ra-monthly__analysis-copy">
                    <strong>What this month tells us</strong>
                    <span>
                      The displayed top {countWord} total is <b>{gbpCompact(insights.total)}</b>.
                      {insights.dominantTheme && insights.dominantThemeCount > 1
                        ? ` ${formatBreachCategory(insights.dominantTheme)} is the clearest shared theme, appearing in ${insights.dominantThemeCount} of ${resultCount} actions.`
                        : ''}
                      {insights.soleCountry
                        ? ` All ${resultCount} were published by ${insights.soleCountry} regulators.`
                        : ` ${insights.regulatorCount} regulators across ${insights.countryCount} jurisdictions feature.`}
                      {' '}The largest represents {insights.largestSharePct}% of the displayed value.
                    </span>
                    {phone
                      ? <details className="ra-monthly__notes"><summary>How these are counted</summary><small>{MONTHLY_COUNTING_NOTE}</small></details>
                      : <small>{MONTHLY_COUNTING_NOTE}</small>}
                  </span>
                  <button type="button" className="ra-monthly__analysis-link" onClick={() => setShowMonth(true)}>
                    See the whole month <ArrowRight size={16} aria-hidden="true" />
                  </button>
                </aside>
              </div>

              <div className="ra-monthly__ranking">
                <nav className="ra-monthly__switcher" aria-label="Explore fines analysis">
                  <span aria-current="page">Top 5 fines</span>
                  <Link to="/regulators">By regulator</Link>
                  <Link to="/topics">By theme</Link>
                </nav>
                <ol className="ra-monthly__list">
                  {results.map((record, index) => {
                    const source = monthlyFineSource(record);
                    const theme = record.breach_categories?.find(isThemeCategory) || record.breach_type || 'Not classified';
                    const firmSearch = `/search?q=${encodeURIComponent(record.firm_individual)}&year=${year}`;
                    return (
                      <li className="ra-monthly__row" key={record.canonical_case_id || record.id}>
                        <span className="ra-monthly__rank" aria-label={`Rank ${index + 1}`}>
                          {String(index + 1).padStart(2, '0')}
                        </span>
                        <RegulatorMark
                          className="ra-monthly__mark"
                          regulator={record.regulator}
                          label={record.regulator_full_name}
                          size="small"
                          decorative={false}
                        />
                        <span className="ra-monthly__case">
                          <Link className="ra-monthly__firm" to={firmSearch}>{record.firm_individual}</Link>
                          <span className="ra-monthly__meta">
                            {record.regulator} · {formatBreachCategory(theme)}
                          </span>
                        </span>
                        <span className="ra-monthly__date">{formatShortDate(record.date_issued)}</span>
                        <span className="ra-monthly__amount">{gbpCompact(monthlyFineAmount(record))}</span>
                        {source ? (
                          <a
                            className="ra-monthly__source"
                            href={source}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Open the official source for ${record.firm_individual}`}
                          >
                            <ArrowRight size={16} aria-hidden="true" />
                          </a>
                        ) : (
                          <Link className="ra-monthly__source" to={firmSearch} aria-label={`Open ${record.firm_individual} in search`}>
                            <ArrowRight size={16} aria-hidden="true" />
                          </Link>
                        )}
                      </li>
                    );
                  })}
                </ol>
              </div>
            </div>
          </div>
        )}
      </div>
      {showMonth && (
        <Suspense fallback={null}>
          <PeriodInsightDialog year={year} month={month} onClose={() => setShowMonth(false)} />
        </Suspense>
      )}
    </section>
  );
}

/* ============================================================================
 * Hero — search-first, real stat tiles, live "try" chips
 * ==========================================================================*/

function HeroSection({ onCountryClick }: { onCountryClick: (iso2: string | null) => void }) {
  const navigate = useNavigate();
  const { data, loading, error } = useWorkspaceOverview({ includeSourceCheck: false });
  const countries = (data?.metrics as { countries?: number } | undefined)?.countries;
  const [query, setQuery] = useState('');
  const [showSuggest, setShowSuggest] = useState(false);

  const regulatorMatches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return PUBLIC_REGULATOR_NAV_ITEMS.filter(
      (r) => r.code.toLowerCase().includes(q) || r.name.toLowerCase().includes(q),
    ).slice(0, 3);
  }, [query]);

  const themeMatches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || !data?.themes) return [];
    return data.themes.filter((t) => t.label.toLowerCase().includes(q)).slice(0, 3);
  }, [query, data?.themes]);

  const hasQuery = query.trim().length > 0;
  const { firms, lookup } = useFirmSuggestions(query, showSuggest);
  const nothingElse = regulatorMatches.length === 0 && themeMatches.length === 0;

  const [showYear, setShowYear] = useState(false);
  const [showGlobe, setShowGlobe] = useState(false);
  const phone = useMediaQuery('(max-width: 640px)');
  const thisYear = new Date().getUTCFullYear();

  const chips = useMemo(() => {
    // The API returns raw enum values (BOOKS_AND_RECORDS, FRAUD). Render the
    // human label but keep querying on the raw value.
    const themeChips = (data?.themes ?? []).filter((t) => isThemeCategory(t.label)).slice(0, 3).map((t) => ({
      label: formatBreachCategory(t.label),
      onClick: () => navigate(`/search?theme=${encodeURIComponent(t.label)}`),
    }));
    return [
      { label: `Fines in ${thisYear}`, onClick: () => setShowYear(true) },
      ...themeChips,
    ].slice(0, 4);
  }, [data?.themes, navigate, thisYear]);

  function goExplorer(overrideQuery?: string) {
    const value = (overrideQuery ?? query).trim();
    setShowSuggest(false);
    navigate(value ? `/search?q=${encodeURIComponent(value)}` : '/search');
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter') goExplorer();
    if (event.key === 'Escape') setShowSuggest(false);
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    goExplorer();
  }

  const globe = (
    <Suspense fallback={<div className="ra-hero__globe-loading">Loading globe…</div>}>
      <GlobeHero
        visualOnly
        onCountryClick={(iso2) => { setShowGlobe(false); onCountryClick(iso2); }}
        figures={{
          actions: data ? data.metrics.count : null,
          countries: typeof countries === 'number' ? countries : null,
          penalties: data ? gbpCompact(data.metrics.total) : null,
          regulatorFeeds: PUBLIC_REGULATOR_COUNT,
        }}
      />
    </Suspense>
  );

  return (
    <section className="ra-hero">
      <div className="ra-hero__inner">
        <div className="ra-hero__content">
          <span className="ra-eyebrow ra-eyebrow--pill">
            <span className="ra-eyebrow__dot" aria-hidden="true" />
            Updated daily from official sources
          </span>
          <h1 className="ra-hero__title">
            Every enforcement action,{' '}
            <br />
            in one searchable record.
          </h1>
          <p className="ra-hero__lede">
            Search {PUBLIC_REGULATOR_COUNT} regulators for the fine, the breach, the firm and the primary
            source, then take the evidence straight into a board pack.
          </p>

          <form className="ra-hero__search" onSubmit={handleSubmit}>
            <div className="ra-hero__search-bar">
              <SearchIcon size={18} className="ra-hero__search-icon" aria-hidden="true" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onFocus={() => setShowSuggest(true)}
                onBlur={() => setTimeout(() => setShowSuggest(false), 150)}
                onKeyDown={handleKeyDown}
                placeholder="Search a firm, regulator or breach theme"
                aria-label="Search enforcement actions"
              />
              <button type="submit" className="ra-hero__search-button">
                Search
              </button>
            </div>

            {showSuggest && hasQuery && (
              <div className="ra-hero__suggest" role="listbox">
                {firms.length > 0 && (
                  <>
                    <div className="ra-hero__suggest-label">Firms and people</div>
                    {firms.map((firm) => (
                      <button key={firm.name} type="button" className="ra-hero__suggest-item" onMouseDown={() => goExplorer(firm.name)}>
                        <span className="ra-hero__suggest-tag">{firm.regulators[0]}</span>
                        <span className="ra-hero__suggest-text">
                          <span className="ra-hero__suggest-title">{firm.name}</span>
                          <span className="ra-hero__suggest-meta">Action by {firm.regulators.join(', ')}</span>
                        </span>
                      </button>
                    ))}
                  </>
                )}
                {regulatorMatches.length > 0 && (
                  <>
                    <div className="ra-hero__suggest-label">Regulators</div>
                    {regulatorMatches.map((r) => (
                      <button
                        key={r.code}
                        type="button"
                        className="ra-hero__suggest-item"
                        onMouseDown={() => navigate(`/search?regulator=${r.code}`)}
                      >
                        <span className="ra-hero__suggest-tag">{r.code}</span>
                        <span className="ra-hero__suggest-text">
                          <span className="ra-hero__suggest-title">{r.name}</span>
                          <span className="ra-hero__suggest-meta">{r.region}</span>
                        </span>
                      </button>
                    ))}
                  </>
                )}
                {themeMatches.length > 0 && (
                  <>
                    <div className="ra-hero__suggest-label">Breach themes</div>
                    {themeMatches.map((t) => (
                      <button
                        key={t.label}
                        type="button"
                        className="ra-hero__suggest-item"
                        onMouseDown={() => navigate(`/search?theme=${encodeURIComponent(t.label)}`)}
                      >
                        <span className="ra-hero__suggest-tag">THEME</span>
                        <span className="ra-hero__suggest-text">
                          <span className="ra-hero__suggest-title">{formatBreachCategory(t.label)}</span>
                          <span className="ra-hero__suggest-meta">{compactCount.format(t.count)} actions</span>
                        </span>
                      </button>
                    ))}
                  </>
                )}
                <button
                  type="button"
                  className="ra-hero__suggest-item ra-hero__suggest-item--all"
                  onMouseDown={() => goExplorer()}
                >
                  Search "{query}" across all enforcement actions →
                </button>
                {nothingElse && lookup === 'looking' && (
                  <div className="ra-hero__suggest-empty" role="status">Looking for names…</div>
                )}
                {nothingElse && lookup === 'done' && firms.length === 0 && (
                  <div className="ra-hero__suggest-empty" role="status">
                    No firm, regulator or theme by that name. The search above also looks in the case text.
                  </div>
                )}
              </div>
            )}

            {chips.length > 0 && (
              <div className="ra-hero__chips">
                <span className="ra-hero__chips-label">Try</span>
                {chips.map((chip) => (
                  <button key={chip.label} type="button" className="ra-hero__chip" onClick={chip.onClick}>
                    {chip.label}
                  </button>
                ))}
              </div>
            )}
          </form>

          <div className="ra-hero__stats">
            <StatTile label="regulators covered" value={compactCount.format(PUBLIC_REGULATOR_COUNT)} loading={false} />
            <StatTile
              label="enforcement actions"
              value={data ? compactCount.format(data.metrics.count) : null}
              loading={loading}
              error={Boolean(error)}
            />
            <StatTile
              label="countries monitored"
              value={typeof countries === 'number' ? compactCount.format(countries) : null}
              loading={loading}
              error={Boolean(error)}
            />
            <StatTile
              label="in penalties tracked"
              value={data ? gbpCompact(data.metrics.total) : null}
              loading={loading}
              error={Boolean(error)}
            />
          </div>
        </div>

        {/* The globe lives IN the hero. It used to sit in its own section
            further down, which left this column empty and gave the page a
            second heading and a second, contradictory set of figures.
            On a phone it opens in a window, and is only downloaded then. */}
        {phone ? (
          <button type="button" className="ra-hero__globe-open" aria-haspopup="dialog" onClick={() => setShowGlobe(true)}>
            <Globe2 size={18} aria-hidden="true" /> See coverage on the globe
          </button>
        ) : (
          <div className="ra-hero__side">{globe}</div>
        )}
      </div>
      {phone && showGlobe && (
        <InsightDialog className="ra-globe-dialog" title="Coverage on the globe" onClose={() => setShowGlobe(false)}>
          <div className="ra-hero__side">{globe}</div>
        </InsightDialog>
      )}
      {showYear && (
        <Suspense fallback={null}>
          <PeriodInsightDialog year={thisYear} onClose={() => setShowYear(false)} />
        </Suspense>
      )}
    </section>
  );
}

function StatTile({
  label,
  value,
  loading,
  error,
}: {
  label: string;
  value: string | null;
  loading: boolean;
  error?: boolean;
}) {
  if (error) return null;
  return (
    <div className="ra-stat-tile">
      <div className={`ra-stat-tile__value${loading || value === null ? ' ra-stat-tile__value--loading' : ''}`}>
        {loading || value === null ? '—' : <Figure value={value} />}
      </div>
      <div className="ra-stat-tile__label">{label}</div>
    </div>
  );
}

/* ============================================================================
 * "Four ways in" — static navigation, no factual claims
 * ==========================================================================*/

const PRODUCT_TOUR_ITEMS = [
  {
    tag: 'SEARCH',
    title: 'Find a firm, fast',
    body: 'Search every tracked regulator by firm, breach theme or amount, and open the primary source in one click.',
    cta: 'Open Enforcement Explorer',
    to: '/search',
  },
  {
    tag: 'FINES',
    title: 'How much, by whom',
    body: 'Totals, medians and the largest fines, broken down by regulator, sector and breach theme.',
    cta: 'Open the fines database',
    to: '/fines',
  },
  {
    tag: 'COUNTRIES',
    title: 'Where the risk sits',
    body: 'Country-level risk reports combining FATF status, sanctions exposure and enforcement activity.',
    cta: 'Browse country risk reports',
    to: '/countries',
  },
  {
    tag: 'BOARD PACK',
    title: 'Take it to committee',
    body: 'Turn a filtered view of the evidence into a board-ready pack with sourced figures.',
    cta: 'Build a board pack',
    to: '/board-pack',
  },
];

function FourWaysInSection() {
  return (
    <section className="ra-tour">
      <div className="ra-tour__inner">
        <h2 className="ra-tour__title">Pick the question you came with</h2>
        <div className="ra-tour__grid">
          {PRODUCT_TOUR_ITEMS.map((item) => (
            <Link key={item.tag} to={item.to} className="ra-tour__card">
              <div className="ra-tour__card-title">{item.title}</div>
              <div className="ra-tour__card-body">{item.body}</div>
              <div className="ra-tour__card-cta">{item.cta}<span aria-hidden="true"> →</span></div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ============================================================================
 * Weekly email (existing DigestSubscribeForm, restyled)
 * ==========================================================================*/

function BriefingSection() {
  const [open, setOpen] = useState(false);
  return (
    <section className="ra-briefing">
      <div className="ra-briefing__inner">
        <div className="ra-briefing__copy">
          <h2 className="ra-briefing__title">The week's enforcement, in one email</h2>
          <p className="ra-briefing__body">
            What was published, which control failed, and the source notice cited underneath. No paywall, no
            marketing, and you can unsubscribe in one click.
          </p>
        </div>
        <button type="button" className="ra-briefing__open" aria-haspopup="dialog" onClick={() => setOpen(true)}>
          Get the weekly email <ArrowRight size={16} aria-hidden="true" />
        </button>
      </div>
      {open && (
        <InsightDialog title="Get the weekly email" onClose={() => setOpen(false)}>
          <DigestSubscribeForm source="homepage_hero" />
        </InsightDialog>
      )}
    </section>
  );
}

/* ============================================================================
 * Research — latest published articles
 * ==========================================================================*/

function ResearchSection() {
  if (LATEST_ARTICLES.length === 0) return null;
  return (
    <section className="ra-research">
      <div className="ra-research__inner">
        <div className="ra-research__head">
          <h2 className="ra-research__title">Latest research</h2>
          <Link to="/blog" className="ra-research__all">
            All {compactCount.format(TOTAL_ARTICLE_COUNT)} articles <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
        <div className="ra-research__grid">
          {LATEST_ARTICLES.map((article, index) => (
            <Link key={article.slug} to={`/blog/${article.slug}`} className="ra-research__card">
              <ArtImage art={LATEST_ART[index]} quiet />
              <div className="ra-research__card-kicker"><b>{article.category}</b><span>{article.date}</span></div>
              <h3>{article.title}</h3>
              <p className="ra-research__card-text">{article.excerpt}</p>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ============================================================================
 * Coverage rail — scrolling regulator logo strip
 * ==========================================================================*/

function CoverageRailSection() {
  const rail = (copy: boolean) => COVERAGE_RAIL_ITEMS.map((r) => (
    <a key={r.code} href={r.overviewPath} className="ra-rail__item" tabIndex={copy ? -1 : undefined}>
      <RegulatorMark regulator={r.code} size="small" decorative />
      {r.code}
    </a>
  ));

  return (
    <section className="ra-rail-section">
      <div className="ra-rail-section__head">
        <div>
          <h2 className="ra-rail-section__title">
            {PUBLIC_REGULATOR_COUNT} regulators across {REGION_COUNT} regions
          </h2>
        </div>
        <Link to="/countries" className="ra-rail-section__cta">
          See the coverage map
        </Link>
      </div>
      <div className="ra-rail-section__track-wrap">
        <div className="ra-rail-section__track">
          <div className="ra-loop">{rail(false)}</div>
          {/* The second copy only keeps the strip moving, so it is not read out or reached by Tab. */}
          <div className="ra-loop" aria-hidden="true">{rail(true)}</div>
        </div>
      </div>
    </section>
  );
}

function QuestionsSection() {
  return (
    <section className="homepage-faq">
      <div className="homepage-faq__container">
        <h2 className="homepage-faq__title">Before you ask</h2>
        <div className="faq-list">
          {HOMEPAGE_FAQS.map((faq) => (
            <FAQItem key={faq.slug} id={faq.slug} question={faq.question} answer={faq.answer} />
          ))}
        </div>
        <div className="homepage-contact__actions">
          <span>Something you need that is not here? Coverage requests, data access, API use and more.</span>
          <Link className="homepage-contact__cta" to="/contact">
            Contact the team <ArrowRight size={15} />
          </Link>
          <a href="mailto:contact@memaconsultants.com">contact@memaconsultants.com</a>
        </div>
      </div>
    </section>
  );
}

/**
 * FAQItem - Expandable FAQ question/answer
 */
function FAQItem({ id, question, answer }: { id: string; question: string; answer: string }) {
  const [isOpen, setIsOpen] = useState(false);
  const panelId = `faq-answer-${id}`;

  return (
    <div
      className={`faq-item ${isOpen ? 'faq-item--open' : ''}`}
    >
      <button
        id={`faq-q-${id}`}
        className="faq-item__question"
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
        aria-controls={panelId}
      >
        <span>{question}</span>
        <span className="faq-item__toggle">{isOpen ? '−' : '+'}</span>
      </button>
      {isOpen && (
        <motion.div
          id={panelId}
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ duration: 0.3 }}
          className="faq-item__answer"
          role="region"
          aria-labelledby={`faq-q-${id}`}
        >
          <p>{answer}</p>
        </motion.div>
      )}
    </div>
  );
}

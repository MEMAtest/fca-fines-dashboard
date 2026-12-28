import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchUnifiedSearch } from '../api.js';
import { transformUnifiedRecord } from '../hooks/useUnifiedData.js';
import { useWorkspaceOverview } from '../hooks/useWorkspaceOverview.js';
import type { FineRecord } from '../types.js';
import { describeFineAmount } from '../utils/fineAmountLabel.js';
import { isGarbageFirmName } from '../utils/firmName.js';
import { formatBreachCategory } from '../utils/labelConversion.js';
import { getRecordThemes } from '../utils/workspaceAnalytics.js';
import { subjectThemes } from '../utils/periodInsight.js';
import { ColumnChart } from './insight/ColumnChart.js';
import { Figure, compactCount, formatShortDate, gbpCompact } from './homeFormat.js';

const PeriodInsightDialog = lazy(() => import('./insight/PeriodInsightDialog.js').then((m) => ({ default: m.PeriodInsightDialog })));

const YEARS_SHOWN = 12;
const RECENT_ACTIONS_LIMIT = 24;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** The same wording for a case's money as the fines and search pages. */
function WeekAmount({ record }: { record: FineRecord }) {
  const { state, value } = describeFineAmount(record);
  return state === 'disclosed'
    ? <span className="ra-week__row-amount-value">{gbpCompact(record.amount)}</span>
    : <span className="ra-week__row-amount-value ra-week__row-amount-value--muted">{value}</span>;
}

/* ============================================================================
 * Ticker — scrolling rail of the most recent enforcement actions
 * ==========================================================================*/

function useRecentActions(limit: number) {
  const [results, setResults] = useState<FineRecord[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    fetchUnifiedSearch({ sortBy: 'date_issued', order: 'desc', limit })
      .then((response) => {
        // Apply the same firm-name sanity check the hub tables use. Without it
        // the homepage advertised scraped junk as enforcement actions:
        // "duurzaam financieel welzijn in Nederland. &copy", "Former
        // Executives", "Boiler Room Operator and Three Entities".
        if (active) {
          setResults(
            response.results
              .filter((r) => !isGarbageFirmName(String(r.firm_individual ?? '')))
              .map((r) => transformUnifiedRecord(r, 'GBP')),
          );
        }
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => { active = false; };
  }, [limit]);

  return { results, error };
}

export function EnforcementTicker() {
  const { results, error } = useRecentActions(RECENT_ACTIONS_LIMIT);
  if (error || !results || results.length === 0) return null;

  const items = results.map((r) => (
    <span className="ra-ticker__item" key={r.id}>
      <span className="ra-ticker__reg">{r.regulator}</span>
      <span className="ra-ticker__firm">{r.firm_individual}</span>
      {describeFineAmount(r).state === 'disclosed' && (
        <span className="ra-ticker__amount">{gbpCompact(r.amount)}</span>
      )}
      <span className="ra-ticker__date">{formatShortDate(r.date_issued)}</span>
    </span>
  ));

  return (
    <section className="ra-ticker" aria-label="Recent enforcement actions">
      <div className="ra-ticker__track">
        <div className="ra-loop">{items}</div>
        {/* The second copy only keeps the strip moving, so it is not read out again. */}
        <div className="ra-loop" aria-hidden="true">{items}</div>
      </div>
    </section>
  );
}

/* ============================================================================
 * "This week in enforcement" + "the record so far"
 * ==========================================================================*/

export function WeeklyEnforcementSection() {
  const { data, loading, error } = useWorkspaceOverview({ includeSourceCheck: false });
  const { results: recent, error: recentError } = useRecentActions(RECENT_ACTIONS_LIMIT);

  const weekly = useMemo(() => {
    if (!recent) return null;
    const cutoff = Date.now() - WEEK_MS;
    const withinWeek = recent.filter((r) => {
      const t = new Date(r.date_issued).getTime();
      return Number.isFinite(t) && t >= cutoff;
    });
    const usable = withinWeek.length >= 3 ? withinWeek : recent;
    const isThisWeek = withinWeek.length >= 3;
    const regulatorCount = new Set(usable.map((r) => r.regulator)).size;
    // We only load the newest few, so a full page means there may be more.
    const actionCount = `${usable.length}${withinWeek.length === recent.length ? '+' : ''}`;
    return { rows: usable.slice(0, 6), isThisWeek, actionCount, regulatorCount };
  }, [recent]);

  const topThemes = useMemo(() => {
    // "Monetary penalty" is the kind of notice, not what the firm did, so it is not a theme.
    const subjects = subjectThemes(data?.themes ?? [], 30).sort((a, b) => b.amount - a.amount).slice(0, 5);
    const max = subjects[0]?.amount ?? 0;
    return subjects.map((theme) => ({ ...theme, pct: max ? Math.round((theme.amount / max) * 100) : 0 }));
  }, [data?.themes]);

  const thisYear = new Date().getUTCFullYear();
  const years = (data?.yearly ?? []).filter((row) => row.year > thisYear - YEARS_SHOWN && row.year <= thisYear);
  const [openYear, setOpenYear] = useState<number | null>(null);

  return (
    <section className="ra-week">
      <div className="ra-week__inner">
        <div className="ra-week__feed">
          <div className="ra-week__feed-head">
            <span className="ra-eyebrow ra-eyebrow--dot">This week in enforcement</span>
          </div>
          {weekly && (
            <h2 className="ra-week__feed-title">
              {weekly.isThisWeek
                ? `${weekly.actionCount} actions from ${weekly.regulatorCount} regulators`
                : 'Latest enforcement actions'}
            </h2>
          )}
          <p className="ra-week__feed-body">
            {weekly?.isThisWeek
              ? 'The most recently published enforcement actions from every regulator we cover.'
              : 'No new actions have been published in the last 7 days — here is the most recent activity.'}
          </p>

          {recentError && <p className="ra-week__empty">Recent actions are temporarily unavailable.</p>}

          {weekly && weekly.rows.length > 0 && (
            <div className="ra-week__list">
              {weekly.rows.map((row) => (
                <Link key={row.id} to={`/search?q=${encodeURIComponent(row.firm_individual)}`} className="ra-week__row">
                  <span className="ra-week__row-reg">{row.regulator}</span>
                  <span className="ra-week__row-mid">
                    <span className="ra-week__row-firm">{row.firm_individual}</span>
                    <span className="ra-week__row-theme">
                      {formatBreachCategory(getRecordThemes(row)[0] ?? '')} · {formatShortDate(row.date_issued)}
                    </span>
                  </span>
                  <span className="ra-week__row-amount">
                    <WeekAmount record={row} />
                  </span>
                </Link>
              ))}
            </div>
          )}

          <p className="ra-week__footnote">
            Amounts shown in GBP, converted at the exchange rate on the date of the notice.
          </p>
          <Link to="/search" className="ra-week__cta">
            Search all enforcement actions →
          </Link>
        </div>

        <div className="ra-week__record">
          <span className="ra-eyebrow">The record so far</span>
          {error && <p className="ra-week__empty">Exact totals are temporarily unavailable.</p>}
          {!error && (
            <>
              <div className={`ra-week__total${loading || !data ? ' ra-week__total--loading' : ''}`}>
                {loading || !data ? '—' : <Figure value={gbpCompact(data.metrics.total)} />}
              </div>
              <div className="ra-week__total-sub">
                {loading || !data
                  ? 'loading the current total…'
                  : `in fines and payment orders, from ${compactCount.format(data.metrics.count)} actions we have on record`}
              </div>

              {years.length > 1 && (
                <div className="ra-week__years">
                  <h3>Year by year</h3>
                  <ColumnChart
                    caption="Fines and payment orders by year"
                    items={years.map((row) => ({
                      key: String(row.year),
                      label: `’${String(row.year).slice(2)}`,
                      name: row.year === thisYear ? `${row.year} so far` : String(row.year),
                      value: row.amount,
                      detail: `${compactCount.format(row.count)} actions`,
                    }))}
                    format={gbpCompact}
                    onSelect={(key) => setOpenYear(Number(key))}
                    height={150}
                  />
                </div>
              )}

              {data && (
                <dl className="ra-week__facts">
                  <div>
                    <dt>Half of all fines are below</dt>
                    <dd>{gbpCompact(data.metrics.median)}</dd>
                  </div>
                  <div>
                    <dt>Largest single amount{data.metrics.largestFirm ? `, ${data.metrics.largestFirm}` : ''}</dt>
                    <dd>{gbpCompact(data.metrics.largest)}</dd>
                  </div>
                </dl>
              )}

              {topThemes.length > 0 && (
                <>
                  <h3 className="ra-week__themes-head">What the money was for</h3>
                  <div className="ra-week__themes">
                    {topThemes.map((t) => (
                      <Link className="ra-week__theme" key={t.label} to={`/search?theme=${encodeURIComponent(t.label)}&sort=amount_gbp&order=desc`}>
                        <span className="ra-week__theme-name">{t.name}</span>
                        <span className="ra-week__theme-bar">
                          <span className="ra-week__theme-bar-fill" style={{ width: `${t.pct}%` }} />
                        </span>
                        <span className="ra-week__theme-value">{gbpCompact(t.amount)}</span>
                      </Link>
                    ))}
                  </div>
                </>
              )}
              <Link to="/fines" className="ra-week__cta">
                See all fines →
              </Link>
            </>
          )}
        </div>
      </div>
      {openYear !== null && (
        <Suspense fallback={null}>
          <PeriodInsightDialog year={openYear} onClose={() => setOpenYear(null)} />
        </Suspense>
      )}
    </section>
  );
}

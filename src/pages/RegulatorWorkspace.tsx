import { ScopePicker } from "../components/ScopePicker.js";
import { sectorGroup, selectedSector } from "../data/sectorGroups.js";
import { SourceFreshnessNotice } from "../components/SourceFreshnessNotice.js";
import { JurisdictionArt } from "../components/JurisdictionArt.js";
import "../styles/jurisdiction.css";
import { Gavel, Layers, ChartColumn, Trophy, Landmark, CalendarDays, Tags } from "lucide-react";
import { PrintButton } from "../components/PrintBrand.js";
import { PageWatchButton, PageWatchCard } from "../components/PageWatchCard.js";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { ActionDrawer } from "../components/ActionDrawer.js";
import { FineAmount } from "../components/FineAmount.js";
import { ProductWorkspaceShell } from "../components/ProductWorkspaceShell.js";
import RegulatorMark from "../components/RegulatorMark.js";
import {
  LIVE_REGULATOR_NAV_ITEMS,
  getRegulatorCoverage,
} from "../data/regulatorCoverage.js";
import { getCountryByIso2, countrySlug } from "../data/countries.js";
import { isFcaCourtOutcome } from "../data/fcaFineReportScope.js";
import { fcaSeo, regulatorSeo } from "../data/pageSeo.js";
import { publicRegulatorScope } from "../data/publicRegulatorScope.js";
import { useDebounce } from "../hooks/useDebounce.js";
import { useSEO } from "../hooks/useSEO.js";
import { formatRecordDate } from "../utils/recordDate.js";
import { fineLabel, hasFineAmount, regulatorFigures, rankedBreakdown } from "../utils/regulatorFigures.js";
import { transformUnifiedRecord, useUnifiedData } from "../hooks/useUnifiedData.js";
import { useWorkspaceOverview } from "../hooks/useWorkspaceOverview.js";
import type { FineRecord } from "../types.js";
import {
  buildBreakdown,
  buildYearlyTrend,
  buildMonthlyTrend,
  formatWorkspaceActionCount,
  buildScopeInsight,
  scopeState,
  buildLeadingThemeInsight,
  formatWorkspaceAmount,
  getRecordThemes,
  hasCategory,
  recordsForSelection,
} from "../utils/workspaceAnalytics.js";
import { fetchWorkspaceRecords } from "../utils/fetchWorkspaceRecords.js";
import { getFcaFineCasePath } from "../utils/fcaFineCasePath.js";
import { formatBreachCategory, isThemeCategory, THEME_NOT_RECORDED } from "../utils/labelConversion.js";
import { trackEvent } from "../utils/analytics.js";

export type RegulatorWorkspaceView = "overview" | "actions" | "analytics" | "compare";

interface RegulatorWorkspaceProps { view: RegulatorWorkspaceView; }
interface DrawerState { title: string; description?: string; records: FineRecord[]; }

const CURRENT_YEAR = new Date().getFullYear();

type TableSort = { key: "date" | "firm" | "fine"; direction: "asc" | "desc" };
const defaultSort: TableSort = { key: "date", direction: "desc" };
const largestFirst: TableSort = { key: "fine", direction: "desc" };
function RegulatorTable({ records, onOpen, limit = 8, initialSort = defaultSort, serverSort, onSort }: { initialSort?: TableSort; records: FineRecord[]; onOpen: (record: FineRecord) => void; limit?: number; serverSort?: TableSort; onSort?: (value: TableSort) => void }) {
  const [localSort, setLocalSort] = useState<TableSort>(initialSort);
  const sort = serverSort ?? localSort;
  const setSort = onSort ?? setLocalSort;
  const sorted = useMemo(() => serverSort ? records : records.slice(0,limit).sort((a, b) => {
    const direction = sort.direction === "asc" ? 1 : -1;
    if (sort.key === "date") return direction * a.date_issued.localeCompare(b.date_issued);
    if (sort.key === "firm") return direction * a.firm_individual.localeCompare(b.firm_individual);
    if (hasFineAmount(a) !== hasFineAmount(b)) return hasFineAmount(a) ? -1 : 1;
    return direction * (a.amount - b.amount);
  }), [records, sort, serverSort, limit]);
  const heading = (label: string, key?: "date" | "firm" | "fine") => <th aria-sort={sort.key === key ? (sort.direction === "asc" ? "ascending" : "descending") : undefined}>{key ? <button type="button" className="workspace-table__sort" onClick={() => setSort({ key, direction: sort.key === key ? (sort.direction === "asc" ? "desc" : "asc") : key === "fine" ? "desc" : "asc" })} aria-label={`Sort by ${label}`}>{label}{sort.key === key ? (sort.direction === "asc" ? " ↑" : " ↓") : " ↕"}</button> : label}</th>;
  return <div className="workspace-table-scroll"><table className="workspace-table workspace-table--regulator"><thead><tr>{heading("Date", "date")}{heading("Firm / individual", "firm")}{heading("Theme")}{heading("Breach type")}{heading("Fine", "fine")}</tr></thead><tbody>{sorted.slice(0, limit).map((record) => {
    const casePath = getFcaFineCasePath(record);
  return <tr key={`${record.id ?? record.fine_reference}-${record.date_issued}`} onClick={() => onOpen(record)} tabIndex={0} onKeyDown={(event) => { if (event.key === "Enter") onOpen(record); }}><td>{formatRecordDate(record.date_issued)}</td><td><strong>{record.firm_individual}</strong>{casePath ? <> <Link to={casePath} onClick={(event) => event.stopPropagation()} aria-label={`Open ${record.firm_individual} FCA fine case`} className="workspace-table__case">Case page</Link></> : null}</td><td><span className="workspace-tag">{formatBreachCategory(getRecordThemes(record)[0] ?? "")}</span></td><td>{record.breach_type ? formatBreachCategory(record.breach_type) : "Not classified"}</td><td><FineAmount record={record} /></td></tr>;
  })}</tbody></table></div>;
}

export function RegulatorWorkspace({ view }: RegulatorWorkspaceProps) {
  const { regulatorCode = "fca" } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const coverage = getRegulatorCoverage(regulatorCode);
  const code = coverage?.code ?? regulatorCode.toUpperCase();
  const [series, setSeries] = useState<"Fines" | "Actions">("Fines");
  const [moreFilters, setMoreFilters] = useState(false);
  const [moreMetrics, setMoreMetrics] = useState(false);
  const [registerView, setRegisterView] = useState<"recent" | "largest">("recent");
  const sortKey = searchParams.get("sort");
  const actionSort: TableSort = {
    key: sortKey === "firm" || sortKey === "fine" ? sortKey : "date",
    direction: searchParams.get("order") === "asc" ? "asc" : "desc",
  };
  const sortActions = (value: TableSort) => setSearchParams(current => {
    const next = new URLSearchParams(current);
    next.delete("offset");
    next.set("sort", value.key);
    next.set("order", value.direction);
    return next;
  }, { replace: true });
  const [drawer, setDrawer] = useState<DrawerState | null>(null);
  const yearFilter = searchParams.get("year") || "";
  const selectedYears = useMemo(() => yearFilter.split(",").map(Number).filter((value) => Number.isInteger(value) && value > 0), [yearFilter]);
  const year = selectedYears.length === 1 ? selectedYears[0] : 0;
  const yearSelection: number | number[] | undefined = selectedYears.length === 0 ? undefined : selectedYears.length === 1 ? selectedYears[0] : selectedYears;
  const yearLabel = selectedYears.length ? selectedYears.join(" + ") : "All years";
  const theme = searchParams.get("theme") || "All";
  const sector = selectedSector(searchParams.get("sector"));
  const query = searchParams.get("q") || "";
  const comparisonRegulator = searchParams.get("compare") || (code === "SEC" ? "FCA" : "SEC");
  const pageSize = 50;
  const offset = view === "actions" && /^\d{1,7}$/.test(searchParams.get("offset") ?? "") ? Number(searchParams.get("offset")) : 0;
  const activeSort = view === "actions" ? actionSort : defaultSort;
  const filterSnapshot = useRef<Record<string, string> | null>(null);

  useEffect(() => {
    trackEvent("regulator_workspace_opened", { surface: "regulator_workspace", regulator: code, view });
  }, [code, view]);

  useEffect(() => {
    const next: Record<string, string> = {
      year: selectedYears.length ? "set" : "",
      theme: theme === "All" ? "" : "set",
      sector: sector === "All" ? "" : "set",
      query: query.trim() ? "set" : "",
    };
    const previous = filterSnapshot.current;
    filterSnapshot.current = next;
    if (!previous) return;
    const activeCount = Object.values(next).filter(Boolean).length;
    for (const dimension of Object.keys(next)) {
      if (previous[dimension] === next[dimension]) continue;
      trackEvent("workspace_filter_changed", {
        surface: "regulator_workspace",
        filter_dimension: dimension,
        filter_action: next[dimension] ? "applied" : "cleared",
        filter_count: activeCount,
      });
    }
  }, [code, query, sector, theme, yearFilter]);
  // Reads the live params rather than the render closure's snapshot, so two
  // scope changes made before a re-render cannot drop one another. Same defect
  // as the Enforcement Explorer's filter updater.
  const updateScope = (key: string, value: string | number, emptyValue: string | number) => {
    if (key === "compare" && value !== "") {
      trackEvent("regulator_comparator_changed", { surface: "regulator_workspace", regulator: code, comparator: value });
    } else if (key === "year") {
      trackEvent("regulator_year_changed", { surface: "regulator_workspace", regulator: code, year: value === emptyValue ? undefined : value });
    }
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      if (key !== "offset") next.delete("offset");
      if (value === emptyValue || value === "") next.delete(key);
      else next.set(key, String(value));
      return next;
    }, { replace: true });
  };

  // Search is sent to the server (debounced) so firms older than the latest 500 rows are found.
  const debouncedQuery = useDebounce(query, 300);
  const primary = useUnifiedData({ regulator: code, country: "All", year: yearSelection, currency: "GBP", q: debouncedQuery, maximumRecords: view === "actions" ? pageSize : 500, offset, sortBy: activeSort.key === "firm" ? "firm_individual" : activeSort.key === "fine" ? "amount_gbp" : "date_issued", order: activeSort.direction, breachCategory: theme, sector });
  const comparison = useUnifiedData({ regulator: comparisonRegulator, country: "All", year: yearSelection, currency: "GBP", q: debouncedQuery, maximumRecords: 500, offset, sortBy: "date_issued", order: "desc", breachCategory: theme, sector }, view === "compare");
  // Full-page loader only on the first load for this regulator; later reloads (a new search) keep the search box mounted.
  const loadedFor = useRef<string | null>(null);
  if (!primary.loading) loadedFor.current = code;
  const showInitialLoader = primary.loading && loadedFor.current !== code;
  const searching = primary.loading && loadedFor.current === code;
  const primaryOverview = useWorkspaceOverview({ regulator: code, year: yearSelection, breachCategory: theme, sector, q: debouncedQuery, currency: "GBP" });
  const comparisonOverview = useWorkspaceOverview({ regulator: comparisonRegulator, year: yearSelection, breachCategory: theme, sector, q: debouncedQuery, currency: "GBP" }, view === "compare");

  const records = useMemo(() => primary.fines.filter((record) => {
    if (theme !== "All" && !theme.split(",").some(t=>hasCategory(record, t))) return false;
    if (sector !== "All" && !sector.split(',').includes(sectorGroup(record.firm_category, record.regulator))) return false;
    return true;
  }), [primary.fines, sector, theme]);
  const comparisonRecords = useMemo(() => comparison.fines.filter((record) => {
    if (theme !== "All" && !theme.split(",").some(t=>hasCategory(record, t))) return false;
    if (sector !== "All" && !sector.split(',').includes(sectorGroup(record.firm_category, record.regulator))) return false;
    return true;
  }), [comparison.fines, sector, theme]);

  const overview = primaryOverview.loading || primaryOverview.error ? null : primaryOverview.data;
  const other = comparisonOverview.loading || comparisonOverview.error ? null : comparisonOverview.data;
  const metrics = useMemo(() => regulatorFigures(records, overview), [records, overview]);
  const comparisonMetrics = useMemo(() => regulatorFigures(comparisonRecords, other), [comparisonRecords, other]);
  const money = metrics.hasAmounts;
  const chartRows = useMemo(() => records.map(r => hasFineAmount(r) ? r : { ...r, amount: 0 }), [records]);
  const yearly = useMemo(() => overview?.yearly ?? buildYearlyTrend(chartRows), [overview, chartRows]);
  const themes = useMemo(() => rankedBreakdown((overview?.themes ?? buildBreakdown(chartRows, getRecordThemes, 30)).filter((item) => item.label !== THEME_NOT_RECORDED && isThemeCategory(item.label)), money), [overview, chartRows, money]);
  const sectors = useMemo(() => rankedBreakdown(overview?.sectors ?? buildBreakdown(chartRows, record => [sectorGroup(record.firm_category, record.regulator)], 20), money), [overview, chartRows, money]);
  const actionTypes = useMemo(() => rankedBreakdown(buildBreakdown(chartRows, record => [record.breach_type || "Not classified"], 30), money), [chartRows, money]);
  const recent = useMemo(() => records.slice().sort((a,b) => b.date_issued.localeCompare(a.date_issued)), [records]);
  const top = useMemo(() => money && overview?.largestActions?.length
    ? overview.largestActions.map(r => transformUnifiedRecord(r, "GBP")).filter(hasFineAmount) : metrics.top, [money, overview, metrics]);
  // The selected year limits the search result. Keep the other years selectable.
  const years = useMemo(() => {
    const first = Number(coverage?.years.slice(0, 4));
    const options = new Set(primary.fines.map(record => record.year_issued));
    selectedYears.forEach((selected) => options.add(selected));
    if (first >= 1900) for (let y = CURRENT_YEAR; y >= first; y--) options.add(y);
    return Array.from(options).sort((a,b) => b-a);
  }, [primary.fines, coverage?.years, yearFilter]);
  const themeOptions = (primaryOverview.data?.availableThemes ?? []).filter(isThemeCategory);
  const sectorOptions = primaryOverview.data?.availableSectors ?? [];
  const yearComparison = useMemo(() => {
    const populated = yearly.filter((point) => point.count > 0).slice().sort((left, right) => left.year - right.year);
    const latest = populated[populated.length - 1];
    const previous = latest
      ? populated.find((point) => point.year === latest.year - 1)
      : undefined;
    const change = latest && previous && previous.amount > 0 && latest.amount > 0
      ? ((latest.amount - previous.amount) / previous.amount) * 100
      : null;
    return { latest, previous, change };
  }, [yearly]);

  const currentYearFines = useMemo(() => primary.fines
    .filter((record) => record.year_issued === CURRENT_YEAR && hasFineAmount(record) && !isFcaCourtOutcome(record))
    .sort((left, right) => right.date_issued.localeCompare(left.date_issued)), [primary.fines]);
  const currentYearTotal = useMemo(
    () => currentYearFines.reduce((total, record) => total + record.amount, 0),
    [currentYearFines],
  );
  const isFcaOverview = code === "FCA" && view === "overview";
  // Only quote a year total if the newest-first page includes the whole
  // year. A full page that ends in this year can be a partial result.
  const completeFcaYear = !(primary.total > primary.fines.length) ||
    primary.fines.some(record => record.year_issued < CURRENT_YEAR);
  const showFcaAnswer = isFcaOverview && completeFcaYear && selectedYears.length === 0 && theme === "All" && sector === "All" && !query && !debouncedQuery && !primary.loading && !primary.error;

  useSEO({
    ...(isFcaOverview
      ? fcaSeo(CURRENT_YEAR, !showFcaAnswer ? null : { count: currentYearFines.length, amount: currentYearTotal })
      : view === "overview" && coverage
        ? regulatorSeo(code, coverage)
        : {
          title: `${coverage?.fullName ?? code} ${view} | RegActions`,
          description: `Public enforcement intelligence, penalties and official evidence for ${coverage?.fullName ?? code}.`,
        }),
    keywords: isFcaOverview
      ? `FCA fines, FCA fines ${CURRENT_YEAR}, FCA penalties, Financial Conduct Authority fines, FCA enforcement actions`
      : undefined,
    canonicalPath: `/regulators/${regulatorCode.toLowerCase()}${view === "overview" ? "" : `/${view}`}`,
    ogType: "website",
  });

  if (!coverage || !coverage.dashboardEnabled) return <Navigate to="/regulators" replace />;
  // Cross-link to this regulator's country risk report (fixes the orphaned
  // regulator↔country cluster). Resolved from coverage.countryCode; null if the
  // country has no report so we render no dead link.
  const reportCountry = coverage.countryCode ? getCountryByIso2(coverage.countryCode) : undefined;
  // Every value in this hero comes from the static regulator coverage record,
  // not from the fetched actions, so it can paint immediately. The page used to
  // be replaced wholesale by "Loading {code} actions…" until
  // both the primary and comparison regulators had finished paging — over four
  // seconds warm — leaving the page with no <h1> and no identity until then.
  const regulatorHero = (
        <section className="regulator-workspace__hero">
          <JurisdictionArt iso={coverage.countryCode} />
          <div className="regulator-workspace__identity">
            <div className="regulator-workspace__mark"><RegulatorMark regulator={code} label={coverage.fullName} size="large" surface="dark" decorative /></div>
            <div>
              <span className="regulator-workspace__kicker">{coverage.country} · {coverage.sourceType === "sro" ? "Self-regulatory organisation" : "Financial authority"}</span>
              <h1>{isFcaOverview ? "FCA Fines Database and Enforcement Actions" : `${coverage.fullName} (${code})`}</h1>
              <p><ShieldCheck size={13} /> {isFcaOverview ? "Charts and tables are restricted to this regulator." : `Enforcement decisions and actions by ${code} in ${coverage.country}.`}</p>
              {view === "overview" && !isFcaOverview && <div className="regulator-workspace__answer-links">
                <Link to={year === CURRENT_YEAR ? `/regulators/${regulatorCode}` : `/regulators/${regulatorCode}?year=${CURRENT_YEAR}`}>
                  {year === CURRENT_YEAR ? "See all years" : `${code} actions and fines this year (${CURRENT_YEAR})`} <ArrowRight size={13} />
                </Link>
              </div>}
              {isFcaOverview && !showFcaAnswer && <div className="regulator-workspace__answer-links">
                <Link to={`/topics/fca-fines-${CURRENT_YEAR}`}>FCA fines this year <ArrowRight size={13} /></Link>
              </div>}
            </div>
          </div>
          <div className="regulator-workspace__context">
            <div className="regulator-workspace__country"><span>{coverage.flag}</span><div><small>You are viewing data for</small><strong>{code} · {coverage.country}</strong></div></div>
            <div className="regulator-workspace__scope"><ShieldCheck size={18}/><div><small>Latest action on record</small><strong>{overview?.metrics.latestDate ? formatRecordDate(overview.metrics.latestDate) : recent[0] ? formatRecordDate(recent[0].date_issued) : "—"}</strong></div></div>
            <div className="regulator-workspace__tools">
              <PrintButton className="workspace-button" />
              {view === "overview" && <PageWatchButton path={`/regulators/${regulatorCode}`} />}
            </div>
          </div>
        </section>
  );

  // The register is paged. Until the full summary arrives, the loaded
  // rows cannot support an all-time count, fine total or trend.
  const needsSummary = primary.total > primary.fines.length && !overview?.metrics;
  const needsComparison = view === "compare" && comparison.total > comparison.fines.length && !other?.metrics;
  const waitingForSummary = searching || query !== debouncedQuery || (needsSummary && primaryOverview.loading)
    || (needsComparison && comparisonOverview.loading);
  if (showInitialLoader)
    return (
      <ProductWorkspaceShell scope="regulator" regulatorCode={regulatorCode} title={code}>
        <div className="workspace-page jurisdiction-report">
          {regulatorHero}
          <div className="workspace-loading">Loading {code} actions…</div>
        </div>
      </ProductWorkspaceShell>
    );
  // The loading branch above already paints the hero, for the reason given
  // there; the error branch did not, so a failed fetch replaced the whole page
  // with a bare message. The reader lost every clue about which regulator they
  // were looking at, and the page-integrity gate, which waits for an <h1>, timed
  // out and reported a rendering failure rather than the data failure that had
  // actually happened. The hero comes from the static coverage record, so it can
  // paint whether or not the actions arrive.
  if (primary.error)
    return (
      <ProductWorkspaceShell scope="regulator" regulatorCode={regulatorCode} title={code}>
        <div className="workspace-page jurisdiction-report">
          {regulatorHero}
          <div className="workspace-error" role="alert">
            <p>We couldn't load the enforcement records right now.</p>
            <button type="button" className="workspace-button" onClick={() => window.location.reload()}>
              Try again
            </button>
          </div>
        </div>
      </ProductWorkspaceShell>
    );

  const openSelection = async (selection: {year?: number; month?: number; theme?: string; sector?: string}, title: string) => {
    setDrawer({ title, records: recordsForSelection(records, selection), description: "Finding matching actions…" });
    try {
      const result = await fetchWorkspaceRecords({
        regulator: code,
        q: debouncedQuery || undefined,
        year: selection.year ?? yearSelection,
        month: selection.month,
        breachCategory: selection.theme ?? (theme !== "All" ? theme : undefined),
        sector: selection.sector ?? (sector !== "All" ? sector : undefined),
        sortBy: "date_issued",
        order: "desc",
      });
      setDrawer((current) => current?.title === title ? {
        ...current,
        records: result.records,
        description: result.truncated
          ? `Showing the first ${result.records.length.toLocaleString("en-GB")} of ${result.total.toLocaleString("en-GB")} matching actions.`
          : `${result.total.toLocaleString("en-GB")} matching ${result.total === 1 ? "action" : "actions"} with source evidence where available.`,
      } : current);
    } catch {
      setDrawer((current) => current?.title === title ? { ...current, description: "We could not refresh the list. Showing the matching actions already on this page." } : current);
    }
  };
  const filterCount = [theme !== "All", sector !== "All", !!query].filter(Boolean).length;
  const scopeCtx = { totalRows: primary.fines.length, filtersActive: selectedYears.length > 0 || theme !== "All" || sector !== "All" || query.trim() !== "", error: primaryOverview.error ?? null };
  const sizeLabel = (item: {count: number; amount: number}) =>
    money ? fineLabel(item.amount, item.count) : formatWorkspaceActionCount(item.count);
  const countOnly = !money && metrics.count > 0;
  // BDI's loader assigns a single category to every entry. It cannot support a sector ranking.
  const sectorLeader = code !== "BDI" && sectors.length > 1 && sectors[0]?.label && !/^(unclassified|sector not recorded|unnamed party|firm or individual|final notice|legal entity|company|registered entity)$/i.test(sectors[0].label) ? sectors[0] : null;
  const namedParties = overview?.metrics.affectedFirms ?? new Set(records.map(r => r.firm_individual).filter(Boolean)).size;
  const periods = year ? overview?.monthly ?? buildMonthlyTrend(chartRows) : yearly;
  const trend = periods.map(point => ({ ...point, fine: point.amount > 0 ? point.amount : null }));
  const latestPeriod = trend[trend.length - 1];
  const mostActive = trend.reduce<typeof latestPeriod | undefined>(
    (peak, point) => !peak || point.count >= peak.count ? point : peak, undefined);
  const openPeriod = (point: { year: number; month?: number; label: string }) =>
    openSelection({year:point.year, month:point.month}, `${point.label} ${code} actions`);
  const showFines = money && series === "Fines";
  const chartLabel = (value: number) => showFines ? formatWorkspaceAmount(value) : value.toLocaleString("en-GB");

  return (
    <ProductWorkspaceShell scope="regulator" regulatorCode={regulatorCode} title={code}>
      <div className="workspace-page jurisdiction-report">
        {/* Breadcrumbs come from SiteHeader (which also emits the BreadcrumbList
            JSON-LD). This page used to render a second, near-identical trail. */}

        {regulatorHero}
        <SourceFreshnessNotice code={code} />

        {showFcaAnswer && (
          <section className="regulator-workspace__answer" aria-labelledby="fca-fines-current-year">
            <div className="regulator-workspace__answer-copy">
              <h2 id="fca-fines-current-year">FCA fines in {CURRENT_YEAR}</h2>
              <p>
                {currentYearFines.length ? <strong>{currentYearFines.length.toLocaleString("en-GB")} FCA-issued {currentYearFines.length === 1 ? "fine" : "fines"} totalling £{currentYearTotal.toLocaleString("en-GB", { maximumFractionDigits: 2 })}.</strong> : "No FCA-issued fines with a published amount recorded yet."}
                {" "}Excludes court fines.
              </p>
            </div>
            <div className="regulator-workspace__answer-links">
              <Link to={`/topics/fca-fines-${CURRENT_YEAR}`} aria-label={`View the ${CURRENT_YEAR} monthly report and charts`}>Monthly report <ArrowRight size={13} /></Link>
              <a href={`https://www.fca.org.uk/news/news-stories/${CURRENT_YEAR}-fines`} target="_blank" rel="noopener noreferrer" onClick={() => trackEvent("official_source_opened", { surface: "regulator_workspace", regulator: code, source_status: "official_unverified" })}>FCA official fines page <ExternalLink size={13} /></a>
            </div>
          </section>
        )}

        <section className="workspace-filterbar regulator-controls" aria-label={`${code} filters`}>
          <label>Year<select value={selectedYears.length > 1 ? "multi" : year} onChange={e => updateScope("year", Number(e.target.value), 0)}><option value={0}>All years</option>{selectedYears.length > 1 && <option disabled value="multi">{yearLabel}</option>}{years.map(value => <option key={value} value={value}>{value}</option>)}</select></label>


          <label>Regulator<select value={code} onChange={(event) => navigate(`/regulators/${event.target.value.toLowerCase()}/${view === "overview" ? "" : view}?${searchParams.toString()}`)}><option value={code}>{code}</option>{LIVE_REGULATOR_NAV_ITEMS.filter((item) => item.dashboardEnabled && item.code !== code).map((item) => <option key={item.code} value={item.code}>{item.code}</option>)}</select></label>
          <button type="button" aria-controls="regulator-filters" aria-expanded={moreFilters}
            className="workspace-button regulator-expand" onClick={() => setMoreFilters(!moreFilters)}>
            {moreFilters ? "Hide filters" : "More filters"}{filterCount ? ` (${filterCount})` : ""}
          </button>
          <div id="regulator-filters" className="regulator-controls__more" data-expanded={moreFilters}>
          <ScopePicker label="Breach theme" options={themeOptions} value={theme} format={formatBreachCategory} onChange={next=>updateScope("theme",next,"All")}/>
          <ScopePicker label="Sector" options={sectorOptions} value={sector} onChange={next=>updateScope("sector",next,"All")}/>
          <label>Search<input value={query} onChange={(event) => updateScope("q", event.target.value, "")} placeholder="Firm, person, keyword..." /></label>{searching ? <span className="workspace-searching" role="status" aria-live="polite">Searching…</span> : null}
          </div>
          {selectedYears.length > 0 && <div className="workspace-years"><label>Add year<select value="" onChange={e => updateScope("year", [...selectedYears, Number(e.target.value)].sort((a,b)=>a-b).join(","), "")}><option value="" disabled>Choose year</option>{years.filter(y=>!selectedYears.includes(y)).map(y=><option key={y}>{y}</option>)}</select></label><strong>{yearLabel}</strong><button type="button" className="workspace-button" onClick={()=>updateScope("year","","")}>All years</button></div>}
        </section>

        {waitingForSummary ? (
          <div className="workspace-loading" role="status">Loading the full totals…</div>
        ) : needsSummary || needsComparison ? (
          <div className="workspace-error" role="alert">
            <p>We couldn't load the full totals. Partial figures are not shown.</p>
            <button type="button" className="workspace-button" onClick={() => window.location.reload()}>Try again</button>
          </div>
        ) : <>
        <section className="workspace-assurance-strip" aria-label={`${code} records at a glance`}>
          <div>
            <strong>{code} · {yearLabel}{selectedYears.includes(CURRENT_YEAR) ? " so far" : ""}</strong>
            <small>{metrics.priced.toLocaleString("en-GB")} of {metrics.count.toLocaleString("en-GB")} actions have a fine amount.{code === "FCA" && " Includes court fines."}</small>
          </div>
        </section>
        <section className="workspace-kpis regulator-figures" id="regulator-figures" data-expanded={moreMetrics}>
          <article className="workspace-kpi"><Gavel size={21} aria-hidden="true"/><span>{code === "FCA" ? "FCA and court fines" : `Total ${code} fines`}</span><strong>{fineLabel(metrics.total, metrics.count)}</strong><small>{countOnly ? "No confirmed fine amounts in these records" : "Disclosed fines only"}</small>{view!=="actions" && <Link className="kpi-records" to={`/regulators/${regulatorCode}/actions?${searchParams.toString()}`}>View records →</Link>}</article>
          <article className="workspace-kpi"><Layers size={21} aria-hidden="true"/><span>Number of actions</span><strong>{metrics.count.toLocaleString("en-GB")}</strong><small>Matching current filters</small>{view!=="actions" && <Link className="kpi-records" to={`/regulators/${regulatorCode}/actions?${searchParams.toString()}`}>View actions →</Link>}</article>
          {countOnly ? <>
            <article className="workspace-kpi"><CalendarDays size={21} aria-hidden="true"/><span>Latest {year ? "month" : "year"} on record</span><strong>{latestPeriod?.label ?? "—"}</strong><small>{latestPeriod && formatWorkspaceActionCount(latestPeriod.count)}</small></article>
            <article className="workspace-kpi"><CalendarDays size={21} aria-hidden="true"/><span>Most active {year ? "month" : "year"}</span><strong>{mostActive?.label ?? "—"}</strong><small>{mostActive && formatWorkspaceActionCount(mostActive.count)}</small></article>
          </> : <>
          <article className="workspace-kpi"><ChartColumn size={21} aria-hidden="true"/><span>Median fine</span><strong>{fineLabel(metrics.median, metrics.count)}</strong><small>Disclosed fines only</small></article>
          <article className="workspace-kpi"><Trophy size={21} aria-hidden="true"/><span>Largest fine</span><strong>{fineLabel(metrics.largest?.amount ?? 0, metrics.count)}</strong><small>{metrics.largest?.firm_individual ?? (countOnly ? "No confirmed amount" : scopeState(metrics.count, scopeCtx) === "none_loaded" ? "No actions loaded yet" : "No matching record")}</small></article>
          </>}
          <article className="workspace-kpi"><Landmark size={21} aria-hidden="true"/>{sectorLeader ? <><span>{money ? "Top sector by fine value" : "Top sector by actions"}</span><strong>{sectorLeader.label}</strong><small>{sizeLabel(sectorLeader)}</small></> : <><span>Firms and individuals</span><strong>{namedParties.toLocaleString("en-GB")}</strong><small>Distinct names in these records</small></>}</article>
          {countOnly || selectedYears.length > 0
            ? <article className="workspace-kpi"><Tags size={21} aria-hidden="true"/><span>{money ? "Theme by fine value" : "Theme by actions"}</span><strong>{themes[0] ? formatBreachCategory(themes[0].label) : "Not recorded"}</strong><small>{themes[0] && sizeLabel(themes[0])}</small></article>
            : <article className="workspace-kpi"><TrendingUp size={21} aria-hidden="true"/><span>Change in fine value</span><strong><em>{yearComparison.change === null ? "Not available" : `${yearComparison.change >= 0 ? "+" : ""}${yearComparison.change.toFixed(1)}%`}</em></strong><small>{yearComparison.latest && yearComparison.previous ? `${yearComparison.latest.year}${yearComparison.latest.year === CURRENT_YEAR ? " so far" : ""} vs ${yearComparison.previous.year}` : "Insufficient annual history"}</small></article>}
        </section>

        <button type="button" className="workspace-button regulator-expand" aria-controls="regulator-figures"
          aria-expanded={moreMetrics} onClick={() => setMoreMetrics(!moreMetrics)}>
          {moreMetrics ? "Fewer figures" : "More figures"}
        </button>
        {view === "actions" ? (
          <>
          <section className="workspace-card workspace-card--full"><div className="workspace-card__heading"><h2>{code} enforcement actions</h2><span>Showing {records.length ? offset + 1 : 0}–{Math.min(offset + records.length, primary.total || metrics.count)} of {primary.total || metrics.count}</span></div><RegulatorTable records={records} limit={pageSize} serverSort={actionSort} onSort={sortActions} onOpen={(record) => setDrawer({ title: record.firm_individual, records:[record], description: record.summary })}/><div className="workspace-pagination"><button className="workspace-button" type="button" disabled={offset === 0} onClick={() => updateScope("offset", Math.max(0, offset - pageSize), -1)}>Previous 50</button><button className="workspace-button" type="button" disabled={offset + records.length >= (primary.total || metrics.count)} onClick={() => updateScope("offset", offset + pageSize, -1)}>Next 50</button></div></section>
          </>
        ) : view === "compare" ? (
          <>
          <div className="workspace-grid workspace-grid--regulator">
          <section className="workspace-card workspace-card--full"><div className="workspace-card__heading"><h2>Compare {code} with another regulator</h2><span>Identical filters apply to both regulators</span></div><div className="workspace-filterbar"><label>Primary regulator<select value={code} disabled><option>{code}</option></select></label><label>Comparator<select value={comparisonRegulator} onChange={(event) => updateScope("compare", event.target.value, "")} >{LIVE_REGULATOR_NAV_ITEMS.filter((item) => item.dashboardEnabled && item.code !== code).map((item) => <option key={item.code} value={item.code}>{item.code}</option>)}</select></label><label>Year<select value={year || 0} onChange={event => updateScope("year",Number(event.target.value),0)}><option value={0}>{selectedYears.length > 1 ? yearLabel : "All years"}</option>{years.map(y=><option key={y}>{y}</option>)}</select></label></div><div className="workspace-scope-summary" role="status"><strong>Comparison scope</strong><span>{yearLabel}</span><span>{theme}</span><span>{sector}</span>{query ? <span>Search: {query}</span> : null}</div></section>
            {[{label:code,data:metrics},{label:comparisonRegulator,data:comparisonMetrics}].map((item) => <section className="workspace-card workspace-card--half" key={item.label}><div className="workspace-card__heading"><h2>{item.label}</h2><span>Current comparison scope</span></div><section className="workspace-kpis" style={{gridTemplateColumns:"repeat(2,1fr)",margin:0}}><article className="workspace-kpi"><Gavel size={21} aria-hidden="true"/><span>Total value</span><strong>{fineLabel(item.data.total, item.data.count)}</strong></article><article className="workspace-kpi"><span>Actions</span><strong>{item.data.count}</strong></article><article className="workspace-kpi"><span>Median</span><strong>{fineLabel(item.data.median, item.data.count)}</strong></article><article className="workspace-kpi"><span>Largest</span><strong>{fineLabel(item.data.largest?.amount ?? 0, item.data.count)}</strong></article></section></section>)}
            {top.length > 0 && <section className="workspace-card workspace-card--half"><div className="workspace-card__heading"><h2>{code} top penalties</h2></div><RegulatorTable records={top} limit={8} initialSort={largestFirst} onOpen={(record)=>setDrawer({title:record.firm_individual,records:[record],description:record.summary})}/></section>}
            {comparisonMetrics.top.length > 0 && <section className="workspace-card workspace-card--half"><div className="workspace-card__heading"><h2>{comparisonRegulator} top penalties</h2></div><RegulatorTable records={comparisonMetrics.top} limit={8} initialSort={largestFirst} onOpen={(record)=>setDrawer({title:record.firm_individual,records:[record],description:record.summary})}/></section>}
          </div>
          </>
        ) : (
          <>
            <div className="workspace-grid workspace-grid--regulator regulator-overview">
              {trend.length > 0 && <section className="workspace-card workspace-card--wide regulator-trend">
                <div className="workspace-card__heading">
                  <h2>{code} {showFines ? "fines over time (GBP)" : "actions over time"}</h2>
                  {money && <div className="trend-chart__controls" role="group" aria-label="Chart series">
                    {(["Fines", "Actions"] as const).map(label => (
                      <button key={label} type="button" aria-pressed={series === label}
                        className={`trend-chart__toggle${series === label ? " trend-chart__toggle--on" : ""}`}
                        onClick={() => setSeries(label)}>{label}</button>
                    ))}
                  </div>}
                </div>
              {trend.length === 1 ? <button type="button" className="workspace-card__action" onClick={()=>openPeriod(trend[0])}>{trend[0].label}: {showFines ? fineLabel(trend[0].amount, trend[0].count) : formatWorkspaceActionCount(trend[0].count)} →</button> : <div className="workspace-chart"><ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={{ width: 520, height: 250 }}><AreaChart data={trend} margin={{top:10,right:18,left:6,bottom:0}}><defs><linearGradient id="regulatorArea" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#0FA77D" stopOpacity={.28}/><stop offset="95%" stopColor="#0FA77D" stopOpacity={0}/></linearGradient></defs><CartesianGrid strokeDasharray="3 3"/><XAxis dataKey="label" interval="preserveStartEnd"/><YAxis width="auto" allowDecimals={false} tickFormatter={(value)=>chartLabel(Number(value))}/><Tooltip formatter={(value)=>chartLabel(Number(value))}/><Area isAnimationActive={false} dataKey={showFines ? "fine" : "count"} name={showFines ? "Fines" : "Actions"} dot={{r:3}} type="monotone" stroke="#0B8463" strokeWidth={2.2} fill="url(#regulatorArea)" activeDot={{r:6,onClick:(_event:unknown,payload:any)=>openPeriod(payload.payload)}}/></AreaChart></ResponsiveContainer></div>}
                {trend.length > 1 && <label className="regulator-period">
                  Explore actions
                  <select value="" onChange={event => openPeriod(trend[Number(event.target.value)])}>
                    <option disabled value="">Choose a {year ? "month" : "year"}</option>
                    {trend.map((point, index) => (
                      <option key={point.key} value={index}>{point.label} · {formatWorkspaceActionCount(point.count)}{showFines && ` · ${fineLabel(point.amount, point.count)}`}</option>
                    ))}
                  </select>
                </label>}
              </section>}

              {view === "overview" && <section className="workspace-card"><div className="workspace-card__heading"><h2>What matters now</h2><Sparkles size={15}/></div><p style={{fontSize:12,lineHeight:1.55,color:"#53667a"}}>{countOnly ? `We found ${formatWorkspaceActionCount(metrics.count)} for ${code}, but no confirmed fine amounts. The charts show the number of actions, not the value of fines.` : buildScopeInsight(code, themes[0]?.label, metrics.count, metrics.total, scopeCtx)}</p><ul className="workspace-insights"><li><CheckCircle2 size={14}/><span>{countOnly && themes[0] ? `${formatBreachCategory(themes[0].label)}: ${formatWorkspaceActionCount(themes[0].count)}.` : buildLeadingThemeInsight(themes[0]?.label, themes[0]?.share, metrics.count, scopeCtx)}</span></li><li><CheckCircle2 size={14}/><span>{sectorLeader ? `${sectorLeader.label}: ${sizeLabel(sectorLeader)}.` : `These records name ${namedParties.toLocaleString("en-GB")} distinct firms or individuals.`}</span></li>{money && <li><TrendingUp size={14}/><span>{yearComparison.change === null ? "Two consecutive years with disclosed fines are needed to compare totals." : `Disclosed fines in ${yearComparison.latest?.year}${yearComparison.latest?.year === CURRENT_YEAR ? " so far" : ""} ${yearComparison.change === 0 ? "equal the total for" : `are ${Math.abs(yearComparison.change).toFixed(1)}% ${yearComparison.change > 0 ? "higher" : "lower"} than in`} all of ${yearComparison.previous?.year}.`}</span></li>}</ul></section>}

              <section className="workspace-card"><div className="workspace-card__heading"><h2>Top breach themes</h2><button type="button" className="workspace-card__action" onClick={()=>navigate(`/regulators/${regulatorCode}/actions?${searchParams.toString()}`)}>View actions <ArrowRight size={11}/></button></div><div className="workspace-bars">{!themes.length && <p className="workspace-detail__peers">The records we hold for {code} do not say what each case was about.</p>}{themes.map((item)=><button type="button" className="workspace-bar" key={item.label} onClick={()=>openSelection({theme:item.label},item.label)}><span>{formatBreachCategory(item.label)}</span><div className="workspace-bar__track"><div className="workspace-bar__fill" style={{width:`${Math.max(4,item.share)}%`}}/></div><strong>{sizeLabel(item)}</strong></button>)}</div></section>
            </div>

            <div className="workspace-grid workspace-grid--regulator regulator-register">
              {top.length > 0 && <div className="regulator-register__switch" role="group" aria-label="Register view">
                <button type="button" aria-pressed={registerView === "recent"} onClick={() => setRegisterView("recent")}>Recent actions</button>
                <button type="button" aria-pressed={registerView === "largest"} onClick={() => setRegisterView("largest")}>Largest fines</button>
              </div>}
              <section data-current={registerView === "recent" || !top.length} className={`workspace-card ${top.length ? "workspace-card--half" : "workspace-card--full"}`}><div className="workspace-card__heading"><h2>Recent {code} enforcement actions</h2><Link to={`/regulators/${regulatorCode}/actions?${searchParams.toString()}`} className="workspace-card__action">View all <ArrowRight size={11}/></Link></div><RegulatorTable limit={view === "overview" ? 4 : 8} records={recent} onOpen={(record)=>setDrawer({title:record.firm_individual,records:[record],description:record.summary})}/></section>
              {top.length > 0 && <section data-current={registerView === "largest"} className="workspace-card workspace-card--half"><div className="workspace-card__heading"><h2>Top penalties ({code})</h2><Link className="workspace-card__action" to={`/regulators/${regulatorCode}/actions?${new URLSearchParams({...Object.fromEntries(searchParams),sort:"fine",order:"desc",offset:"0"})}`}>View all <ArrowRight size={11}/></Link></div><RegulatorTable limit={view === "overview" ? 4 : 8} records={top} initialSort={largestFirst} onOpen={(record)=>setDrawer({title:record.firm_individual,records:[record],description:record.summary})}/></section>}

              {money && yearly.length > 1 && <section className="workspace-card workspace-card--full"><div className="workspace-card__heading"><h2>{code} enforcement timeline</h2><span>Actions on record, by year</span></div><div className="reg-hub-timeline">{yearly.map((point) => <button type="button" key={point.year} className="reg-hub-timeline__bar" aria-label={`${point.year}: ${formatWorkspaceActionCount(point.count)}`} onClick={() => openPeriod(point)}><div style={{ height: `${Math.max(6, (point.count / Math.max(1, ...yearly.map((entry) => entry.count))) * 100)}%` }} /><span>{point.year}</span><em>{point.count}</em></button>)}</div></section>}
            </div>

            <details className="regulator-details" open={view === "analytics"}>
            <summary>Sectors, action types and themes</summary>
            <div className="workspace-grid workspace-grid--regulator">
              {code !== "BDI" && <section className="workspace-card"><div className="workspace-card__heading"><h2>{money ? "Fines" : "Actions"} by sector</h2><span>Select to see actions</span></div><div className="workspace-bars">{sectors.map((item)=><button className="workspace-bar" type="button" key={item.label} onClick={()=>openSelection({sector:item.label},item.label)}><span>{item.label}</span><div className="workspace-bar__track"><div className="workspace-bar__fill" style={{width:`${Math.max(4,item.share)}%`}}/></div><strong>{sizeLabel(item)}</strong></button>)}</div></section>}
              <section className="workspace-card"><div className="workspace-card__heading"><h2>{money ? "Fines" : "Actions"} by action type</h2><span>Recent loaded actions only</span></div><div className="workspace-treemap">{actionTypes.slice(0,6).map((item)=><button className="workspace-tile" type="button" key={item.label} onClick={()=>setDrawer({title:formatBreachCategory(item.label),records:records.filter((record)=>(record.breach_type||"Not classified")===item.label)})}><span>{formatBreachCategory(item.label)}</span><strong>{sizeLabel(item)}</strong>{money && <small>{formatWorkspaceActionCount(item.count)}</small>}</button>)}</div></section>
              <section className="workspace-card"><div className="workspace-card__heading"><h2>Themes in these actions</h2></div><ul className="workspace-insights">{!themes.length && <li><CheckCircle2 size={14}/><span>No theme is recorded for these actions.</span></li>}{themes.slice(0,4).map((item)=><li key={item.label}><CheckCircle2 size={14}/><span>{formatBreachCategory(item.label)}: {formatWorkspaceActionCount(item.count)}{money && ` and ${sizeLabel(item)} in disclosed fines`}.</span></li>)}</ul></section>
            </div>

            </details>
            <div className="workspace-grid workspace-grid--regulator">
              <section className="workspace-card workspace-card--half">
                {view === "overview" && <div className="regulator-workspace__watch"><PageWatchCard path={`/regulators/${regulatorCode}`} /></div>}
                {reportCountry && <Link className="regulator-country-link" to={`/countries/${countrySlug(reportCountry)}`}>Country risk report: {reportCountry.name} →</Link>}
                <details className="regulator-details">
                  <summary>About these records</summary>
                  <p>{coverage.fullName} · {coverage.country} · {coverage.years}</p>
                  <p>{formatWorkspaceActionCount(metrics.count)} in this view.{money && " Amounts are in British pounds (GBP)."}</p>
                  <p>{publicRegulatorScope(coverage)}</p>
                  <Link to="/methodology/enforcement">Read the methodology</Link>
                </details>
              </section>
              {coverage.officialSources.length > 0 && (
                <section className="workspace-card workspace-card--half reg-hub-sources" aria-labelledby="regulator-workspace-sources-title">
                  <p className="reg-hub-sources__eyebrow">Official sources</p>
                  <h2 id="regulator-workspace-sources-title">{code} publications</h2>
                  <p className="reg-hub-sources__intro">Read the original decisions and notices from {code}.</p>
                  <div className="reg-hub-sources__grid">
                    {coverage.officialSources.map((source) => (
                      <a key={source.url} href={source.url} target="_blank" rel="noreferrer" className="reg-hub-sources__card" onClick={() => trackEvent("official_source_opened", { surface: "regulator_workspace", regulator: code, source_status: "official_unverified" })}>
                        <div><span>{source.label}</span><small>{source.description}</small></div>
                        <ExternalLink size={18} />
                      </a>
                    ))}
                  </div>
                </section>
              )}
            </div>
          </>
        )}
        </>}
      </div>
      <ActionDrawer open={Boolean(drawer)} title={drawer?.title ?? `${code} actions`} description={drawer?.description} records={drawer?.records ?? []} surface="regulator_workspace" regulator={code} onClose={()=>setDrawer(null)}/>
    </ProductWorkspaceShell>
  );
}

import { sectorGroup, selectedSector } from "../data/sectorGroups.js";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Link, useNavigationType, useSearchParams } from "react-router-dom";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  Clipboard,
  Download,
  ExternalLink,
  Info,
  Search,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import { ActionDrawer } from "../components/ActionDrawer.js";
import { FineAmount } from "../components/FineAmount.js";
import { OutcomeBadge } from "../components/OutcomeBadge.js";
import { ProductWorkspaceShell } from "../components/ProductWorkspaceShell.js";
import { LIVE_REGULATOR_NAV_ITEMS } from "../data/regulatorCoverage.js";
import { useDebounce } from "../hooks/useDebounce.js";
import { useSEO } from "../hooks/useSEO.js";
import { transformUnifiedRecord, useUnifiedData } from "../hooks/useUnifiedData.js";
import { useWorkspaceOverview } from "../hooks/useWorkspaceOverview.js";
import type { FineRecord } from "../types.js";
import {
  buildBreakdown,
  buildContiguousMonthlyWindow,
  buildMonthlyTrend,
  buildYearlyTrend,
  formatWorkspaceActionCount,
  formatWorkspaceAmount,
  NO_ACTIONS_MATCH_COPY,
  getRecordThemes,
  getWorkspaceMetrics,
  recordsForSelection,
} from "../utils/workspaceAnalytics.js";
import { fetchWorkspaceRecords } from "../utils/fetchWorkspaceRecords.js";
import { formatBreachCategory, splitBreachCategories, isActionTypeCategory } from "../utils/labelConversion.js";
import { fineLabel, hasFineAmount, regulatorFigures } from "../utils/regulatorFigures.js";
import { EnforcementTrendChart, type TrendPoint } from "../components/EnforcementTrendChart.js";
import { exportData } from "../utils/export.js";
import { getFcaFineCasePath } from "../utils/fcaFineCasePath.js";
import { displayFirmName } from "../utils/firmName.js";
import { trackEvent } from "../utils/analytics.js";
import {
  fetchUnifiedOverview,
  type UnifiedOverviewParams,
} from "../api.js";

export type FinesWorkspaceView = "overview" | "actions" | "analytics" | "compare";

interface FinesWorkspaceProps {
  view: FinesWorkspaceView;
}

interface DrawerState {
  title: string;
  description?: string;
  records: FineRecord[];
  apply?: () => void;
}

interface ComparisonSummary {
  key: string;
  dimension: string;
  label: string;
  selection: {
    year?: number;
    regulator?: string;
    theme?: string;
  };
  records: FineRecord[];
  metrics: {
    count: number;
    total: number;
  };
}

const CURRENT_YEAR = new Date().getFullYear();
const YEARS = Array.from({ length: Math.max(1, CURRENT_YEAR - 2012) }, (_, index) => CURRENT_YEAR - index);

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

function parseResultPage(value: string | null): number {
  const parsed = Number(value ?? 0);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : 0;
}

function ZoneHeader({ index, title }: { index: string; title: string }) {
  return (
    <div className="workspace-zone-header">
      <span className="workspace-zone-header__index">{index}</span>
      <h2 className="workspace-zone-header__title">{title}</h2>
      <div className="workspace-zone-header__rule" />
    </div>
  );
}

/**
 * The enforcement table, with rows that open in place.
 *
 * The plain five-column table was the weakest part of the most important page:
 * it showed what happened but never why it mattered, and the only way to see
 * more was a side drawer that covered the list you were reading. Expanding
 * inline keeps the row in context, which is what you want when you are working
 * down a list looking for the one that matters.
 *
 * Action and Theme come from splitBreachCategories, not from breach_type —
 * that field holds the raw notice headline and parsing it would be guesswork.
 * Either column shows an em dash when the record carries no value of that kind.
 */
function EnforcementRow({
  record,
  peerCount,
  expanded,
  onToggle,
  onCompare,
}: {
  record: FineRecord;
  peerCount: number;
  expanded: boolean;
  onToggle: () => void;
  onCompare: (theme: string) => void;
}) {
  const { action, theme } = splitBreachCategories(record.breach_categories);
  const casePath = getFcaFineCasePath(record);
  const sourceUrl = record.official_publication_url || record.final_notice_url || record.source_url || null;
  return (
    <>
      <tr
        className={`workspace-table__row${expanded ? " workspace-table__row--open" : ""}`}
        onClick={onToggle}
        tabIndex={0}
        aria-expanded={expanded}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            onToggle();
          }
        }}
      >
        <td>
          <ChevronRight size={13} className={`workspace-table__chevron${expanded ? " workspace-table__chevron--open" : ""}`} aria-hidden="true" />
          <strong>{displayFirmName(record.firm_individual)}</strong>
        </td>
        <td>{action ? formatBreachCategory(action) : "—"}</td>
        <td><span className="workspace-tag">{record.regulator}</span></td>
        <td>{theme ? formatBreachCategory(theme) : "—"}</td>
        <td><div className="workspace-outcome"><OutcomeBadge record={record} /><FineAmount record={record} /></div></td>
        <td className="workspace-table__date">{formatDate(record.date_issued)}</td>
      </tr>
      {expanded && (
        <tr className="workspace-table__detail-row">
          <td colSpan={6}>
            <div className="workspace-detail">
              <p className="workspace-detail__summary">
                {record.summary?.trim() || "No case summary is recorded for this action. Open the official source below for the regulator's own account."}
              </p>
              <div className="workspace-detail__chips">
                {getRecordThemes(record).slice(0, 4).map((value) => (
                  <span className="workspace-tag" key={value}>{formatBreachCategory(value)}</span>
                ))}
              </div>
              {theme && peerCount > 0 && (
                <p className="workspace-detail__peers">
                  {peerCount.toLocaleString("en-GB")} other loaded {peerCount === 1 ? "action on this page shares" : "actions on this page share"} the {formatBreachCategory(theme)} theme.
                </p>
              )}
              <div className="workspace-detail__actions">
                {casePath && <Link to={casePath} onClick={(event) => event.stopPropagation()}>View action</Link>}
                {sourceUrl && (
                  <a href={sourceUrl} target="_blank" rel="noopener noreferrer" onClick={(event) => { event.stopPropagation(); trackEvent("official_source_opened", { surface: "fines_workspace", regulator: record.regulator, source_status: record.source_link_status ?? "official_unverified" }); }}>
                    Official source <ExternalLink size={11} />
                  </a>
                )}
                {theme && (
                  <button type="button" onClick={(event) => { event.stopPropagation(); onCompare(theme); }}>
                    Compare similar cases
                  </button>
                )}
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

function EnforcementTable({
  records,
  limit = 100,
  themeCounts,
  onCompare,
}: {
  records: FineRecord[];
  limit?: number;
  themeCounts: Map<string, number>;
  onCompare: (theme: string) => void;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  return (
    <table className="workspace-table workspace-table--enforcement">
      <thead>
        <tr><th>Entity</th><th>Action</th><th>Regulator</th><th>Theme</th><th>Outcome</th><th>Date</th></tr>
      </thead>
      <tbody>
        {records.slice(0, limit).map((record) => {
          const rowId = `${record.id ?? record.fine_reference}-${record.date_issued}`;
          const { theme } = splitBreachCategories(record.breach_categories);
          // Peers exclude the record itself, and are only ever counted across
          // what this view has loaded — never presented as a global figure.
          const peerCount = theme ? Math.max(0, (themeCounts.get(theme) ?? 0) - 1) : 0;
          return (
            <EnforcementRow
              key={rowId}
              record={record}
              peerCount={peerCount}
              expanded={openId === rowId}
              onToggle={() => setOpenId(openId === rowId ? null : rowId)}
              onCompare={onCompare}
            />
          );
        })}
      </tbody>
    </table>
  );
}

function RecordTable({ records, onOpen, limit = 8 }: { records: FineRecord[]; onOpen: (record: FineRecord) => void; limit?: number }) {
  return (
    <table className="workspace-table">
      <thead><tr><th>Date</th><th>Firm / individual</th><th>Regulator</th><th>Theme</th><th>Amount</th></tr></thead>
      <tbody>
        {records.slice(0, limit).map((record) => (
          <tr key={`${record.id ?? record.fine_reference}-${record.date_issued}`} onClick={() => onOpen(record)} tabIndex={0} onKeyDown={(event) => { if (event.key === "Enter") onOpen(record); }}>
            <td>{formatDate(record.date_issued)}</td>
            <td><strong>{displayFirmName(record.firm_individual)}</strong>{getFcaFineCasePath(record) ? <> <Link to={getFcaFineCasePath(record)!} onClick={(event) => event.stopPropagation()} aria-label={`Open ${record.firm_individual} FCA fine case`}>Case page</Link></> : null}</td>
            <td><span className="workspace-tag">{record.regulator}</span></td>
            <td>{formatBreachCategory(getRecordThemes(record)[0] ?? "")}</td>
            <td><FineAmount record={record} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function FinesWorkspace({ view }: FinesWorkspaceProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigationType = useNavigationType();
  const [drawer, setDrawer] = useState<DrawerState | null>(null);
  const [compareMode, setCompareMode] = useState(view === "compare");
  const [moreFilters, setMoreFilters] = useState(false);
  const [selectedYears, setSelectedYears] = useState<number[]>(() =>
    searchParams.get("years")?.split(",").map(Number).filter(Boolean).slice(0, 3) ?? [],
  );
  const [selectedRegulators, setSelectedRegulators] = useState<string[]>(() =>
    searchParams.get("regulators")?.split(",").filter(Boolean).slice(0, 5) ?? [],
  );
  const [selectedThemes, setSelectedThemes] = useState<string[]>(() =>
    searchParams.get("themes")?.split(",").filter(Boolean).slice(0, 5) ?? [],
  );
  const [period, setPeriod] = useState(searchParams.get("year") || "");
  const periodYears = useMemo(() => [...new Set(period.split(",").map(Number).filter(y => YEARS.includes(y)))], [period]);
  const year = periodYears.length === 1 ? periodYears[0] : 0;
  const yearParam = year || (periodYears.length ? periodYears : undefined);
  const setYear = (value: number) => setPeriod(value ? String(value) : "");
  const [ordering, setOrdering] = useState("newest");
  const [regulator, setRegulator] = useState(searchParams.get("regulator") ?? "All");
  const [country, setCountry] = useState(searchParams.get("country") ?? "All");
  const [theme, setTheme] = useState(searchParams.get("theme") ?? "All");
  const [sector, setSector] = useState(selectedSector(searchParams.get("sector")));
  const [outcome, setOutcome] = useState(searchParams.get("outcome") ?? "All");
  const [query, setQuery] = useState(searchParams.get("q") ?? "");
  const [page, setPage] = useState(() => parseResultPage(searchParams.get("page")));
  const [comparisonRecords, setComparisonRecords] = useState<FineRecord[]>([]);
  const [comparisonTotal, setComparisonTotal] = useState(0);
  const [comparisonTruncated, setComparisonTruncated] = useState(false);
  const [comparisonLoading, setComparisonLoading] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [comparisonSummaries, setComparisonSummaries] = useState<ComparisonSummary[]>([]);
  const filterSnapshot = useRef<Record<string, string> | null>(null);
  const lastPopSearch = useRef<string | null>(null);
  const pendingPopScope = useRef<string | null>(null);
  const pageScope = `${country}|${query}|${outcome}|${regulator}|${sector}|${theme}|${period}`;
  const urlScope = [
    searchParams.get("country") ?? "All",
    searchParams.get("q") ?? "",
    searchParams.get("outcome") ?? "All",
    searchParams.get("regulator") ?? "All",
    selectedSector(searchParams.get("sector")),
    searchParams.get("theme") ?? "All",
    searchParams.get("year") || "",
  ].join("|");
  const previousPageScope = useRef<string | null>(null);

  useEffect(() => {
    const serialized = searchParams.toString();
    if (navigationType !== "POP" || lastPopSearch.current === serialized) return;
    lastPopSearch.current = serialized;
    pendingPopScope.current = urlScope;
    setPeriod(searchParams.get("year") || "");
    setRegulator(searchParams.get("regulator") ?? "All");
    setCountry(searchParams.get("country") ?? "All");
    setTheme(searchParams.get("theme") ?? "All");
    setSector(selectedSector(searchParams.get("sector")));
    setOutcome(searchParams.get("outcome") ?? "All");
    setQuery(searchParams.get("q") ?? "");
    setSelectedYears(searchParams.get("years")?.split(",").map(Number).filter(Number.isSafeInteger).slice(0, 3) ?? []);
    setSelectedRegulators(searchParams.get("regulators")?.split(",").filter(Boolean).slice(0, 5) ?? []);
    setSelectedThemes(searchParams.get("themes")?.split(",").filter(Boolean).slice(0, 5) ?? []);
    setPage(parseResultPage(searchParams.get("page")));
  }, [navigationType, searchParams]);

  useEffect(() => {
    trackEvent("fines_workspace_opened", { surface: "fines_workspace", view });
    if (view === "compare") {
      trackEvent("comparison_mode_entered", { surface: "fines_workspace" });
    }
  }, [view]);

  useEffect(() => {
    const next: Record<string, string> = {
      country: country === "All" ? "" : "set",
      regulator: regulator === "All" ? "" : "set",
      year: year ? "set" : "",
      theme: theme === "All" ? "" : "set",
      sector: sector === "All" ? "" : "set",
      query: query.trim() ? "set" : "",
      outcome: outcome === "All" ? "" : "set",
    };
    const previous = filterSnapshot.current;
    filterSnapshot.current = next;
    if (!previous) return;
    const activeCount = Object.values(next).filter(Boolean).length;
    for (const dimension of Object.keys(next)) {
      if (previous[dimension] === next[dimension]) continue;
      trackEvent("workspace_filter_changed", {
        surface: "fines_workspace",
        filter_dimension: dimension,
        filter_action: next[dimension] ? "applied" : "cleared",
        filter_count: activeCount,
      });
    }
  }, [country, outcome, query, regulator, sector, theme, year]);

  const seo = view === "overview"
    ? {
        title: "Regulatory Fines Database | Global Enforcement Actions | RegActions",
        description: "Search the RegActions regulatory fines database: compare financial penalties, enforcement actions, breach themes and official source evidence across global regulators.",
        keywords: "regulatory fines, regulatory fines database, financial regulatory penalties, enforcement actions, fines tracker",
      }
    : view === "actions"
      ? {
          title: "Regulatory Enforcement Actions | Search Fines by Regulator | RegActions",
          description: "Search source-linked regulatory enforcement actions by regulator, jurisdiction, year, firm and breach theme across the RegActions evidence base.",
          keywords: "regulatory enforcement actions, enforcement fines, regulator penalties, financial enforcement database",
        }
      : view === "analytics"
        ? {
            title: "Regulatory Fines Analytics | Trends, Themes and Penalties | RegActions",
            description: "Analyse regulatory fines by year, regulator, sector and breach theme, with transparent totals and source-linked enforcement evidence.",
            keywords: "regulatory fines analytics, enforcement trends, regulatory penalty analysis, fines by regulator",
          }
        : {
            title: "Compare Regulatory Fines | Enforcement Benchmarks | RegActions",
            description: "Compare regulatory fines and enforcement activity across years, regulators and breach themes using the RegActions public evidence base.",
            keywords: "compare regulatory fines, regulatory enforcement comparison, regulator benchmarks, penalty comparison",
          };

  useSEO({
    ...seo,
    canonicalPath: `/fines${view === "overview" ? "" : `/${view}`}`,
    ogType: "website",
  });

  // Searching hits the server so firms older than the latest 500 rows are found; the client filter below only refines.
  const debouncedQuery = useDebounce(query, 300);
  const queryPending = query.trim() !== (debouncedQuery ?? "").trim();
  const pageSize = 100;
  const { fines, loading, error, total: serverRecordTotal = 0 } = useUnifiedData({
    regulator, country, year: yearParam, currency: "GBP", q: debouncedQuery,
    sortBy: view !== "actions" ? "date_issued" : ordering === "name" ? "firm_individual" : ordering === "largest" ? "amount_gbp" : "date_issued",
    order: view === "actions" && (ordering === "oldest" || ordering === "name") ? "asc" : "desc",
    breachCategory: theme, sector, outcome, maximumRecords: pageSize, offset: page * pageSize,
  });
  const pageCount = Math.max(1, Math.ceil(serverRecordTotal / pageSize));
  const displayedPage = serverRecordTotal > 0 ? Math.min(page, pageCount - 1) : 0;
  useEffect(() => {
    if (page !== displayedPage) setPage(displayedPage);
  }, [displayedPage, page]);
  // Full-page loader only on the first load. Later reloads (e.g. a new search) keep the page, and the search box, mounted.
  const loadedOnce = useRef(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const overview = useWorkspaceOverview({
    regulator,
    country,
    year: yearParam,
    breachCategory: theme,
    sector,
    q: debouncedQuery,
        outcome: outcome === "All" ? undefined : outcome,
    currency: "GBP",
    includeSourceCheck: false,
  });
  if (!loading && !overview.loading) loadedOnce.current = true;
  const showInitialLoader = !loadedOnce.current && (loading || overview.loading);
  const searching = (loading || overview.loading) && loadedOnce.current;
  const availableThemes = overview.data?.availableThemes ?? [];
  const availableSectors = overview.data?.availableSectors ?? [];

  const countries = useMemo(() => Array.from(new Set(LIVE_REGULATOR_NAV_ITEMS.map((item) => item.countryCode))).sort(), []);
  const filtered = useMemo(() => fines.filter((record) => {
    if (theme !== "All" && !getRecordThemes(record).includes(theme)) return false;
    if (sector !== "All" && sectorGroup(record.firm_category, record.regulator) !== sector) return false;
    if (outcome === "Monetary" && !["disclosed", "undisclosed"].includes(record.monetary_penalty_status ?? "unknown")) return false;
    if (outcome === "Non-monetary" && record.monetary_penalty_status !== "none") return false;
    if (outcome === "Pending and alerts" && !["proceeding", "regulatory_alert"].includes(record.record_class ?? "unknown")) return false;
    return true;
  }), [fines, outcome, sector, theme]);

  useEffect(() => {
    if (pendingPopScope.current === urlScope && pageScope !== urlScope) return;
    if (pendingPopScope.current === urlScope) pendingPopScope.current = null;
    if (previousPageScope.current !== null && previousPageScope.current !== pageScope && urlScope !== pageScope) setPage(0);
    previousPageScope.current = pageScope;
    setExportError(null);
  }, [pageScope, searchParams]);

  const sampleMetrics = useMemo(() => getWorkspaceMetrics(filtered), [filtered]);
  const outcomeBreakdown = useMemo(() => ({
    disclosed: filtered.filter((record) => record.monetary_penalty_status === "disclosed").length,
    undisclosed: filtered.filter((record) => record.monetary_penalty_status === "undisclosed").length,
    nonMonetary: filtered.filter((record) => record.monetary_penalty_status === "none").length,
    pendingAlerts: filtered.filter((record) => ["proceeding", "regulatory_alert"].includes(record.record_class ?? "")).length,
    unknown: filtered.filter((record) => record.monetary_penalty_status === "unknown" && !["proceeding", "regulatory_alert"].includes(record.record_class ?? "")).length,
  }), [filtered]);
  const yearly = useMemo(() => overview.data?.yearly ?? buildYearlyTrend(filtered), [filtered, overview.data?.yearly]);
  const monthly = useMemo(() => (overview.data?.monthly ?? buildMonthlyTrend(filtered)).slice(-36), [filtered, overview.data?.monthly]);
  const actionMonths = useMemo(
    () => buildContiguousMonthlyWindow(monthly, year || undefined),
    [monthly, year],
  );
  // The newest month in the window, and how it moved against the one before.
  // Note this reads the END of the series: the monthly data opens with a
  // 1900-01 bucket for records whose date failed to parse.
  const latestMonth = useMemo(() => actionMonths[actionMonths.length - 1] ?? null, [actionMonths]);
  const monthOverMonth = useMemo(() => {
    const prior = actionMonths[actionMonths.length - 2];
    if (!latestMonth || !prior) {
      return { penalties: null as number | null, actions: null as number | null, priorLabel: "" };
    }
    const pct = (now: number, before: number) => (before > 0 ? ((now - before) / before) * 100 : null);
    return {
      penalties: pct(latestMonth.amount, prior.amount),
      actions: pct(latestMonth.count, prior.count),
      priorLabel: prior.label,
    };
  }, [actionMonths, latestMonth]);

  // How many loaded records share each theme, for the "N other actions in this
  // view" line on an expanded row. Scoped to what is loaded, never global.
  const activeFilters = useMemo(() => {
    const chips: Array<{ key: string; label: string; clear: () => void }> = [];
    if (period) chips.push({ key: "year", label: periodYears.join(" + "), clear: () => setYear(0) });
    if (country !== "All") chips.push({ key: "country", label: country, clear: () => setCountry("All") });
    if (regulator !== "All") chips.push({ key: "regulator", label: regulator, clear: () => setRegulator("All") });
    if (theme !== "All") chips.push({ key: "theme", label: formatBreachCategory(theme), clear: () => setTheme("All") });
    if (sector !== "All") chips.push({ key: "sector", label: sector, clear: () => setSector("All") });
    if (outcome !== "All") chips.push({ key: "outcome", label: outcome, clear: () => setOutcome("All") });
    if (query.trim()) chips.push({ key: "query", label: `"${query.trim()}"`, clear: () => setQuery("") });
    return chips;
  }, [period, periodYears, country, regulator, theme, sector, outcome, query]);

  const themeCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const record of filtered) {
      const { theme } = splitBreachCategories(record.breach_categories);
      if (theme) counts.set(theme, (counts.get(theme) ?? 0) + 1);
    }
    return counts;
  }, [filtered]);

  const allThemes = useMemo(
    () => overview.data?.themes ?? buildBreakdown(filtered, getRecordThemes, 40),
    [filtered, overview.data?.themes],
  );
  const themes = useMemo(() => (overview.data?.themes ?? buildBreakdown(filtered, getRecordThemes, 9)).slice(0, 9), [filtered, overview.data?.themes]);
  const regulators = useMemo(() => (overview.data?.regulators ?? buildBreakdown(filtered, (record) => [record.regulator], 9)).slice(0, 9), [filtered, overview.data?.regulators]);
  const sectors = useMemo(() => (overview.data?.sectors ?? buildBreakdown(filtered, (record) => [sectorGroup(record.firm_category, record.regulator)], 8)).slice(0, 8), [filtered, overview.data?.sectors]);

  // Rank by the same measure the module claims to show, and size each bar
  // against the largest count rather than against `share`, which is share of
  // penalty VALUE. Using it made the bar disagree with the number printed
  // beside it: OCC's 5,598 actions rendered shorter than SEC's 1,803 because
  // the OCC's monetary total is smaller.
  const byActionVolume = <T extends { label: string; count: number }>(items: T[]) => {
    const ranked = items.slice().sort((left, right) => right.count - left.count).slice(0, 5);
    const max = ranked[0]?.count ?? 0;
    return ranked.map((item) => ({
      ...item,
      width: max > 0 ? Math.max(4, (item.count / max) * 100) : 4,
    }));
  };
  // Two corrections here, both visible on the page before this.
  //
  // `themes` is sliced to 9 for the other views, and it arrives sorted by
  // penalty value, so ranking by count within that slice was really "the
  // busiest of the nine most valuable" — SUPERVISORY_SANCTION sat 12th by value
  // with 14,001 actions and never appeared at all. Rank across everything the
  // API returns instead.
  //
  // And the field mixes action types with subject matter, so "Top themes" led
  // with "Monetary Sanction", which is not a theme. Action types are excluded.
  const topThemes = useMemo(
    () => byActionVolume(allThemes.filter((item) => !isActionTypeCategory(item.label))),
    [allThemes],
  );
  const topRegulators = useMemo(() => byActionVolume(regulators), [regulators]);

  const firms = useMemo(() => (overview.data?.firms ?? buildBreakdown(filtered, (record) => [record.firm_individual], 10)).slice(0, 10), [filtered, overview.data?.firms]);

  useEffect(() => {
    const next = new URLSearchParams();
    if (period) next.set("year", period);
    if (regulator !== "All") next.set("regulator", regulator);
    if (country !== "All") next.set("country", country);
    if (theme !== "All") next.set("theme", theme);
    if (sector !== "All") next.set("sector", sector);
    if (outcome !== "All") next.set("outcome", outcome);
    if (query) next.set("q", query);
    if (selectedYears.length) next.set("years", selectedYears.join(","));
    if (selectedRegulators.length) next.set("regulators", selectedRegulators.join(","));
    if (selectedThemes.length) next.set("themes", selectedThemes.join(","));
    if (page) next.set("page", String(page));
    const currentSearch = searchParams.toString();
    if (navigationType === "POP" && pendingPopScope.current === urlScope && urlScope !== pageScope) return;
    if (next.toString() !== currentSearch) setSearchParams(next, { replace: true });
  }, [country, navigationType, outcome, page, pageScope, query, regulator, searchParams, sector, selectedRegulators, selectedThemes, selectedYears, setSearchParams, theme, urlScope, period]);

  const openSelection = async (selection: { year?: number; month?: number; regulator?: string; theme?: string; sector?: string; firm?: string; amountBand?: string; minAmount?: number }, title: string) => {
    const records = recordsForSelection(filtered, selection);
    const apply = selection.month ? undefined : () => {
      if (selection.year) setYear(selection.year);
      if (selection.regulator) setRegulator(selection.regulator);
      if (selection.theme) setTheme(selection.theme);
      setDrawer(null);
    };
    setDrawer({
      title,
      records,
      description: "Loading the complete matching evidence set...",
      apply,
    });
    try {
      const result = await fetchWorkspaceRecords({
        regulator: selection.regulator ?? (regulator !== "All" ? regulator : undefined),
        country: country !== "All" ? country : undefined,
        year: selection.year ?? yearParam,
        month: selection.month,
        breachCategory: selection.theme ?? (theme !== "All" ? theme : undefined),
        sector: selection.sector ?? (sector !== "All" ? sector : undefined),
        outcome: outcome !== "All" ? outcome : undefined,
        q: debouncedQuery || undefined,
        firmName: selection.firm,
        amountBand: selection.amountBand,
        minAmount: selection.minAmount,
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
      setDrawer((current) => current?.title === title ? {
        ...current,
        records: [],
        description: "The complete matching evidence set could not be loaded. Retry the selection or narrow the filters.",
      } : current);
    }
  };

  const toggleLimited = <T,>(items: T[], value: T, maximum: number, setter: (items: T[]) => void, dimension: string) => {
    if (items.includes(value)) {
      const next = items.filter((item) => item !== value);
      setter(next);
      trackEvent("comparison_selection_changed", { surface: "fines_workspace", selection_dimension: dimension, selection_action: "removed", selection_count: next.length });
    } else if (items.length < maximum) {
      const next = [...items, value];
      setter(next);
      trackEvent("comparison_selection_changed", { surface: "fines_workspace", selection_dimension: dimension, selection_action: "added", selection_count: next.length });
    }
  };

  const handleThemeClick = (label: string) => {
    if (compareMode) toggleLimited(selectedThemes, label, 5, setSelectedThemes, "theme");
    else openSelection({ theme: label }, label);
  };
  const handleRegulatorClick = (code: string) => {
    if (compareMode) toggleLimited(selectedRegulators, code, 5, setSelectedRegulators, "regulator");
    else openSelection({ regulator: code }, `${code} actions`);
  };
  const handleYearClick = (value: number) => {
    if (compareMode) toggleLimited(selectedYears, value, 3, setSelectedYears, "year");
    else openSelection({ year: value }, `${value} enforcement actions`);
  };

  const clearComparisonSelections = () => {
    if (selectedYears.length) trackEvent("comparison_selection_changed", { surface: "fines_workspace", selection_dimension: "year", selection_action: "removed", selection_count: 0 });
    if (selectedRegulators.length) trackEvent("comparison_selection_changed", { surface: "fines_workspace", selection_dimension: "regulator", selection_action: "removed", selection_count: 0 });
    if (selectedThemes.length) trackEvent("comparison_selection_changed", { surface: "fines_workspace", selection_dimension: "theme", selection_action: "removed", selection_count: 0 });
    setSelectedYears([]);
    setSelectedRegulators([]);
    setSelectedThemes([]);
  };

  const openComparisonData = () => {
    trackEvent("comparison_data_opened", { surface: "fines_workspace" });
    setDrawer({ title: "Selected comparison data", records: comparisonRecords, description: comparisonTruncated ? `Showing the first ${comparisonRecords.length.toLocaleString("en-GB")} of ${comparisonTotal.toLocaleString("en-GB")} selected actions.` : `${formatWorkspaceActionCount(comparisonTotal)} in the selected comparison, with source evidence where available.` });
  };

  const copyComparisonLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      trackEvent("comparison_link_copied", { surface: "fines_workspace" });
    } catch {
      // Copy is a convenience; do not interrupt the comparison journey.
    }
  };

  const annualMovement = useMemo(() => {
    const populated = yearly.filter((point) => point.count > 0).slice().sort((left, right) => left.year - right.year);
    const latest = populated[populated.length - 1];
    const previous = latest
      ? populated.find((point) => point.year === latest.year - 1) ?? populated[populated.length - 2]
      : undefined;
    const change = latest && previous && previous.amount > 0
      ? ((latest.amount - previous.amount) / previous.amount) * 100
      : null;
    return { latest, previous, change };
  }, [yearly]);
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const hasSelection =
      selectedYears.length > 0 ||
      selectedRegulators.length > 0 ||
      selectedThemes.length > 0;

    if (!hasSelection) {
      setComparisonRecords([]);
      setComparisonTotal(0);
      setComparisonTruncated(false);
      setComparisonSummaries([]);
      setComparisonLoading(false);
      return () => {
        active = false;
      };
    }

    const years = selectedYears.length
      ? selectedYears
      : periodYears.length
        ? periodYears
        : undefined;
    const regulatorsForComparison = selectedRegulators.length
      ? selectedRegulators
      : regulator !== "All"
        ? [regulator]
        : undefined;
    const themesForComparison = selectedThemes.length
      ? selectedThemes
      : theme !== "All"
        ? [theme]
        : undefined;
    const shared: Omit<UnifiedOverviewParams, "year" | "regulator" | "breachCategory"> = {
      country: country !== "All" ? country : undefined,
      sector: sector !== "All" ? sector : undefined,
      q: query || undefined,
      outcome: outcome !== "All" ? outcome : undefined,
      currency: "GBP",
      includeSourceCheck: false,
    };
    const descriptors: Array<Omit<ComparisonSummary, "metrics" | "records">> = [
      ...selectedYears.map((selectedYear) => ({
        key: `year-${selectedYear}`,
        dimension: "Year",
        label: String(selectedYear),
        selection: { year: selectedYear },
      })),
      ...selectedRegulators.map((selectedRegulator) => ({
        key: `regulator-${selectedRegulator}`,
        dimension: "Regulator",
        label: selectedRegulator,
        selection: { regulator: selectedRegulator },
      })),
      ...selectedThemes.map((selectedTheme) => ({
        key: `theme-${selectedTheme}`,
        dimension: "Theme",
        label: formatBreachCategory(selectedTheme),
        selection: { theme: selectedTheme },
      })),
    ];

    setComparisonLoading(true);
    Promise.all([
      fetchWorkspaceRecords({
        regulator: regulatorsForComparison,
        country: shared.country,
        year: years,
        breachCategory: themesForComparison,
        sector: shared.sector,
        q: shared.q,
        outcome: shared.outcome,
        sortBy: "date_issued",
        order: "desc",
      }, "GBP", 10000, { signal: controller.signal }),
      Promise.all(
        descriptors.map((descriptor) =>
          fetchUnifiedOverview({
            ...shared,
            year: descriptor.selection.year ?? years,
            regulator: descriptor.selection.regulator
              ? [descriptor.selection.regulator]
              : regulatorsForComparison,
            breachCategory: descriptor.selection.theme
              ? [descriptor.selection.theme]
              : themesForComparison,
          }),
        ),
      ),
    ])
      .then(([recordResult, summaryResults]) => {
        if (!active) return;
        setComparisonRecords(recordResult.records);
        setComparisonTotal(recordResult.total);
        setComparisonTruncated(recordResult.truncated);
        setComparisonSummaries(
          descriptors.map((descriptor, index) => ({
            ...descriptor,
            metrics: {
              count: summaryResults[index]?.metrics.count ?? 0,
              total: summaryResults[index]?.metrics.total ?? 0,
            },
            records: recordResult.records.filter((record) => {
              if (
                descriptor.selection.year &&
                record.year_issued !== descriptor.selection.year
              ) return false;
              if (
                descriptor.selection.regulator &&
                record.regulator !== descriptor.selection.regulator
              ) return false;
              if (
                descriptor.selection.theme &&
                !getRecordThemes(record).includes(descriptor.selection.theme)
              ) return false;
              return true;
            }),
          })),
        );
      })
      .catch(() => {
        if (!active || controller.signal.aborted) return;
        setComparisonRecords([]);
        setComparisonTotal(0);
        setComparisonTruncated(false);
        setComparisonSummaries([]);
      })
      .finally(() => {
        if (active) setComparisonLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [
    country,
    query,
    outcome,
    regulator,
    sector,
    selectedRegulators,
    selectedThemes,
    selectedYears,
    theme,
    periodYears,
  ]);
  const decisionAnalytics = {
    concentration: overview.data?.metrics.topTenConcentration ?? 0,
    p75: overview.data?.metrics.p75 ?? 0,
    buckets: overview.data?.distribution ?? [],
  };

  // "So what" callouts for the overview zone: derived from the loaded monthly
  // trend and theme breakdown, not invented figures.
  const monthlySoWhat = useMemo(() => {
    if (monthly.length < 2) return null;
    const windowTotal = monthly.reduce((sum, point) => sum + point.amount, 0);
    if (windowTotal <= 0) return null;
    const peak = monthly.slice().sort((left, right) => right.amount - left.amount)[0];
    const share = (peak.amount / windowTotal) * 100;
    if (share < 15) return null;
    return `${peak.label} carries ${share.toFixed(0)}% of the ${monthly.length}-month total in this view. Read the trend on volume as well as value.`;
  }, [monthly]);
  const themeSoWhat = useMemo(() => {
    if (themes.length < 2) return null;
    const byValue = themes[0];
    const byVolume = themes.slice().sort((left, right) => right.count - left.count)[0];
    if (!byValue || !byVolume) return null;
    if (byValue.label === byVolume.label) {
      return `${formatBreachCategory(byValue.label)} leads both fine value and action count in this view — the most concentrated theme by either measure.`;
    }
    return `${formatBreachCategory(byValue.label)} leads by fine value; ${formatBreachCategory(byVolume.label)} leads by number of actions. Benchmarking on value alone under-weights ${formatBreachCategory(byVolume.label)}.`;
  }, [themes]);

  const exact = overview.data?.metrics;
  const metricCount = exact?.count ?? sampleMetrics.count;
  const figures = useMemo(() => regulatorFigures(filtered, overview.data), [filtered, overview.data]);
  const metricTotal = figures.total;
  const countOnly = !figures.hasAmounts && metricCount > 0;
  const metricMedian = figures.median;
  const metricLargest = exact?.largest ?? sampleMetrics.largest?.amount ?? 0;
  const metricLargestFirm = exact?.largestFirm || sampleMetrics.largest?.firm_individual || "No matching action";
  const metricAffectedFirms = exact?.affectedFirms ?? sampleMetrics.affectedFirms;
  // Nothing matches an active search or filter (as opposed to nothing loaded yet).
  // Compare mode has its own selections and keeps its panels.
  const noMatch = !loading && !overview.loading && !overview.error && metricCount === 0 && activeFilters.length > 0
    && !compareMode && view !== "compare";
  const noMatchMessage = query.trim() ? `No actions match "${query.trim()}"` : NO_ACTIONS_MATCH_COPY;

  const exportCurrentEvidence = async () => {
    setExportError(null);
    const exactCount = overview.data?.metrics.count;
    if (exactCount !== undefined && exactCount > 10000) {
      setExportError(`Export not created: ${exactCount.toLocaleString("en-GB")} actions match, above the safe 10,000-record export limit. Narrow the filters and try again.`);
      return;
    }
    try {
      const result = await fetchWorkspaceRecords({
        regulator: regulator !== "All" ? regulator : undefined,
        country: country !== "All" ? country : undefined,
        year: yearParam,
        q: debouncedQuery || undefined,
        breachCategory: theme !== "All" ? theme : undefined,
        sector: sector !== "All" ? sector : undefined,
        outcome: outcome !== "All" ? outcome : undefined,
        sortBy: "date_issued",
        order: "desc",
      }, "GBP", 10000);
      if (result.truncated) {
        setExportError(`Export not created: ${result.total.toLocaleString("en-GB")} actions match, above the safe 10,000-record export limit. Narrow the filters and try again.`);
        return;
      }
      exportData({ filename: "regactions-fines-evidence", format: "csv", records: result.records });
    } catch {
      setExportError("Export not created because the complete matching evidence set could not be loaded. Please retry or narrow the filters.");
    }
  };

  // Rendered by the loading and error branches too. The whole page used to be
  // replaced by "Loading the enforcement workspace..." until 5,000 records had
  // arrived, so the <h1> and the page's identity did not exist for the first
  // few seconds. The heading depends on the route, not on the data, so there is
  // no reason to withhold it.
  //
  // The two actions that consume records ARE withheld while loading: exporting
  // an empty CSV or entering compare mode with nothing to compare would both be
  // worse than a disabled button.
  const pageHeading = (
    <header className={`workspace-page__heading${view === "actions" ? " workspace-page__heading--band" : ""}`}>
      <div>
        <h1>{view === "overview" ? "Regulatory Fines Database" : view === "actions" ? "Regulatory enforcement actions" : view === "analytics" ? "Regulatory fines analytics" : "Compare regulatory fines"}</h1>
        <p>{view === "compare" ? "Select up to three years and five regulators or themes. Normal views open the underlying evidence on click." : "Search global regulatory fines, financial penalties and source-linked enforcement actions in one working view."}</p>
      </div>
      <div className="workspace-page__heading-actions">
        {view === "overview" && <Link className="workspace-button" to={`/topics/fca-fines-${new Date().getUTCFullYear()}`}>FCA fines this year</Link>}
        <Link className="workspace-button workspace-button--primary" to={`/board-pack?from=${encodeURIComponent(`/fines${searchParams.toString() ? `?${searchParams.toString()}` : ""}`)}&fromLabel=Fines%20workspace`}><Sparkles size={15} /> Create board pack</Link>
        <button type="button" className={`workspace-button${compareMode ? " workspace-button--active" : ""}`} disabled={loading} onClick={() => { const next = !compareMode; setCompareMode(next); if (next) trackEvent("comparison_mode_entered", { surface: "fines_workspace" }); }}><SlidersHorizontal size={15} /> {compareMode ? "Exit compare mode" : "Compare selections"}</button>
        <button type="button" className="workspace-button" disabled={loading || overview.loading || queryPending} onClick={() => void exportCurrentEvidence()}><Download size={15} /> Export evidence</button>
      </div>
    </header>
  );

  if (showInitialLoader)
    return (
      <ProductWorkspaceShell scope="fines" title="Fines">
        <div className="workspace-page">
          {pageHeading}
          <div className="workspace-loading">Loading the enforcement workspace...</div>
        </div>
      </ProductWorkspaceShell>
    );
  if (error)
    return (
      <ProductWorkspaceShell scope="fines" title="Fines">
        <div className="workspace-page">
          {pageHeading}
          <div className="workspace-error">{error} <button type="button" className="workspace-card__action" onClick={() => window.location.reload()}>Retry</button></div>
        </div>
      </ProductWorkspaceShell>
    );
  if (overview.error)
    return (
      <ProductWorkspaceShell scope="fines" title="Fines">
        <div className="workspace-page">
          {pageHeading}
          <div className="workspace-error">Exact current-view figures are temporarily unavailable. The workspace has paused rather than substituting totals or charts from the current 100-record page. <button type="button" className="workspace-card__action" onClick={() => window.location.reload()}>Retry</button></div>
        </div>
      </ProductWorkspaceShell>
    );

  const recent = filtered.slice().sort((left, right) => right.date_issued.localeCompare(left.date_issued));
  const top = (overview.data?.largestActions ?? []).map((record) => transformUnifiedRecord(record, "GBP")).filter(hasFineAmount);

  // A zero sum across unknown outcomes is not proof of zero fines. Keep all
  // evidence and drill-downs available, but switch to action counts.
  const activity: TrendPoint[] = view === "analytics" && !year ? yearly : monthly;
  const countBreakdown = (
    heading: string, items: Array<{ label: string; count: number }>,
    onSelect: (label: string) => void, formatLabel: (label: string) => string = label => label,
  ) => items.length > 0 && (
    <section className="workspace-card">
      <div className="workspace-card__heading"><h2>{heading}</h2><span>By number of actions</span></div>
      <div className="workspace-bars">
        {byActionVolume(items).map(item => (
          <button className="workspace-bar" type="button" key={item.label} onClick={() => onSelect(item.label)}>
            <span>{formatLabel(item.label)}</span>
            <div className="workspace-bar__track"><div className="workspace-bar__fill" style={{ width: `${item.width}%` }}/></div>
            <strong>{item.count.toLocaleString("en-GB")}</strong>
          </button>
        ))}
      </div>
    </section>
  );
  const countPanels = countOnly && (
    <div className="workspace-grid">
      {activity.length > 0 && <section className="workspace-card workspace-card--full">
        <div className="workspace-card__heading"><h2>Enforcement activity</h2><span>Select a period to see its actions</span></div>
        <div className="workspace-chart">
          <ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={{ width: 640, height: 250 }}>
            <BarChart data={activity} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="label" interval="preserveStartEnd" />
              <YAxis width="auto" allowDecimals={false} />
              <Tooltip />
              <Bar dataKey="count" name="Actions" fill="#0B8463" isAnimationActive={false}
                onClick={({ payload }) => { if (payload) void openSelection({ year: payload.year, month: payload.month }, `${payload.label} actions`); }} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <details>
          <summary>View counts by period</summary>
          <div className="workspace-treemap">
            {activity.map(point => <button className="workspace-tile" type="button" key={point.key}
              onClick={() => void openSelection({ year: point.year, month: point.month }, `${point.label} actions`)}>
              <span>{point.label}</span><strong>{formatWorkspaceActionCount(point.count)}</strong>
            </button>)}
          </div>
        </details>
      </section>}
      {countBreakdown("Themes", allThemes.filter(item => !isActionTypeCategory(item.label)), handleThemeClick, formatBreachCategory)}
      {countBreakdown("Regulators", overview.data?.regulators ?? regulators, handleRegulatorClick)}
      {countBreakdown("Sectors", overview.data?.sectors ?? sectors, label => void openSelection({ sector: label }, label))}
      {view === "analytics" && countBreakdown("Firms and individuals", overview.data?.firms ?? firms, label => void openSelection({ firm: label }, label))}
      {view !== "actions" && <section className="workspace-card workspace-card--full">
        <div className="workspace-card__heading">
          <h2>Recent enforcement actions</h2>
          <Link className="workspace-card__action" to={`/fines/actions?${searchParams}`}>View all <ArrowRight size={11}/></Link>
        </div>
        <RecordTable records={recent} onOpen={record => setDrawer({ title: record.firm_individual, records: [record], description: record.summary })} />
      </section>}
    </div>
  );

  return (
    <ProductWorkspaceShell scope="fines" title="Fines">
      <div className="workspace-page">
        {/* Breadcrumbs come from SiteHeader (which also emits the BreadcrumbList
            JSON-LD). This page used to render a second, near-identical trail. */}
        {pageHeading}


        {/* Search first, then the four filters people actually reach for.
            Sector sits behind the disclosure: one long row of six gave a rarely
            used control the same prominence as Regulator. */}
        <section className="workspace-filterbar" aria-label="Fines filters">
          <label className="workspace-filterbar__search">
            <span className="sr-only">Search enforcement actions</span>
            <Search size={14} aria-hidden="true" />
            <input ref={searchInputRef} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search firm, person or keyword..." />
          </label>
          {searching ? <span className="workspace-searching" role="status" aria-live="polite">Searching…</span> : null}
          <span className="sr-only" aria-live="polite">{noMatch ? noMatchMessage : ""}</span>
          <label>Jurisdiction<select value={country} onChange={(event) => setCountry(event.target.value)}><option>All</option>{countries.map((value) => <option value={value} key={value}>{value}</option>)}</select></label>
          <label>Regulator<select value={regulator} onChange={(event) => setRegulator(event.target.value)}><option>All</option>{LIVE_REGULATOR_NAV_ITEMS.filter((item) => item.dashboardEnabled).map((item) => <option value={item.code} key={item.code}>{item.code}</option>)}</select></label>
          <label>Year<select value={periodYears.length > 1 ? "multi" : year} onChange={(event) => setYear(Number(event.target.value))}><option value={0}>All years</option>{periodYears.length > 1 && <option disabled value="multi">{periodYears.join(" + ")}</option>}{YEARS.map((value) => <option value={value} key={value}>{value}</option>)}</select></label>
          <label>Theme<select value={theme} onChange={(event) => setTheme(event.target.value)}><option>All</option>{availableThemes.map((value) => <option value={value} key={value}>{formatBreachCategory(value)}</option>)}</select></label>
          <button
            type="button"
            className={`workspace-filterbar__more${moreFilters ? " is-open" : ""}`}
            aria-expanded={moreFilters}
            onClick={() => setMoreFilters((open: boolean) => !open)}
          >
            {moreFilters ? "Fewer filters" : "More filters"}
          </button>
          {moreFilters && (
            <>
              <label className="workspace-filterbar__extra">Sector<select value={sector} onChange={(event) => setSector(event.target.value)}><option>All</option>{availableSectors.map((value) => <option value={value} key={value}>{value}</option>)}</select></label>
              <label className="workspace-filterbar__extra">Outcome<select value={outcome} onChange={(event) => setOutcome(event.target.value)}><option>All</option><option>Monetary</option><option>Non-monetary</option><option>Pending and alerts</option></select></label>
            </>
          )}
          {periodYears.length > 0 && <div className="workspace-years"><label>Add year<select value="" onChange={e=>setPeriod([...periodYears,Number(e.target.value)].sort((a,b)=>a-b).join(","))}><option value="" disabled>Choose year</option>{YEARS.filter(y=>!periodYears.includes(y)).map(y=><option key={y}>{y}</option>)}</select></label></div>}
        </section>
        {exportError ? <div className="workspace-error" role="alert">{exportError}</div> : null}

        {activeFilters.length > 0 && (
          <div className="workspace-chips" aria-label="Active filters">
            {activeFilters.map((chip) => (
              <button type="button" key={chip.key} onClick={chip.clear}>
                {chip.label} <span aria-hidden="true">×</span>
                <span className="sr-only">Remove filter</span>
              </button>
            ))}
            <button type="button" className="workspace-chips__clear" onClick={() => { setYear(0); setCountry("All"); setRegulator("All"); setTheme("All"); setSector("All"); setOutcome("All"); setQuery(""); }}>
              Clear all
            </button>
          </div>
        )}

        {!noMatch && <div className="workspace-outcome-summary" aria-label="Outcome breakdown for the loaded evidence">
          <span><strong>{filtered.length.toLocaleString("en-GB")}</strong> loaded records:</span>
          <span><strong>{outcomeBreakdown.disclosed.toLocaleString("en-GB")}</strong> disclosed fines</span>
          <span><strong>{outcomeBreakdown.undisclosed.toLocaleString("en-GB")}</strong> fines without a usable amount</span>
          <span><strong>{outcomeBreakdown.nonMonetary.toLocaleString("en-GB")}</strong> non-monetary sanctions</span>
          <span><strong>{outcomeBreakdown.pendingAlerts.toLocaleString("en-GB")}</strong> pending cases or alerts</span>
          <span><strong>{outcomeBreakdown.unknown.toLocaleString("en-GB")}</strong> without a confirmed outcome</span>
        </div>}

        {/* A search or filter with no matches says so, rather than showing £0 tiles and empty charts. */}
        {noMatch ? (
          <div className="workspace-no-match">
            <strong>{noMatchMessage}</strong>
            <p>{query.trim() ? "Check the spelling, try part of the firm name, or clear the other filters." : "Clear a filter to widen the view."}</p>
            <button type="button" className="workspace-button" onClick={() => { setYear(0); setCountry("All"); setRegulator("All"); setTheme("All"); setSector("All"); setOutcome("All"); setQuery(""); searchInputRef.current?.focus(); }}>Clear all filters</button>
          </div>
        ) : (<>
        {countOnly ? (
          <section className="workspace-card" aria-label="Key figures">
            <h2>{formatWorkspaceActionCount(metricCount)}</h2>
            <p>Fine amounts are not available for these actions. Figures show the number of actions, not their value.</p>
            <p>{metricAffectedFirms.toLocaleString("en-GB")} firms and individuals</p>
          </section>
        ) : view === "actions" ? (
          <>
            {/* Anchor metric first, then four supporting ones. Six equal boxes
                gave a £55bn total the same weight as a median, so nothing led. */}
            <section className="workspace-metric-strip" aria-label="Key figures">
              <div className="workspace-metric-strip__anchor">
                <span>Total penalties</span>
                <strong>{formatWorkspaceAmount(metricTotal)}</strong>
                {annualMovement.change !== null && (
                  <small className={annualMovement.change < 0 ? "is-down" : "is-up"}>
                    {annualMovement.change >= 0 ? "▲" : "▼"} {Math.abs(annualMovement.change).toFixed(0)}% vs {annualMovement.previous?.year}
                  </small>
                )}
              </div>
              <div className="workspace-metric-strip__rest">
                <div><strong>{metricCount.toLocaleString("en-GB")}</strong><span>Actions</span></div>
                <div><strong>{fineLabel(metricMedian, metricCount)}</strong><span>Median fine</span></div>
                <div><strong>{metricAffectedFirms.toLocaleString("en-GB")}</strong><span>Firms affected</span></div>
                <div><strong>{formatWorkspaceAmount(metricLargest)}</strong><span>Largest fine</span></div>
              </div>
            </section>
            {/* One sentence that reads the numbers, rather than leaving the user
                to. Rendered only when there is a real year-on-year comparison. */}
            {annualMovement.change !== null && annualMovement.previous && (
              <p className="workspace-insight">
                <Info size={14} aria-hidden="true" />
                {metricCount.toLocaleString("en-GB")} actions are recorded, while aggregate penalties are{" "}
                {Math.abs(annualMovement.change).toFixed(0)}%{" "}
                {annualMovement.change < 0 ? "below" : "above"} the {annualMovement.previous.year} comparison period.
              </p>
            )}
          </>
        ) : view !== "overview" ? (
          <section className="workspace-kpis" aria-label="Current view key figures">
            <article className="workspace-kpi"><span>Total fines</span><strong>{formatWorkspaceAmount(metricTotal)}</strong><small>{overview.error ? "Loaded working set" : "Exact current public view"}</small></article>
            <article className="workspace-kpi"><span>Number of actions</span><strong>{metricCount.toLocaleString("en-GB")}</strong><small>Click any chart mark to inspect</small></article>
            <article className="workspace-kpi"><span>Median fine</span><strong>{fineLabel(metricMedian, metricCount)}</strong><small>Less distorted by outliers</small></article>
            <article className="workspace-kpi"><span>Largest fine</span><strong>{formatWorkspaceAmount(metricLargest)}</strong><small>{metricLargestFirm}</small></article>
            <article className="workspace-kpi"><span>Firms affected</span><strong>{metricAffectedFirms.toLocaleString("en-GB")}</strong><small>Distinct firms and individuals</small></article>
            <article className="workspace-kpi"><span>Year-over-year change</span><strong><em>{annualMovement.change === null ? "Not available" : `${annualMovement.change >= 0 ? "+" : ""}${annualMovement.change.toFixed(1)}%`}</em></strong><small>{annualMovement.latest && annualMovement.previous ? `${annualMovement.latest.year} vs ${annualMovement.previous.year}` : "Insufficient annual history"}</small></article>
          </section>
        ) : null}

        {compareMode && (
          <div className="workspace-selection-tray">
            <div className="workspace-selection-tray__chips">
              {selectedYears.map((item) => <button type="button" key={item} onClick={() => toggleLimited(selectedYears, item, 3, setSelectedYears, "year")} aria-label={`Remove year ${item}`}>{item} ×</button>)}
              {selectedRegulators.map((item) => <button type="button" key={item} onClick={() => toggleLimited(selectedRegulators, item, 5, setSelectedRegulators, "regulator")} aria-label={`Remove regulator ${item}`}>{item} ×</button>)}
              {selectedThemes.map((item) => <button type="button" key={item} onClick={() => toggleLimited(selectedThemes, item, 5, setSelectedThemes, "theme")} aria-label={`Remove theme ${item}`}>{item} ×</button>)}
              {!selectedYears.length && !selectedRegulators.length && !selectedThemes.length && <span>Select years, regulators or themes below</span>}
            </div>
            <div className="workspace-selection-tray__actions">
              {(selectedYears.length > 0 || selectedRegulators.length > 0 || selectedThemes.length > 0) && <button type="button" className="workspace-button" onClick={clearComparisonSelections}>Clear</button>}
              <button type="button" className="workspace-button" disabled={comparisonLoading || !comparisonTotal} onClick={openComparisonData}>{comparisonLoading ? "Loading comparison..." : "Open selected data"}</button>
              <button type="button" className="workspace-button workspace-button--primary" onClick={copyComparisonLink}><Clipboard size={14} /> Copy comparison link</button>
            </div>
          </div>
        )}

        {view === "actions" ? (
          <div className="workspace-actions-layout">
            {countOnly ? countPanels : <>
            <section className="workspace-card workspace-card--full">
              <div className="workspace-card__heading">
                <h2>Enforcement activity</h2>
                <span>{year ? `${year} by month` : "Last 12 months in this view"}</span>
              </div>
              <div className="workspace-trend-layout">
                <EnforcementTrendChart
                  data={actionMonths}
                  onSelectMonth={(point: TrendPoint) => openSelection({ year: point.year, month: point.month ?? 0 }, `${point.label} actions`)}
                />
                {latestMonth && (
                  <aside className="workspace-whatchanged" aria-label="Latest month">
                    <div className="workspace-whatchanged__head">
                      <h3>What changed?</h3>
                      <span>{latestMonth.label}</span>
                    </div>
                    <p><strong>{formatWorkspaceActionCount(latestMonth.count)}</strong></p>
                    <p><strong>{formatWorkspaceAmount(latestMonth.amount)}</strong> in penalties</p>
                    {monthOverMonth.penalties !== null && (
                      <p className={`workspace-whatchanged__delta${monthOverMonth.penalties < 0 ? " workspace-whatchanged__delta--down" : ""}`}>
                        {monthOverMonth.penalties >= 0 ? "▲" : "▼"} {Math.abs(monthOverMonth.penalties).toFixed(0)}% penalties vs {monthOverMonth.priorLabel}
                      </p>
                    )}
                    {monthOverMonth.actions !== null && (
                      <p className={`workspace-whatchanged__delta${monthOverMonth.actions < 0 ? " workspace-whatchanged__delta--down" : ""}`}>
                        {monthOverMonth.actions >= 0 ? "▲" : "▼"} {Math.abs(monthOverMonth.actions).toFixed(0)}% actions vs {monthOverMonth.priorLabel}
                      </p>
                    )}
                    <small>The most recent month is often incomplete; regulators publish on a lag.</small>
                  </aside>
                )}
              </div>
            </section>

            <div className="workspace-modules">
              <section className="workspace-card">
                <div className="workspace-card__heading"><h2>Top themes</h2><span>By action volume</span></div>
                <div className="workspace-bars">
                  {topThemes.map((item) => (
                    <button className="workspace-bar" type="button" key={item.label} onClick={() => handleThemeClick(item.label)}>
                      <span>{formatBreachCategory(item.label)}</span>
                      <div className="workspace-bar__track"><div className="workspace-bar__fill" style={{ width: `${item.width}%` }} /></div>
                      <strong>{item.count.toLocaleString("en-GB")}</strong>
                    </button>
                  ))}
                </div>
              </section>
              <section className="workspace-card">
                <div className="workspace-card__heading"><h2>Most active regulators</h2><span>By action volume</span></div>
                <div className="workspace-bars">
                  {topRegulators.map((item) => (
                    <button className="workspace-bar" type="button" key={item.label} onClick={() => handleRegulatorClick(item.label)}>
                      <span>{item.label}</span>
                      <div className="workspace-bar__track"><div className="workspace-bar__fill" style={{ width: `${item.width}%` }} /></div>
                      <strong>{item.count.toLocaleString("en-GB")}</strong>
                    </button>
                  ))}
                </div>
              </section>
              <section className="workspace-card">
                <div className="workspace-card__heading"><h2>Largest actions</h2><span>By disclosed value</span></div>
                <ol className="workspace-largest">
                  {top.slice(0, 3).map((record, index) => (
                    <li key={`${record.id ?? record.fine_reference}-${index}`}>
                      <span className="workspace-largest__rank">{index + 1}</span>
                      <span className="workspace-largest__name">{displayFirmName(record.firm_individual)}</span>
                      <strong>{formatWorkspaceAmount(record.amount)}</strong>
                    </li>
                  ))}
                </ol>
              </section>
            </div>

            </>}
            <section className="workspace-card workspace-card--full">
              <div className="workspace-card__heading"><h2>{metricCount.toLocaleString("en-GB")} enforcement {metricCount === 1 ? "action" : "actions"}</h2><span>{serverRecordTotal.toLocaleString("en-GB")} matching records · {filtered.length ? `${(displayedPage * pageSize + 1).toLocaleString("en-GB")}–${(displayedPage * pageSize + filtered.length).toLocaleString("en-GB")}` : "0"} shown</span></div>
              <label>Sort actions <select value={ordering} onChange={event => { setOrdering(event.target.value); setPage(0); }}>
                <option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="largest">Largest fine first</option><option value="name">Entity A–Z</option>
              </select></label>
              <EnforcementTable records={filtered} limit={100} themeCounts={themeCounts} onCompare={handleThemeClick} />
              <nav className="workspace-pagination" aria-label="Enforcement result pages">
                <button type="button" className="workspace-button" disabled={page === 0 || loading} onClick={() => setPage((current) => Math.max(0, current - 1))}>Previous</button>
                <span>Page {displayedPage + 1} of {pageCount}</span>
                <button type="button" className="workspace-button" disabled={loading || (displayedPage + 1) * pageSize >= serverRecordTotal} onClick={() => setPage(displayedPage + 1)}>Next</button>
              </nav>
            </section>
          </div>
        ) : view === "compare" ? (
          <div className="workspace-grid">
            <section className="workspace-card workspace-card--half"><div className="workspace-card__heading"><h2>Select years</h2><span>Maximum 3</span></div><div className="workspace-treemap">{yearly.slice(-12).map((point) => <button type="button" aria-pressed={selectedYears.includes(point.year)} className={`workspace-tile${selectedYears.includes(point.year) ? " workspace-tile--selected" : ""}`} key={point.year} onClick={() => handleYearClick(point.year)}><span>{point.year}</span><strong>{fineLabel(point.amount, point.count)}</strong><small>{formatWorkspaceActionCount(point.count)}</small></button>)}</div></section>
            <section className="workspace-card workspace-card--half"><div className="workspace-card__heading"><h2>Select regulators</h2><span>Maximum 5</span></div><div className="workspace-treemap">{regulators.map((item) => <button type="button" aria-pressed={selectedRegulators.includes(item.label)} className={`workspace-tile${selectedRegulators.includes(item.label) ? " workspace-tile--selected" : ""}`} key={item.label} onClick={() => handleRegulatorClick(item.label)}><span>{item.label}</span><strong>{fineLabel(item.amount, item.count)}</strong><small>{formatWorkspaceActionCount(item.count)}</small></button>)}</div></section>
            <section className="workspace-card workspace-card--half"><div className="workspace-card__heading"><h2>Select themes</h2><span>Maximum 5</span></div><div className="workspace-treemap">{themes.map((item) => <button type="button" aria-pressed={selectedThemes.includes(item.label)} className={`workspace-tile${selectedThemes.includes(item.label) ? " workspace-tile--selected" : ""}`} key={item.label} onClick={() => handleThemeClick(item.label)}><span>{formatBreachCategory(item.label)}</span><strong>{fineLabel(item.amount, item.count)}</strong><small>{formatWorkspaceActionCount(item.count)}</small></button>)}</div></section>
            <section className="workspace-card workspace-card--half"><div className="workspace-card__heading"><h2>Comparison summary</h2><span>{comparisonLoading ? "Calculating exact totals..." : comparisonSummaries.length ? `${comparisonSummaries.length} selected views` : "Choose at least one view"}</span></div>{comparisonSummaries.length ? <div className="workspace-comparison-cards">{comparisonSummaries.map((item) => <button type="button" aria-label={`${item.dimension} ${item.label}: ${fineLabel(item.metrics.total, item.metrics.count)}, ${formatWorkspaceActionCount(item.metrics.count)}`} key={item.key} onClick={() => setDrawer({ title: `${item.dimension}: ${item.label}`, records: item.records, description: item.records.length < item.metrics.count ? `Showing ${item.records.length.toLocaleString("en-GB")} loaded records from ${formatWorkspaceActionCount(item.metrics.count)} in this comparison view.` : `${formatWorkspaceActionCount(item.metrics.count)} in this comparison view.` })}><small>{item.dimension}</small><strong>{item.label}</strong><span>{fineLabel(item.metrics.total, item.metrics.count)}</span><em>{formatWorkspaceActionCount(item.metrics.count)}</em></button>)}</div> : <p className="workspace-empty-guidance">Select two or more years to compare enforcement activity, or combine years with regulators and themes.</p>}</section>
            <section className="workspace-card workspace-card--full"><div className="workspace-card__heading"><h2>Comparison result</h2><button type="button" className="workspace-card__action" disabled={comparisonLoading || !comparisonTotal} onClick={() => setDrawer({ title: "Selected comparison data", records: comparisonRecords, description: comparisonTruncated ? `Showing the first ${comparisonRecords.length.toLocaleString("en-GB")} of ${comparisonTotal.toLocaleString("en-GB")} selected actions.` : `${formatWorkspaceActionCount(comparisonTotal)} in the selected comparison.` })}>Open all selected data <ArrowRight size={11}/></button></div><RecordTable records={comparisonRecords.slice().sort((a,b) => b.amount-a.amount)} limit={12} onOpen={(record) => setDrawer({ title: record.firm_individual, records: [record], description: record.summary })} /></section>
          </div>
        ) : countOnly ? countPanels : view === "overview" ? (
          <>
            <ZoneHeader index="01" title="Where the value sits" />
            <div className="workspace-hero-band">
              <div>
                <div className="workspace-hero-band__eyebrow">Total fines · current view</div>
                <div className="workspace-hero-band__total">{formatWorkspaceAmount(metricTotal)}</div>
                <div className="workspace-hero-band__meta">
                  <span>{formatWorkspaceActionCount(metricCount)}</span>
                  <span>
                    <em>{annualMovement.change === null ? "Not available" : `${annualMovement.change >= 0 ? "+" : ""}${annualMovement.change.toFixed(1)}%`}</em>{" "}
                    {annualMovement.latest && annualMovement.previous ? `${annualMovement.latest.year} vs ${annualMovement.previous.year}` : "Insufficient annual history"}
                  </span>
                </div>
              </div>
              <div className="workspace-hero-band__kpis">
                <div><span>Median fine</span><strong>{fineLabel(metricMedian, metricCount)}</strong><small>Less distorted by outliers</small></div>
                <div><span>Largest fine</span><strong>{formatWorkspaceAmount(metricLargest)}</strong><small>{metricLargestFirm}</small></div>
                <div><span>Firms affected</span><strong>{metricAffectedFirms.toLocaleString("en-GB")}</strong><small>Distinct firms and individuals</small></div>
                <div><span>Regulators in view</span><strong>{exact?.regulatorsInView ?? 0}</strong><small>Exact current scope</small></div>
              </div>
            </div>

            <ZoneHeader index="02" title="What changed" />
            <div className="workspace-grid">
              <section className="workspace-card workspace-card--half">
                <div className="workspace-card__heading"><h2>Monthly fines trend</h2><span>Click a mark to open its actions</span></div>
                <p className="workspace-chart__hint">Every mark is a drill-down. Filtering is a separate action inside the evidence drawer.</p>
                <div className="workspace-chart">
                  <ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={{ width: 640, height: 250 }}>
                    <BarChart data={monthly} margin={{ top: 10, right: 6, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="label" interval="preserveStartEnd" /><YAxis tickFormatter={(value) => formatWorkspaceAmount(Number(value))} width={62}/><Tooltip formatter={(value) => formatWorkspaceAmount(Number(value))}/>
                      <Bar isAnimationActive={false} className="workspace-chart__click-target" dataKey="amount" fill="#0FA77D" radius={[3,3,0,0]} onClick={(payload: any) => openSelection({ year: Number(payload?.year), month: Number(payload?.month) }, `${payload?.label ?? "Selected period"} actions`)} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                {monthlySoWhat && <div className="workspace-so-what"><span>So what</span><p>{monthlySoWhat}</p></div>}
              </section>

              <section className="workspace-card workspace-card--half">
                <div className="workspace-card__heading"><h2>Top themes by fine value</h2><button type="button" className="workspace-card__action" onClick={() => openSelection({}, "All matching actions")}>View data <ArrowRight size={11}/></button></div>
                <div className="workspace-bars">{themes.slice(0, 7).map((item) => <button className="workspace-bar" type="button" key={item.label} onClick={() => handleThemeClick(item.label)}><span>{formatBreachCategory(item.label)}</span><div className="workspace-bar__track"><div className="workspace-bar__fill" style={{ width: `${Math.max(4, item.share)}%` }}/></div><strong>{fineLabel(item.amount, item.count)}</strong></button>)}</div>
                {themeSoWhat && <div className="workspace-so-what"><span>So what</span><p>{themeSoWhat}</p></div>}
              </section>
            </div>

            <ZoneHeader index="03" title="What to do next" />
            <div className="workspace-grid">
              <section className="workspace-card workspace-card--wide"><div className="workspace-card__heading"><h2>Recent enforcement actions</h2><Link className="workspace-card__action" to="/fines/actions">View all <ArrowRight size={11}/></Link></div><RecordTable records={recent} onOpen={(record) => setDrawer({ title: record.firm_individual, records: [record], description: record.summary })} /></section>
              <section className="workspace-card"><div className="workspace-card__heading"><h2>What matters now</h2><Sparkles size={15}/></div><ul className="workspace-insights"><li><CheckCircle2 size={14}/><span>{themes[0] ? `${formatBreachCategory(themes[0].label)} represents the largest disclosed fine value in this view.` : "No dominant theme in the current view."}</span></li><li><CheckCircle2 size={14}/><span>{regulators[0] ? `${regulators[0].label} is the most active regulator by disclosed value.` : "No regulator activity matches the current filters."}</span></li><li><CheckCircle2 size={14}/><span>{metricLargest ? `${metricLargestFirm} is the largest penalty in scope at ${formatWorkspaceAmount(metricLargest)}.` : "No penalty is in scope."}</span></li><li><Info size={14}/><span>Open records to test each conclusion against the linked official evidence.</span></li></ul></section>
            </div>
          </>
        ) : (
          <div className="workspace-grid">
            <section className={`workspace-card ${view === "analytics" ? "workspace-card--wide" : "workspace-card--half"}`}>
              <div className="workspace-card__heading"><h2>{view === "analytics" ? "Fines over time" : "Monthly fines trend"}</h2><span>Click a mark to open its actions</span></div>
              <p className="workspace-chart__hint">Every mark is a drill-down. Filtering is a separate action inside the evidence drawer.</p>
              <div className="workspace-chart">
                <ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={{ width: 640, height: 250 }}>
                  {view === "analytics" ? (
                    <AreaChart data={yearly} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                      <defs><linearGradient id="workspaceArea" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#0FA77D" stopOpacity={0.25}/><stop offset="95%" stopColor="#0FA77D" stopOpacity={0}/></linearGradient></defs>
                      <CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="label" /><YAxis tickFormatter={(value) => formatWorkspaceAmount(Number(value))} width={62}/><Tooltip formatter={(value) => formatWorkspaceAmount(Number(value))}/>
                      <Area isAnimationActive={false} className="workspace-chart__click-target" type="monotone" dataKey="amount" stroke="#0B8463" strokeWidth={2.2} fill="url(#workspaceArea)" activeDot={{ r: 6, onClick: (_event: unknown, payload: any) => handleYearClick(Number(payload?.payload?.year)) }} />
                    </AreaChart>
                  ) : (
                    <BarChart data={monthly} margin={{ top: 10, right: 6, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="label" interval="preserveStartEnd" /><YAxis tickFormatter={(value) => formatWorkspaceAmount(Number(value))} width={62}/><Tooltip formatter={(value) => formatWorkspaceAmount(Number(value))}/>
                      <Bar isAnimationActive={false} className="workspace-chart__click-target" dataKey="amount" fill="#276de5" radius={[3,3,0,0]} onClick={(payload: any) => openSelection({ year: Number(payload?.year), month: Number(payload?.month) }, `${payload?.label ?? "Selected period"} actions`)} />
                    </BarChart>
                  )}
                </ResponsiveContainer>
              </div>
            </section>

            <section className={`workspace-card ${view === "analytics" ? "" : "workspace-card--half"}`}>
              <div className="workspace-card__heading"><h2>Top themes by fine value</h2><button type="button" className="workspace-card__action" onClick={() => openSelection({}, "All matching actions")}>View data <ArrowRight size={11}/></button></div>
              {view === "analytics" ? <div className="workspace-treemap">{themes.slice(0, 6).map((item) => <button key={item.label} type="button" className={`workspace-tile${selectedThemes.includes(item.label) ? " workspace-tile--selected" : ""}`} onClick={() => handleThemeClick(item.label)}><span>{formatBreachCategory(item.label)}</span><strong>{fineLabel(item.amount, item.count)}</strong><small>{item.share.toFixed(1)}% of theme value</small></button>)}</div> : <div className="workspace-bars">{themes.slice(0, 7).map((item) => <button className="workspace-bar" type="button" key={item.label} onClick={() => handleThemeClick(item.label)}><span>{formatBreachCategory(item.label)}</span><div className="workspace-bar__track"><div className="workspace-bar__fill" style={{ width: `${Math.max(4, item.share)}%` }}/></div><strong>{fineLabel(item.amount, item.count)}</strong></button>)}</div>}
            </section>

            <section className="workspace-card workspace-card--wide"><div className="workspace-card__heading"><h2>{view === "analytics" ? "Largest penalties" : "Recent enforcement actions"}</h2><Link className="workspace-card__action" to="/fines/actions">View all <ArrowRight size={11}/></Link></div><RecordTable records={view === "analytics" ? top : recent} onOpen={(record) => setDrawer({ title: record.firm_individual, records: [record], description: record.summary })} /></section>
            <section className="workspace-card"><div className="workspace-card__heading"><h2>What matters now</h2><Sparkles size={15}/></div><ul className="workspace-insights"><li><CheckCircle2 size={14}/><span>{themes[0] ? `${formatBreachCategory(themes[0].label)} represents the largest disclosed fine value in this view.` : "No dominant theme in the current view."}</span></li><li><CheckCircle2 size={14}/><span>{regulators[0] ? `${regulators[0].label} is the most active regulator by disclosed value.` : "No regulator activity matches the current filters."}</span></li><li><CheckCircle2 size={14}/><span>{metricLargest ? `${metricLargestFirm} is the largest penalty in scope at ${formatWorkspaceAmount(metricLargest)}.` : "No penalty is in scope."}</span></li><li><Info size={14}/><span>Open records to test each conclusion against the linked official evidence.</span></li></ul></section>

            {view === "analytics" && <>
              <section className="workspace-card"><div className="workspace-card__heading"><h2>Fine concentration</h2><span>Exact current view</span></div><button type="button" className="workspace-decision-metric" onClick={() => setDrawer({ title: "Ten largest penalties", records: top, description: `Top disclosed actions from the exact ${metricCount.toLocaleString("en-GB")}-action aggregate scope.` })}><strong>{decisionAnalytics.concentration.toFixed(1)}%</strong><span>of disclosed value sits in the ten largest penalties</span></button></section>
              <section className="workspace-card workspace-card--wide"><div className="workspace-card__heading"><h2>Penalty-size distribution</h2><span>Exact counts · click to inspect</span></div><div className="workspace-distribution">{decisionAnalytics.buckets.map((bucket) => <button type="button" key={bucket.key} onClick={() => openSelection({ amountBand: bucket.key }, bucket.label)}><span>{bucket.label}</span><strong>{bucket.count.toLocaleString("en-GB")}</strong><i style={{height:`${Math.max(5,(bucket.count / Math.max(...decisionAnalytics.buckets.map((item) => item.count),1))*100)}%`}}/></button>)}</div></section>
              <section className="workspace-card workspace-card--wide"><div className="workspace-card__heading"><h2>Monthly enforcement heatmap</h2><span>Amount and action cadence</span></div><div className="workspace-heatmap">{monthly.slice(-24).map((item) => <button type="button" key={item.key} style={{"--heat":Math.max(.08,item.amount / Math.max(...monthly.map((point) => point.amount),1))} as CSSProperties} onClick={() => openSelection({year:item.year,month:item.month},`${item.label} actions`)}><span>{item.label}</span><strong>{fineLabel(item.amount, item.count)}</strong><small>{formatWorkspaceActionCount(item.count)}</small></button>)}</div></section>
              <section className="workspace-card"><div className="workspace-card__heading"><h2>Outlier cases</h2><span>At least 3× the exact 75th percentile</span></div><p className="workspace-empty-guidance">Current-view 75th percentile: {formatWorkspaceAmount(decisionAnalytics.p75)}.</p><button type="button" className="workspace-button" disabled={decisionAnalytics.p75 <= 0} onClick={() => void openSelection({ minAmount: decisionAnalytics.p75 * 3 }, "Outlier cases")}>Review matching cases <ArrowRight size={11}/></button></section>
              <section className="workspace-card workspace-card--half"><div className="workspace-card__heading"><h2>Regulators by fine value</h2><span>Click to drill down</span></div><div className="workspace-bars">{regulators.map((item) => <button className="workspace-bar" type="button" key={item.label} onClick={() => handleRegulatorClick(item.label)}><span>{item.label}</span><div className="workspace-bar__track"><div className="workspace-bar__fill" style={{width:`${Math.max(4,item.share)}%`}}/></div><strong>{fineLabel(item.amount, item.count)}</strong></button>)}</div></section>
              <section className="workspace-card workspace-card--half"><div className="workspace-card__heading"><h2>Top sectors</h2><span>By disclosed value</span></div><div className="workspace-treemap">{sectors.slice(0,6).map((item) => <button className="workspace-tile" type="button" key={item.label} onClick={() => openSelection({ sector: item.label }, item.label)}><span>{item.label}</span><strong>{fineLabel(item.amount, item.count)}</strong><small>{formatWorkspaceActionCount(item.count)}</small></button>)}</div></section>
              <section className="workspace-card workspace-card--half"><div className="workspace-card__heading"><h2>Firms under pressure</h2><span>Top 10</span></div><div className="workspace-bars">{firms.map((item) => <button className="workspace-bar" type="button" key={item.label} onClick={() => openSelection({firm:item.label},item.label)}><span>{item.label}</span><div className="workspace-bar__track"><div className="workspace-bar__fill" style={{width:`${Math.max(4,item.share)}%`}}/></div><strong>{fineLabel(item.amount, item.count)}</strong></button>)}</div></section>
              <section className="workspace-card workspace-card--half"><div className="workspace-card__heading"><h2>Methodology snapshot</h2><span>Current view</span></div><ul className="workspace-insights"><li><CheckCircle2 size={14}/><span>Amounts normalised to GBP for comparison.</span></li><li><CheckCircle2 size={14}/><span>Published actions are deduplicated before display.</span></li><li><CheckCircle2 size={14}/><span>Records link to official notices or regulator-level source pages.</span></li><li><CheckCircle2 size={14}/><span>Filters and comparisons are visible in the URL and contain no personal data.</span></li></ul></section>
            </>}
          </div>
        )}
        </>)}
      </div>

      <ActionDrawer open={Boolean(drawer)} title={drawer?.title ?? "Actions"} description={drawer?.description} records={drawer?.records ?? []} surface="fines_workspace" regulator={regulator === "All" ? undefined : regulator} onClose={() => setDrawer(null)} onApplyFilter={drawer?.apply} />
    </ProductWorkspaceShell>
  );
}

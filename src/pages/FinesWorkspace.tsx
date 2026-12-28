import { Waiting } from "../components/Waiting.js";
import { buildFineRecordEvidence } from "../utils/evidenceCase.js";
import { SectionTabs } from "../components/SectionTabs.js";
import { useEvidenceModal } from "../components/EvidenceModalProvider.js";
import { ScopePicker } from "../components/ScopePicker.js";
import { sectorGroup, selectedSector } from "../data/sectorGroups.js";
import { useEffect, useMemo, useRef, useState } from "react";
import { askPath,isQuestion } from "../data/ask.js";
import { Link, useNavigate, useNavigationType, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  BookOpenCheck,
  ChartLine,
  Clipboard,
  Coins,
  Download,
  Gavel,
  GitCompareArrows,
  Search,
} from "lucide-react";
import { ActionDrawer } from "../components/ActionDrawer.js";
import { EnforcementTable, RecordTable } from "../components/FinesTables.js";
import { ProductWorkspaceShell } from "../components/ProductWorkspaceShell.js";
import { LIVE_REGULATOR_NAV_ITEMS } from "../data/regulatorCoverage.js";
import { useDebounce } from "../hooks/useDebounce.js";
import { useSEO } from "../hooks/useSEO.js";
import { transformUnifiedRecord, useUnifiedData } from "../hooks/useUnifiedData.js";
import { useWorkspaceOverview } from "../hooks/useWorkspaceOverview.js";
import { useFineComparison } from "../hooks/useFineComparison.js";
import type { FineRecord } from "../types.js";
import {
  buildBreakdown,
  buildMonthlyTrend,
  buildYearlyTrend,
  formatWorkspaceActionCount,
  NO_ACTIONS_MATCH_COPY,
  getRecordThemes,
  hasCategory,
  getWorkspaceMetrics,
  recordsForSelection,
} from "../utils/workspaceAnalytics.js";
import { finesPageSeo } from "../utils/finesPageCopy.js";
import { fetchWorkspaceRecords } from "../utils/fetchWorkspaceRecords.js";
import { formatBreachCategory, isThemeCategory, THEME_NOT_RECORDED } from "../utils/labelConversion.js";
import { fineLabel, hasFineAmount, regulatorFigures } from "../utils/regulatorFigures.js";
import { PageHead } from "../components/premium/Layout.js";
import { WorkspaceSaveMenu } from "../components/WorkspaceSaveMenu.js";
import { useUnifiedActivity } from "../hooks/useUnifiedActivity.js";
import { activityTotals, inPeriod, yearsBetween } from "../utils/activitySummary.js";
import { normaliseThemeCode } from "../utils/themeCode.js";
import { FinesStats, MonthlyPanel, SectorPanel } from "./fines/FinesActivity.js";
import { FinesAnalytics } from "./fines/FinesAnalytics.js";
import { FinesOverview } from "./fines/FinesOverview.js";
import "../styles/fines-premium.css";
import "../styles/flat.css";
import { exportData } from "../utils/export.js";
import { requireExportAccess } from "../account/exportAccess.js";
import { trackEvent } from "../utils/analytics.js";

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

const CURRENT_YEAR = new Date().getFullYear();
const YEARS = Array.from({ length: Math.max(1, CURRENT_YEAR - 2012) }, (_, index) => CURRENT_YEAR - index);

function parseResultPage(value: string | null): number {
  const parsed = Number(value ?? 0);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : 0;
}

export function FinesWorkspace({ view }: FinesWorkspaceProps) {
  const navigate=useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigationType = useNavigationType();
  const [drawer, setDrawer] = useState<DrawerState | null>(null);
  const { openEvidence } = useEvidenceModal();
  const openCase = (record: FineRecord) => openEvidence(buildFineRecordEvidence(record, "fines_drilldown"));
  const compareMode = view === "compare";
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
  const [exportError, setExportError] = useState<string | null>(null);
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

  useSEO({
    ...finesPageSeo(view),
    canonicalPath: `/fines${view === "overview" ? "" : `/${view}`}`,
    ogType: "website",
  });

  // Searching hits the server so firms older than the latest 500 rows are found; the client filter below only refines.
  const debouncedQuery = useDebounce(query, 300);
  const queryPending = query.trim() !== (debouncedQuery ?? "").trim();
  const pageSize = view === "actions" ? 15 : 100;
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
  const activity = useUnifiedActivity({
    regulator, country, year: yearParam, breachCategory: theme, sector, q: debouncedQuery,
    outcome: outcome === "All" ? undefined : outcome,
  }, view === "overview" || view === "actions");
  const actionMeasure = activity.data && activityTotals(activity.data).priced === 0 ? "count" as const : "amount" as const;
  if (!loading && !overview.loading) loadedOnce.current = true;
  const showInitialLoader = !loadedOnce.current && (loading || overview.loading);
  const searching = (loading || overview.loading) && loadedOnce.current;
  const availableThemes = (overview.data?.availableThemes ?? []).filter(isThemeCategory);
  const availableSectors = overview.data?.availableSectors ?? [];

  const countries = useMemo(() => Array.from(new Set(LIVE_REGULATOR_NAV_ITEMS.map((item) => item.countryCode))).sort(), []);
  const countryName = (code: string) => LIVE_REGULATOR_NAV_ITEMS.find(item=>item.countryCode===code)?.country ?? code;
  const filtered = useMemo(() => fines.filter((record) => {
    if (theme !== "All" && !theme.split(",").some(t=>hasCategory(record, t))) return false;
    if (sector !== "All" && !sector.split(',').includes(sectorGroup(record.firm_category, record.regulator))) return false;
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
  // How many loaded records share each theme, for the "N other actions in this
  // view" line on an expanded row. Scoped to what is loaded, never global.
  const activeFilters = useMemo(() => {
    const chips: Array<{ key: string; label: string; clear: () => void }> = [];
    function addChoices(key: string, value: string, set: (next:string)=>void, format: (v:string)=>string = v=>v) {
      if (!value || value==="All") return;
      const choices=value.split(",");
      for(const item of choices) chips.push({ key:key+":"+item, label:format(item), clear:()=>set(choices.filter(v=>v!==item).join(",") || (key==="year"?"":"All")) });
    }
    addChoices("year",period,setPeriod);
    addChoices("country",country,setCountry,countryName);
    addChoices("regulator",regulator,setRegulator);
    addChoices("theme",theme,setTheme,formatBreachCategory);
    addChoices("sector",sector,setSector);
    if (outcome !== "All") chips.push({ key: "outcome", label: outcome, clear: () => setOutcome("All") });
    if (query.trim()) chips.push({ key: "query", label: `"${query.trim()}"`, clear: () => setQuery("") });
    return chips;
  }, [period, periodYears, country, regulator, theme, sector, outcome, query]);

  const themeCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const record of filtered) {
      for (const item of new Set((record.breach_categories ?? []).filter(isThemeCategory))) counts.set(item, (counts.get(item) ?? 0) + 1);
    }
    return counts;
  }, [filtered]);

  const allThemes = useMemo(
    () => (overview.data?.themes ?? buildBreakdown(filtered, getRecordThemes, 40)).filter((item) => item.label !== THEME_NOT_RECORDED && isThemeCategory(item.label)),
    [filtered, overview.data?.themes],
  );
  const themes = useMemo(() => allThemes.slice(0, 9), [allThemes]);
  const regulators = useMemo(() => (overview.data?.regulators ?? buildBreakdown(filtered, (record) => [record.regulator], 9)).slice(0, 9), [filtered, overview.data?.regulators]);
  const sectors = useMemo(() => (overview.data?.sectors ?? buildBreakdown(filtered, (record) => [sectorGroup(record.firm_category, record.regulator)], 8)).slice(0, 8), [filtered, overview.data?.sectors]);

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

  const { comparisonRecords, comparisonTotal, comparisonTruncated, comparisonSummaries, comparisonLoading } = useFineComparison({
    country, query, outcome, regulator, sector, theme, periodYears, selectedYears, selectedRegulators, selectedThemes,
  });
  const decisionAnalytics = {
    concentration: overview.data?.metrics.topTenConcentration ?? 0,
    p75: overview.data?.metrics.p75 ?? 0,
    buckets: overview.data?.distribution ?? [],
  };


  const exact = overview.data?.metrics;
  const metricCount = exact?.count ?? sampleMetrics.count;
  const figures = useMemo(() => regulatorFigures(filtered, overview.data), [filtered, overview.data]);
  const metricTotal = figures.total;
  const countOnly = !figures.hasAmounts && metricCount > 0;
  const metricMedian = figures.median;
  const metricLargest = exact?.largest ?? sampleMetrics.largest?.amount ?? 0;
  const largestName = exact?.largestFirm || sampleMetrics.largest?.firm_individual || "";
  const metricLargestFirm = /^(?:[a-z]\.?\s*){1,2}$/i.test(largestName) ? "" : largestName;
  const metricAffectedFirms = exact?.affectedFirms ?? sampleMetrics.affectedFirms;
  const scopePeriod = periodYears.length ? periodYears.join(" and ") : "All years";
  const openPeriod = (key: string, name: string) => {
    const [periodYear, periodMonth] = key.split("-").map(Number);
    void openSelection({ year: periodYear, month: periodMonth || undefined }, `${name} actions`);
  };
  const actionsQuery = new URLSearchParams(searchParams);
  actionsQuery.delete("page");
  // Nothing matches an active search or filter (as opposed to nothing loaded yet).
  // Compare mode has its own selections and keeps its panels.
  const noMatch = !loading && !overview.loading && !overview.error && metricCount === 0 && activeFilters.length > 0
    && !compareMode;
  const noMatchMessage = query.trim() ? `No actions match "${query.trim()}"` : NO_ACTIONS_MATCH_COPY;

  const exportCurrentEvidence = async () => {
    setExportError(null);
    // The overview shows the last 12 months until a year is chosen, so it exports the same period.
    const period = view === "overview" && !yearParam ? activity.data?.period : undefined;
    const exactCount = period && activity.data ? activityTotals(activity.data).count : overview.data?.metrics.count;
    if (exactCount !== undefined && exactCount > 10000) {
      setExportError(`Export not created: ${exactCount.toLocaleString("en-GB")} actions match, above the safe 10,000-record export limit. Narrow the filters and try again.`);
      return;
    }
    // Asked before the records are fetched: nobody signed out makes us load them.
    const grant = await requireExportAccess({ what: "fines records", format: "csv", rows: exactCount ?? metricCount });
    if (!grant) return;
    try {
      const result = await fetchWorkspaceRecords({
        regulator: regulator !== "All" ? regulator : undefined,
        country: country !== "All" ? country : undefined,
        year: period ? yearsBetween(period.from, period.to) : yearParam,
        q: debouncedQuery || undefined,
        breachCategory: theme !== "All" ? theme : undefined,
        sector: sector !== "All" ? sector : undefined,
        outcome: outcome !== "All" ? outcome : undefined,
        sortBy: "date_issued",
        order: "desc",
      }, "GBP", 10000);
      // Newest first, so a full 10,000 always covers a period already known to be smaller than that.
      const records = period ? result.records.filter((record) => inPeriod(record.date_issued, period)) : result.records;
      if (period ? records.length !== exactCount : result.truncated) {
        if (period) throw new Error("Incomplete export");
        setExportError(`Export not created: ${result.total.toLocaleString("en-GB")} actions match, above the safe 10,000-record export limit. Narrow the filters and try again.`);
        return;
      }
      await exportData({ grant, filename: "regactions-fines-evidence", format: "csv", records });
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
    <PageHead
      icon={view === "compare" ? GitCompareArrows : view === "analytics" ? ChartLine : view === "actions" ? Gavel : Coins}
      title={view === "overview" ? "Regulatory Fines Database" : view === "actions" ? "Regulatory enforcement actions" : view === "analytics" ? "Regulatory fines analytics" : "Compare regulatory fines"}
      lead={view === "compare" ? "Choose up to three years and five regulators or themes. Select a figure to see the cases behind it." : view === "actions" ? "Every published action we hold, newest first, with the official source." : view === "analytics" ? "The long view: every year, regulator, sector and firm on record." : "Who was fined, how much and what for, across the world’s financial regulators."}
    >
      <button type="button" className="px-button" disabled={loading || overview.loading || queryPending || (view === "overview" && activity.loading)} onClick={() => void exportCurrentEvidence()}><Download size={18} aria-hidden="true" /> Export</button>
      <WorkspaceSaveMenu label={`Fines, ${activeFilters.length ? activeFilters.map((chip) => chip.label).join(", ") : view}`} />
      <Link className="px-button px-button--primary" to={`/board-pack?from=${encodeURIComponent(`/fines${searchParams.toString() ? `?${searchParams.toString()}` : ""}`)}&fromLabel=Fines%20workspace`}><BookOpenCheck size={18} aria-hidden="true" /> Create board pack</Link>
    </PageHead>
  );

  if (showInitialLoader)
    return (
      <ProductWorkspaceShell scope="fines">
        <div className="workspace-page px-page">
          {pageHeading}
          <div className="workspace-loading"><Waiting>Loading the records…</Waiting></div>
        </div>
      </ProductWorkspaceShell>
    );
  if (error)
    return (
      <ProductWorkspaceShell scope="fines">
        <div className="workspace-page px-page">
          {pageHeading}
          <div className="workspace-error">{error} <button type="button" className="workspace-card__action" onClick={() => window.location.reload()}>Retry</button></div>
        </div>
      </ProductWorkspaceShell>
    );
  if (overview.error)
    return (
      <ProductWorkspaceShell scope="fines">
        <div className="workspace-page px-page">
          {pageHeading}
          <div className="workspace-error">We couldn’t load the full totals. Please try again. <button type="button" className="workspace-card__action" onClick={() => window.location.reload()}>Retry</button></div>
        </div>
      </ProductWorkspaceShell>
    );

  const recent = filtered.slice().sort((left, right) => right.date_issued.localeCompare(left.date_issued));
  const top = (overview.data?.largestActions ?? []).map((record) => transformUnifiedRecord(record, "GBP")).filter(hasFineAmount);

  return (
    <ProductWorkspaceShell scope="fines">
      <div className="workspace-page px-page">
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
            <input ref={searchInputRef} onKeyDown={e=>{if(e.key==="Enter"&&isQuestion(query)){e.preventDefault();navigate(askPath(query))}}} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search firm, person or keyword..." />
          </label>
          {searching ? <span className="workspace-searching" role="status" aria-live="polite">Searching…</span> : null}
          <span className="sr-only" aria-live="polite">{noMatch ? noMatchMessage : ""}</span>
          <ScopePicker label="Jurisdiction" options={countries} value={country} format={countryName} onChange={setCountry}/>
          <ScopePicker label="Regulator" options={LIVE_REGULATOR_NAV_ITEMS.filter(item=>item.dashboardEnabled).map(item=>item.code)} value={regulator} onChange={setRegulator}/>
          <ScopePicker label="Year" emptyLabel={view === "overview" ? "Last 12 months" : "All years"} options={YEARS.map(String)} value={period} onChange={next=>setPeriod(next==="All"?"":next)}/>
          <ScopePicker label="Theme" options={availableThemes} value={theme} format={formatBreachCategory} onChange={setTheme}/>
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
              <ScopePicker label="Sector" options={availableSectors} value={sector} onChange={setSector}/>
              <label className="workspace-filterbar__extra">Outcome<select value={outcome} onChange={(event) => setOutcome(event.target.value)}><option>All</option><option>Monetary</option><option>Non-monetary</option><option>Pending and alerts</option></select></label>
            </>
          )}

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


        {/* A search or filter with no matches says so, rather than showing £0 tiles and empty charts. */}
        {noMatch ? (
          <div className="workspace-no-match">
            <strong>{noMatchMessage}</strong>
            <p>{query.trim() ? "Check the spelling, try part of the firm name, or clear the other filters." : "Clear a filter to widen the view."}</p>
            <button type="button" className="workspace-button" onClick={() => { setYear(0); setCountry("All"); setRegulator("All"); setTheme("All"); setSector("All"); setOutcome("All"); setQuery(""); searchInputRef.current?.focus(); }}>Clear all filters</button>
          </div>
        ) : (<>
        {countOnly && !noMatch && (
          <section className="workspace-card fines-count-only" aria-label="Key figures">
            <h2>{formatWorkspaceActionCount(metricCount)}</h2>
            <p>Fine amounts are not available for these actions. Figures show the number of actions, not their value.</p>
          </section>
        )}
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
            <SectionTabs name="view" label="Enforcement actions" tabs={[
              { id: "list", label: "The cases", content: (
                <section className="workspace-card workspace-card--full">
                  <div className="workspace-card__heading"><h2>{metricCount === 1 ? "1 enforcement action" : `All ${metricCount.toLocaleString("en-GB")} enforcement actions`}{periodYears.length ? ` from ${periodYears.join(" and ")}` : " on record"}</h2><span>Showing {filtered.length ? `${(displayedPage * pageSize + 1).toLocaleString("en-GB")}–${(displayedPage * pageSize + filtered.length).toLocaleString("en-GB")}` : "0"}</span></div>
                  <div className="workspace-outcome-summary" aria-label="Outcome breakdown for the loaded evidence">
                    <span>{filtered.length < metricCount
                      ? <>The <strong>{filtered.length.toLocaleString("en-GB")}</strong> records loaded here, out of <strong>{metricCount.toLocaleString("en-GB")}</strong>:</>
                      : <>These <strong>{filtered.length.toLocaleString("en-GB")}</strong> records:</>}</span>
                    <span><strong>{outcomeBreakdown.disclosed.toLocaleString("en-GB")}</strong> disclosed fines</span>
                    <span><strong>{outcomeBreakdown.undisclosed.toLocaleString("en-GB")}</strong> fines with no published or confirmed amount</span>
                    <span><strong>{outcomeBreakdown.nonMonetary.toLocaleString("en-GB")}</strong> non-monetary sanctions</span>
                    <span><strong>{outcomeBreakdown.pendingAlerts.toLocaleString("en-GB")}</strong> pending cases or alerts</span>
                    <span><strong>{outcomeBreakdown.unknown.toLocaleString("en-GB")}</strong> with no fine details available</span>
                  </div>
                  <label className="workspace-sort">Sort by <select value={ordering} onChange={event => { setOrdering(event.target.value); setPage(0); }}>
                    <option value="newest">Newest first</option><option value="oldest">Oldest first</option>{!countOnly && <option value="largest">Largest fine first</option>}<option value="name">Entity A–Z</option>
                  </select></label>
                  <EnforcementTable records={filtered} limit={pageSize} themeFilter={theme} themeCounts={themeCounts} onCompare={handleThemeClick} />
                  <nav className="workspace-pagination" aria-label="Enforcement result pages">
                    <button type="button" className="workspace-button" disabled={page === 0 || loading} onClick={() => setPage((current) => Math.max(0, current - 1))}>Previous</button>
                    <span>Page {displayedPage + 1} of {pageCount}</span>
                    <button type="button" className="workspace-button" disabled={loading || (displayedPage + 1) * pageSize >= serverRecordTotal} onClick={() => setPage(displayedPage + 1)}>Next</button>
                  </nav>
                </section>
              ) },
              ...(activity.data && activityTotals(activity.data).count > 0 ? [{ id: "charts", label: periodYears.length ? "Charts" : "Charts for the last 12 months", content: (
                <>
                  <FinesStats data={activity.data} years={periodYears} />
                  <div className="px-grid">
                    <MonthlyPanel className="px-8" data={activity.data} measure={actionMeasure} years={periodYears} onSelect={openPeriod} />
                    <SectorPanel className="px-4" data={activity.data} measure={actionMeasure} onSelect={setSector} />
                  </div>
                </>
              ) }] : []),
            ]} />
          </div>
        ) : view === "compare" ? (
          <div className="workspace-grid">
            <section className="workspace-card workspace-card--half"><div className="workspace-card__heading"><h2>Select years</h2><span>Maximum 3</span></div><div className="workspace-treemap">{yearly.slice(-12).map((point) => <button type="button" aria-pressed={selectedYears.includes(point.year)} className={`workspace-tile${selectedYears.includes(point.year) ? " workspace-tile--selected" : ""}`} key={point.year} onClick={() => handleYearClick(point.year)}><span>{point.year}</span><strong>{fineLabel(point.amount, point.count)}</strong><small>{formatWorkspaceActionCount(point.count)}</small></button>)}</div></section>
            <section className="workspace-card workspace-card--half"><div className="workspace-card__heading"><h2>Select regulators</h2><span>Maximum 5</span></div><div className="workspace-treemap">{regulators.map((item) => <button type="button" aria-pressed={selectedRegulators.includes(item.label)} className={`workspace-tile${selectedRegulators.includes(item.label) ? " workspace-tile--selected" : ""}`} key={item.label} onClick={() => handleRegulatorClick(item.label)}><span>{item.label}</span><strong>{fineLabel(item.amount, item.count)}</strong><small>{formatWorkspaceActionCount(item.count)}</small></button>)}</div></section>
            <section className="workspace-card workspace-card--half"><div className="workspace-card__heading"><h2>Select themes</h2><span>Maximum 5</span></div><div className="workspace-treemap">{themes.map((item) => <button type="button" aria-pressed={selectedThemes.includes(item.label)} className={`workspace-tile${selectedThemes.includes(item.label) ? " workspace-tile--selected" : ""}`} key={item.label} onClick={() => handleThemeClick(item.label)}><span>{formatBreachCategory(item.label)}</span><strong>{fineLabel(item.amount, item.count)}</strong><small>{formatWorkspaceActionCount(item.count)}</small></button>)}</div></section>
            <section className="workspace-card workspace-card--half"><div className="workspace-card__heading"><h2>Comparison summary</h2><span>{comparisonLoading ? "Calculating exact totals..." : comparisonSummaries.length ? `${comparisonSummaries.length} selected views` : "Choose at least one view"}</span></div>{comparisonSummaries.length ? <div className="workspace-comparison-cards">{comparisonSummaries.map((item) => <button type="button" aria-label={`${item.dimension} ${item.label}: ${fineLabel(item.metrics.total, item.metrics.count)}, ${formatWorkspaceActionCount(item.metrics.count)}`} key={item.key} onClick={() => setDrawer({ title: `${item.dimension}: ${item.label}`, records: item.records, description: item.records.length < item.metrics.count ? `Showing ${item.records.length.toLocaleString("en-GB")} loaded records from ${formatWorkspaceActionCount(item.metrics.count)} in this comparison view.` : `${formatWorkspaceActionCount(item.metrics.count)} in this comparison view.` })}><small>{item.dimension}</small><strong>{item.label}</strong><span>{fineLabel(item.metrics.total, item.metrics.count)}</span><em>{formatWorkspaceActionCount(item.metrics.count)}</em></button>)}</div> : <p className="workspace-empty-guidance">Select two or more years to compare enforcement activity, or combine years with regulators and themes.</p>}</section>
            {comparisonTotal > 0 && <section className="workspace-card workspace-card--full"><div className="workspace-card__heading"><h2>Comparison result</h2><button type="button" className="workspace-card__action" disabled={comparisonLoading || !comparisonTotal} onClick={() => setDrawer({ title: "Selected comparison data", records: comparisonRecords, description: comparisonTruncated ? `Showing the first ${comparisonRecords.length.toLocaleString("en-GB")} of ${comparisonTotal.toLocaleString("en-GB")} selected actions.` : `${formatWorkspaceActionCount(comparisonTotal)} in the selected comparison.` })}>Open all selected data <ArrowRight size={11}/></button></div><RecordTable records={comparisonRecords.slice().sort((a,b) => b.amount-a.amount)} limit={12} onOpen={openCase} /></section>}
          </div>
        ) : view === "overview" ? (
          <FinesOverview
            data={activity.data} failed={activity.error} years={periodYears} allTime={{ count: metricCount, total: metricTotal }}
            recent={recent} query={actionsQuery.toString()} onPeriod={openPeriod} onSector={setSector} onTheme={setTheme}
            onGroup={(categories) => {
              const codes = new Set(categories);
              const present = availableThemes.filter((item) => codes.has(normaliseThemeCode(item)));
              if (present.length) setTheme(present.join(","));
            }}
            onOpen={openCase}
          />
        ) : (
          <FinesAnalytics
            scope={scopePeriod} countOnly={countOnly} recent={recent} actionsPath={`/fines/actions?${actionsQuery.toString()}`}
            figures={{
              total: metricTotal, count: metricCount, median: fineLabel(metricMedian, metricCount), largest: metricLargest, largestFirm: metricLargestFirm,
              firms: metricAffectedFirms, p75: decisionAnalytics.p75, concentration: decisionAnalytics.concentration,
            }}
            yearly={yearly} monthly={monthly} buckets={decisionAnalytics.buckets} largest={top}
            regulators={overview.data?.regulators ?? regulators} themes={allThemes} sectors={overview.data?.sectors ?? sectors} firms={overview.data?.firms ?? firms}
            onSelect={(selection, title) => void openSelection(selection, title)}
            onLargest={() => setDrawer({ title: "Ten largest fines", records: top, description: "The biggest published amounts in this view." })}
            onOpen={openCase}
          />
        )}
        </>)}
      </div>

      <ActionDrawer open={Boolean(drawer)} title={drawer?.title ?? "Actions"} description={drawer?.description} records={drawer?.records ?? []} surface="fines_workspace" regulator={regulator === "All" ? undefined : regulator} onClose={() => setDrawer(null)} onApplyFilter={drawer?.apply} />
    </ProductWorkspaceShell>
  );
}

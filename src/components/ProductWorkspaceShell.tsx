import { useMemo, useState, type ReactNode } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import {
  BookOpenCheck,
  Bell,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Database,
  FileBarChart,
  GitCompareArrows,
  LayoutDashboard,
  ListChecks,
  Menu,
  Plus,
  Search as SearchIcon,
  X,
} from "lucide-react";
import { useLocalStorage } from "../hooks/useLocalStorage.js";
import { useEvidenceBasket } from "../hooks/useEvidenceBasket.js";
import { LIVE_REGULATOR_NAV_ITEMS } from "../data/regulatorCoverage.js";
import { MonitorSubscribeModal } from "./MonitorSubscribeModal.js";

const TRACKED_REGULATOR_COUNT = LIVE_REGULATOR_NAV_ITEMS.filter((item) => item.dashboardEnabled).length;

interface ProductWorkspaceShellProps {
  scope: "fines" | "regulator" | "search";
  regulatorCode?: string;
  title?: string;
  children: ReactNode;
}

interface SavedView {
  id: string;
  label: string;
  path: string;
}

const FINES_NAV = [
  { segment: "", label: "Overview", icon: LayoutDashboard },
  { segment: "actions", label: "Actions", icon: ListChecks },
  { segment: "analytics", label: "Analytics", icon: FileBarChart },
  { segment: "compare", label: "Compare", icon: GitCompareArrows },
];

// Watchlists/Alerts removed until the features exist — they pointed at a
// marketing page and read as dead buttons. Re-add when there's a real tool.
function buildBase(scope: "fines" | "regulator" | "search", regulatorCode?: string) {
  if (scope === "fines") return "/fines";
  if (scope === "search") return "/search";
  return `/regulators/${regulatorCode ?? "fca"}`;
}

export function ProductWorkspaceShell({
  scope,
  regulatorCode,
  title,
  children,
}: ProductWorkspaceShellProps) {
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [monitorOpen, setMonitorOpen] = useState(false);
  const [savedViews, setSavedViews] = useLocalStorage<SavedView[]>(
    "regactions-product-saved-views-v1",
    [],
  );
  const basket = useEvidenceBasket();
  const base = buildBase(scope, regulatorCode);
  const nav = scope === "search"
    ? [{ segment: "", label: "Enforcement Explorer", icon: SearchIcon }]
    : FINES_NAV;
  const returnLabel = scope === "fines"
    ? "Fines workspace"
    : scope === "search"
      ? "Enforcement Explorer"
      : `${regulatorCode?.toUpperCase() ?? "Regulator"} workspace`;
  // Every secondary destination lives OUTSIDE this shell, so following one
  // drops the workspace navigation entirely. Each therefore carries the return
  // trail that the destination renders as a "Back to …" link. Board Pack was
  // the only one doing this; Regulator directory and Methodology were dead ends.
  const returnParams = new URLSearchParams({
    from: `${location.pathname}${location.search}`,
    fromLabel: returnLabel,
  }).toString();
  const secondaryNav = [
    { label: "Compare jurisdictions", icon: GitCompareArrows, to: "/compare-jurisdictions" },
    {
      label: "Board Pack",
      icon: BookOpenCheck,
      to: `/board-pack?${returnParams}`,
    },
    {
      label: "Regulator directory",
      icon: Database,
      to: `/regulators?${returnParams}`,
    },
    {
      label: "Methodology",
      icon: CircleHelp,
      to: `/methodology/enforcement?${returnParams}`,
    },
  ];
  const briefingPath = `/board-pack?${returnParams}`;
  const currentLabel = useMemo(
    () =>
      nav.find(({ segment }) => {
        const target = segment ? `${base}/${segment}` : base;
        return location.pathname === target;
      })?.label ?? "Overview",
    [base, location.pathname, nav],
  );

  const saveCurrentView = () => {
    const path = `${location.pathname}${location.search}`;
    if (savedViews.some((view) => view.path === path)) return;
    const label = `${title ?? (scope === "fines" ? "Fines" : scope === "search" ? "Enforcement" : regulatorCode?.toUpperCase())} - ${currentLabel}`;
    setSavedViews([
      ...savedViews,
      { id: crypto.randomUUID(), label, path },
    ].slice(-6));
  };

  return (
    <div
      className={`product-workspace${scope === "regulator" ? " jurisdiction-shell" : ""}${collapsed ? " product-workspace--collapsed" : ""}`}
    >
      <button
        type="button"
        className="product-workspace__mobile-trigger"
        onClick={() => setMobileOpen(true)}
        aria-label="Open workspace navigation"
      >
        <Menu size={18} />
        Workspace
      </button>

      {mobileOpen && (
        <button
          type="button"
          aria-label="Close workspace navigation"
          className="product-workspace__scrim"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside
        className={`product-workspace__sidebar${mobileOpen ? " product-workspace__sidebar--open" : ""}`}
        aria-label="Workspace navigation"
      >
        <div className="product-workspace__sidebar-heading">
          {!collapsed && <span>{scope === "fines" ? "Fines workspace" : scope === "search" ? "Enforcement Explorer" : regulatorCode?.toUpperCase()}</span>}
          <button
            type="button"
            onClick={() => {
              if (window.innerWidth < 860) setMobileOpen(false);
              else setCollapsed((value) => !value);
            }}
            aria-label={collapsed ? "Expand navigation" : "Collapse navigation"}
          >
            {mobileOpen ? <X size={17} /> : collapsed ? <ChevronRight size={17} /> : <ChevronLeft size={17} />}
          </button>
        </div>

        <nav>
          {nav.map(({ segment, label, icon: Icon }) => {
            const to = segment ? `${base}/${segment}` : base;
            return (
              <NavLink
                key={label}
                to={scope === "regulator" && to.startsWith(base) ? to + location.search : to}
                end={!segment}
                className={({ isActive }) =>
                  `product-workspace__nav-link${isActive ? " product-workspace__nav-link--active" : ""}`
                }
                onClick={() => setMobileOpen(false)}
                title={collapsed ? label : undefined}
              >
                <Icon size={17} />
                {!collapsed && <span>{label}</span>}
              </NavLink>
            );
          })}
          <div className="product-workspace__nav-divider" />
          {secondaryNav.map(({ label, icon: Icon, to }) => (
            <Link
              key={label}
              to={scope === "regulator" && to.startsWith(base) ? to + location.search : to}
              className="product-workspace__nav-link"
              title={collapsed ? label : undefined}
              onClick={() => setMobileOpen(false)}
            >
              <Icon size={17} />
              {!collapsed && <span>{label}</span>}
            </Link>
          ))}
        </nav>

        {!collapsed && scope === "fines" && (
          <div className="product-workspace__context-card">
            <div className="product-workspace__context-card-title">
              <span className="product-workspace__live-dot" aria-hidden="true" />
              Data live
            </div>
            <p>{TRACKED_REGULATOR_COUNT} regulators tracked across this workspace, updated continuously.</p>
          </div>
        )}

        {!collapsed && scope === "search" && basket.items.length > 0 && (
          <div className="product-workspace__context-card product-workspace__context-card--accent">
            <div className="product-workspace__context-card-title">{basket.items.length} selected</div>
            <p>Selected actions carry into a briefing or board pack.</p>
            <Link to={briefingPath} className="product-workspace__context-cta" onClick={() => setMobileOpen(false)}>
              Brief these {basket.items.length}
            </Link>
          </div>
        )}

        {!collapsed && (
          <div className="product-workspace__saved">
            <span>Saved views</span>
            {savedViews.map((view) => (
              <div className="product-workspace__saved-row" key={view.id}>
                <Link to={view.path} onClick={() => setMobileOpen(false)}>
                  {view.label}
                </Link>
                <button
                  type="button"
                  onClick={() => setSavedViews(savedViews.filter((item) => item.id !== view.id))}
                  aria-label={`Remove ${view.label}`}
                >
                  <X size={13} />
                </button>
              </div>
            ))}
            <button type="button" onClick={saveCurrentView}>
              <Plus size={14} /> Save current view
            </button>
            <button type="button" onClick={() => setMonitorOpen(true)}>
              <Bell size={14} /> Monitor this view
            </button>
            <small>Local views stay on this device. Email monitors use a verification link.</small>
          </div>
        )}
      </aside>

      <section className="product-workspace__content">{children}</section>
      {monitorOpen ? <MonitorSubscribeModal label={`${title ?? returnLabel} - ${currentLabel}`} path={`${location.pathname}${location.search}`} onClose={() => setMonitorOpen(false)} /> : null}
    </div>
  );
}

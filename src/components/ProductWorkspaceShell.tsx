import type { ReactNode } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import "../styles/premium.css";
import "../styles/workspace-frame.css";

interface ProductWorkspaceShellProps {
  scope: "fines" | "regulator" | "search";
  regulatorCode?: string;
  children: ReactNode;
}

const VIEWS = [
  { segment: "", label: "Overview" },
  { segment: "actions", label: "Actions" },
  { segment: "analytics", label: "Analytics" },
  { segment: "compare", label: "Compare" },
];

/** Tabs across the top of a data workspace, with the page at full width below. */
export function ProductWorkspaceShell({ scope, regulatorCode, children }: ProductWorkspaceShellProps) {
  const location = useLocation();
  const base = scope === "fines" ? "/fines" : `/regulators/${regulatorCode ?? "fca"}`;
  // These pages have no workspace tabs, so each link carries the way back.
  const trail = new URLSearchParams({
    from: `${location.pathname}${location.search}`,
    fromLabel: scope === "fines" ? "Fines workspace" : `${regulatorCode?.toUpperCase() ?? "Regulator"} workspace`,
  }).toString();

  return (
    <div className={`product-workspace workspace-frame${scope === "regulator" ? " jurisdiction-shell" : ""}`}>
      {scope !== "search" && (
        <div className="workspace-frame__nav">
          <div className="workspace-frame__bar">
            <nav className="px-tabs" aria-label="Workspace navigation">
              {VIEWS.map(({ segment, label }) => {
                const to = segment ? `${base}/${segment}` : base;
                return <NavLink key={label} to={scope === "regulator" ? to + location.search : to} end={!segment}>{label}</NavLink>;
              })}
            </nav>
            <div className="workspace-frame__more">
              <Link to="/compare-jurisdictions">Compare jurisdictions</Link>
              <Link to={`/regulators?${trail}`}>All regulators</Link>
              <Link to={`/methodology/enforcement?${trail}`}>How we count</Link>
            </div>
          </div>
        </div>
      )}
      <section className="product-workspace__content workspace-frame__content">{children}</section>
    </div>
  );
}

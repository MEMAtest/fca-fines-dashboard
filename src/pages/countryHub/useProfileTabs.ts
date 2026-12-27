import { useCallback, useEffect, type KeyboardEvent } from "react";
import { useLocation, useSearchParams } from "react-router-dom";

export type ProfileTab = "overview" | "drivers" | "treatment" | "evidence";

export const PROFILE_TABS: Array<{ id: ProfileTab; label: string }> = [
  { id: "overview", label: "Risk overview" },
  { id: "drivers", label: "Risk drivers" },
  { id: "treatment", label: "Treatment" },
  { id: "evidence", label: "Evidence" },
];

/**
 * The open tab lives in ?tab=. A link to an anchor (#methodology, #local-enforcement
 * and so on) opens whichever tab holds it, then scrolls there.
 */
export function useProfileTabs(iso2: string | undefined) {
  const [params, setParams] = useSearchParams();
  const { hash } = useLocation();
  const tab: ProfileTab = PROFILE_TABS.find((item) => item.id === params.get("tab"))?.id ?? "overview";

  const openTab = useCallback((id: ProfileTab) => {
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (id === "overview") next.delete("tab");
      else next.set("tab", id);
      return next;
    }, { replace: true, preventScrollReset: true });
  }, [setParams]);

  const go = useCallback((anchor: string) => {
    const target = document.getElementById(anchor);
    if (!target) return;
    const panel = target.closest<HTMLElement>("[data-panel]")?.dataset.panel as ProfileTab | undefined;
    if (panel) openTab(panel);
    for (let node: HTMLElement | null = target; node; node = node.parentElement) {
      if (node instanceof HTMLDetailsElement) node.open = true;
    }
    // Wait for the tab to show before scrolling to something inside it.
    window.setTimeout(() => target.scrollIntoView?.({ block: "start" }), 80);
  }, [openTab]);

  useEffect(() => {
    if (hash.length > 1) go(decodeURIComponent(hash.slice(1)));
    // `go` changes with the address; only a new anchor or country should move the reader.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hash, iso2]);

  const onTabKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const at = PROFILE_TABS.findIndex((item) => item.id === tab);
    const to = event.key === "ArrowRight" ? at + 1 : event.key === "ArrowLeft" ? at - 1
      : event.key === "Home" ? 0 : event.key === "End" ? PROFILE_TABS.length - 1 : null;
    if (to === null) return;
    event.preventDefault();
    const next = PROFILE_TABS[(to + PROFILE_TABS.length) % PROFILE_TABS.length].id;
    openTab(next);
    document.getElementById(`cp-tab-${next}`)?.focus();
  };

  return { tab, openTab, go, onTabKey };
}

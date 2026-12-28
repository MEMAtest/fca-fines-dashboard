import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { placeForHash, type Detail, type ProfileTab } from "./details.js";

export type { ProfileTab } from "./details.js";

export const PROFILE_TABS: Array<{ id: ProfileTab; label: string }> = [
  { id: "overview", label: "Risk overview" },
  { id: "drivers", label: "Risk drivers" },
  { id: "treatment", label: "Treatment" },
  { id: "evidence", label: "Evidence" },
];

/** Move along a row of tabs with the arrow keys. */
export function nextTab<T extends string>(event: KeyboardEvent, ids: T[], current: T): T | null {
  const at = ids.indexOf(current);
  const to = event.key === "ArrowRight" ? at + 1 : event.key === "ArrowLeft" ? at - 1
    : event.key === "Home" ? 0 : event.key === "End" ? ids.length - 1 : null;
  if (to === null) return null;
  event.preventDefault();
  return ids[(to + ids.length) % ids.length];
}

/**
 * The open tab lives in ?tab= and the part of it on screen in ?view=, so any view
 * can be linked to. Older links to an anchor open the place that now holds it.
 */
export function useProfileTabs(iso2: string | undefined) {
  const [params, setParams] = useSearchParams();
  const { hash } = useLocation();
  const [detail, setDetail] = useState<Detail | null>(null);
  const tab: ProfileTab = PROFILE_TABS.find((item) => item.id === params.get("tab"))?.id ?? "overview";
  const view = params.get("view");

  const go = useCallback((id: ProfileTab, nextView?: string) => {
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (id === "overview") next.delete("tab");
      else next.set("tab", id);
      if (nextView) next.set("view", nextView);
      else next.delete("view");
      return next;
    }, { replace: true, preventScrollReset: true });
    setDetail(null);
  }, [setParams]);

  const shown = useRef(iso2);
  useEffect(() => {
    if (shown.current !== iso2) setDetail(null);
    shown.current = iso2;
    // Opening a place rewrites the address without the anchor, which must not close it again.
    const place = placeForHash(decodeURIComponent(hash.slice(1)));
    if (!place) return;
    go(place.tab, place.view);
    if (place.detail) setDetail(place.detail);
    // Only a new anchor or country should move the reader.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hash, iso2]);

  const onTabKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const next = nextTab(event, PROFILE_TABS.map((item) => item.id), tab);
    if (!next) return;
    go(next);
    document.getElementById(`cp-tab-${next}`)?.focus();
  };

  return { tab, view, go, onTabKey, detail, setDetail };
}
export type Go = ReturnType<typeof useProfileTabs>["go"];

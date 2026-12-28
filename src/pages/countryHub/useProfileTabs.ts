import { useCallback, useEffect, type KeyboardEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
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
 *
 * An open dialog is a step in the browser history, so Back (the usual way to close
 * something on a phone) closes it and Back again returns to the tab before.
 */
export function useProfileTabs(iso2: string | undefined) {
  const navigate = useNavigate();
  const { pathname, search, hash, state } = useLocation();
  const { detail = null, opened = false } = (state ?? {}) as { detail?: Detail | null; opened?: boolean };
  const params = new URLSearchParams(search);
  const tab: ProfileTab = PROFILE_TABS.find((item) => item.id === params.get("tab"))?.id ?? "overview";
  const view = params.get("view");

  const addressOf = useCallback((id: ProfileTab, nextView?: string) => {
    const next = new URLSearchParams(search);
    if (id === "overview") next.delete("tab");
    else next.set("tab", id);
    if (nextView) next.set("view", nextView);
    else next.delete("view");
    return { pathname, search: next.toString() };
  }, [pathname, search]);

  /** A new tab is a step; a different part of the same tab, or leaving a dialog, takes the place of the current one. */
  const go = useCallback((id: ProfileTab, nextView?: string) => {
    navigate(addressOf(id, nextView), { replace: id === tab || Boolean(detail), preventScrollReset: true });
  }, [addressOf, detail, navigate, tab]);

  const setDetail = useCallback((next: Detail | null) => {
    if (next) navigate({ pathname, search }, { replace: Boolean(detail), state: { detail: next, opened: detail ? opened : true }, preventScrollReset: true });
    else if (opened) navigate(-1);
    else navigate({ pathname, search }, { replace: true, preventScrollReset: true });
  }, [detail, navigate, opened, pathname, search]);

  useEffect(() => {
    // Opening a place rewrites the address without the anchor, which must not close it again.
    const place = placeForHash(decodeURIComponent(hash.slice(1)));
    if (!place) return;
    navigate(addressOf(place.tab, place.view), { replace: true, preventScrollReset: true, state: place.detail ? { detail: place.detail } : null });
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

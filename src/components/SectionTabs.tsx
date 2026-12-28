import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";

const REVEAL = "ra:reveal";

// Asked for before the page finished loading: the tabs take it up when they appear.
let waiting: { id: string; path: string; then?: (target: HTMLElement) => void } | null = null;

/** Opens whichever tab holds this part of the page, then hands it over, now or once it has loaded. */
export function revealSection(id: string, then?: (target: HTMLElement) => void) {
  window.dispatchEvent(new CustomEvent(REVEAL, { detail: id }));
  const target = document.getElementById(id);
  waiting = target ? null : { id, path: window.location.pathname, then };
  if (target) then?.(target);
}

/**
 * Several long sections sharing one space. Every panel stays in the page
 * (hidden, not removed), so its links remain and switching is instant.
 */
export function SectionTabs({ tabs, label, name = "home" }: { tabs: { id: string; label: string; content: ReactNode }[]; label: string; name?: string }) {
  const [chosen, setActive] = useState(tabs[0].id);
  const active = tabs.some((tab) => tab.id === chosen) ? chosen : tabs[0].id;
  const root = useRef<HTMLDivElement>(null);
  // A link or button may point at something inside a closed tab.
  useEffect(() => {
    const show = (id: string) => {
      const target = id ? document.getElementById(id) : null;
      const panel = target && root.current?.contains(target) ? target.closest("[role=tabpanel]") : null;
      if (panel) flushSync(() => setActive(panel.id.slice(`${name}-panel-`.length)));
      return panel ? target : null;
    };
    const onReveal = (event: Event) => { show(String((event as CustomEvent).detail)); };
    const onHash = () => { show(decodeURIComponent(window.location.hash.slice(1)))?.scrollIntoView?.({ block: "center" }); };
    const first = window.setTimeout(() => {
      const asked = waiting?.path === window.location.pathname ? waiting : null;
      const target = asked && show(asked.id);
      if (!target) return onHash();
      waiting = null;
      asked.then?.(target);
    });
    window.addEventListener(REVEAL, onReveal);
    window.addEventListener("hashchange", onHash);
    return () => { window.clearTimeout(first); window.removeEventListener(REVEAL, onReveal); window.removeEventListener("hashchange", onHash); };
  }, [name]);
  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const at = tabs.findIndex((tab) => tab.id === active);
    const to = event.key === "ArrowRight" ? at + 1 : event.key === "ArrowLeft" ? at - 1
      : event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : null;
    if (to === null) return;
    event.preventDefault();
    const next = tabs[(to + tabs.length) % tabs.length].id;
    setActive(next);
    document.getElementById(`${name}-tab-${next}`)?.focus();
  };
  return (
    <div className={`${name}-tabs`} ref={root}>
      <div className={`${name}-tabs__list`} role="tablist" aria-label={label} onKeyDown={onKey}>
        {tabs.map((tab) => (
          <button key={tab.id} id={`${name}-tab-${tab.id}`} type="button" role="tab" aria-selected={active === tab.id} aria-controls={`${name}-panel-${tab.id}`} tabIndex={active === tab.id ? 0 : -1} onClick={() => setActive(tab.id)}>
            {tab.label}
          </button>
        ))}
      </div>
      {tabs.map((tab) => (
        <div key={tab.id} id={`${name}-panel-${tab.id}`} role="tabpanel" aria-labelledby={`${name}-tab-${tab.id}`} hidden={active !== tab.id}>
          {tab.content}
        </div>
      ))}
    </div>
  );
}

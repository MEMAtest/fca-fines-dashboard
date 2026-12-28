import { useState, type KeyboardEvent, type ReactNode } from "react";

/**
 * Several long sections sharing one space. Every panel stays in the page
 * (hidden, not removed), so its links remain and switching is instant.
 */
export function SectionTabs({ tabs, label, name = "home" }: { tabs: { id: string; label: string; content: ReactNode }[]; label: string; name?: string }) {
  const [chosen, setActive] = useState(tabs[0].id);
  const active = tabs.some((tab) => tab.id === chosen) ? chosen : tabs[0].id;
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
    <div className={`${name}-tabs`}>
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

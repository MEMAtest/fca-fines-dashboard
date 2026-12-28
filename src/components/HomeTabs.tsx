import { useState, type KeyboardEvent, type ReactNode } from "react";

/**
 * The homepage's longer sections share one space. Every panel stays in the page
 * (hidden, not removed), so its links remain and switching is instant.
 */
export function HomeTabs({ tabs }: { tabs: { id: string; label: string; content: ReactNode }[] }) {
  const [active, setActive] = useState(tabs[0].id);
  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const at = tabs.findIndex((tab) => tab.id === active);
    const to = event.key === "ArrowRight" ? at + 1 : event.key === "ArrowLeft" ? at - 1
      : event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : null;
    if (to === null) return;
    event.preventDefault();
    const next = tabs[(to + tabs.length) % tabs.length].id;
    setActive(next);
    document.getElementById(`home-tab-${next}`)?.focus();
  };
  return (
    <div className="home-tabs">
      <div className="home-tabs__list" role="tablist" aria-label="What is happening" onKeyDown={onKey}>
        {tabs.map((tab) => (
          <button key={tab.id} id={`home-tab-${tab.id}`} type="button" role="tab" aria-selected={active === tab.id} aria-controls={`home-panel-${tab.id}`} tabIndex={active === tab.id ? 0 : -1} onClick={() => setActive(tab.id)}>
            {tab.label}
          </button>
        ))}
      </div>
      {tabs.map((tab) => (
        <div key={tab.id} id={`home-panel-${tab.id}`} role="tabpanel" aria-labelledby={`home-tab-${tab.id}`} hidden={active !== tab.id}>
          {tab.content}
        </div>
      ))}
    </div>
  );
}

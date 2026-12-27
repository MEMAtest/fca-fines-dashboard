import { Bell, Bookmark, Plus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useLocalStorage } from "../hooks/useLocalStorage.js";
import { MonitorSubscribeModal } from "./MonitorSubscribeModal.js";
import "../styles/premium.css";
import "../styles/workspace-frame.css";

interface SavedView { id: string; label: string; path: string }

/** Save this view on the device, reopen a saved one, or get an email when it changes. */
export function WorkspaceSaveMenu({ label }: { label: string }) {
  const location = useLocation();
  const path = `${location.pathname}${location.search}`;
  const [open, setOpen] = useState(false);
  const [monitorOpen, setMonitorOpen] = useState(false);
  const [views, setViews] = useLocalStorage<SavedView[]>("regactions-product-saved-views-v1", []);
  const root = useRef<HTMLDivElement>(null);
  const saved = views.some((view) => view.path === path);

  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", escape); };
  }, [open]);

  return (
    <div className="save-menu" ref={root}>
      <button type="button" className="px-button" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        <Bookmark size={18} aria-hidden="true" fill={saved ? "currentColor" : "none"} /> {saved ? "Saved" : "Save"}
      </button>
      {open && (
        <div className="save-menu__panel" role="group" aria-label="Saved views">
          <button type="button" disabled={saved} onClick={() => setViews([...views, { id: crypto.randomUUID(), label, path }].slice(-6))}>
            <Plus size={16} aria-hidden="true" /><span>{saved ? "This view is saved" : "Save this view"}<small>Kept on this device, with your filters</small></span>
          </button>
          <button type="button" onClick={() => { setOpen(false); setMonitorOpen(true); }}>
            <Bell size={16} aria-hidden="true" /><span>Email me when it changes<small>We send a link to confirm your address</small></span>
          </button>
          {views.length > 0 && (
            <ul aria-label="Your saved views">
              {views.map((view) => (
                <li key={view.id}>
                  <Link to={view.path} onClick={() => setOpen(false)}>{view.label}</Link>
                  <button type="button" aria-label={`Remove ${view.label}`} onClick={() => setViews(views.filter((item) => item.id !== view.id))}><X size={15} /></button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {monitorOpen && <MonitorSubscribeModal label={label} path={path} onClose={() => setMonitorOpen(false)} />}
    </div>
  );
}

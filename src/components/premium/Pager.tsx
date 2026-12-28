import { ChevronLeft, ChevronRight } from "lucide-react";
import type { MouseEvent } from "react";
import { Link, useLocation } from "react-router-dom";

/** "?page=N" wins over everything else already in the address. A bad or too-large value is held in range. */
export function pageFrom(value: string | null, pages: number) {
  const page = Math.floor(Number(value));
  return Number.isFinite(page) && page > 1 ? Math.min(page, Math.max(1, pages)) : 1;
}

/** Previous and next as real links, so each page can be shared, opened in a new tab and crawled. */
export function Pager({ page, pages, label, param = "page" }: { page: number; pages: number; label: string; param?: string }) {
  const { pathname, search, hash } = useLocation();
  if (pages <= 1) return null;
  const to = (next: number) => {
    const params = new URLSearchParams(search);
    if (next <= 1) params.delete(param);
    else params.set(param, String(next));
    const query = params.toString();
    return `${pathname}${query ? `?${query}` : ""}${hash}`;
  };
  // Start the new page at the top of its list, not down at the buttons.
  const toList = (event: MouseEvent) => {
    const list = event.currentTarget.closest("nav")?.previousElementSibling;
    requestAnimationFrame(() => list?.scrollIntoView?.({ block: "start" }));
  };
  const step = (next: number, words: string, back: boolean) => {
    const inner = <>{back ? <ChevronLeft size={16} aria-hidden="true" /> : null}{words}{back ? null : <ChevronRight size={16} aria-hidden="true" />}</>;
    return next < 1 || next > pages
      ? <span className="px-button px-button--small is-off" aria-disabled="true">{inner}</span>
      : <Link className="px-button px-button--small" to={to(next)} onClick={toList}>{inner}</Link>;
  };
  return (
    <nav className="px-pager" aria-label={label}>
      {step(page - 1, "Previous", true)}
      <span>Page {page.toLocaleString("en-GB")} of {pages.toLocaleString("en-GB")}</span>
      {step(page + 1, "Next", false)}
    </nav>
  );
}

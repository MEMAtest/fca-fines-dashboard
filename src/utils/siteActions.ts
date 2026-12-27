import { canonicalizeAnalyticsPath } from "./analyticsPath.js";
import { sendProductEvent, trackEvent } from "./analytics.js";

/**
 * Every file that leaves the site goes through here, so no download can be
 * offered without being counted. siteActions.test.ts fails the build if a file
 * creates a download without calling this (or exportData, which calls it).
 */
export function trackDownload(what: string, format: string) {
  trackEvent("file_downloaded", { surface: what, format });
}

type Action = { kind: string; label: string };

/** Pages where people type their own firm's details: count the press, not the words. */
const PRIVATE_PAGES = /^\/(?:board-pack|ops)(?:\/|$)|\/decision-pack\/?$/;

function typedOnThisPage(): string[] {
  return [...document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input, textarea")]
    .filter((field) => !["checkbox", "radio", "range", "hidden", "submit", "button"].includes(field.type))
    .map((field) => field.value.trim().toLowerCase())
    .filter((value) => value.length >= 3);
}

export function describeAction(target: EventTarget | null, page: string): Action | null {
  if (!(target instanceof Element)) return null;
  const element = target.closest<HTMLElement>("a[href], button, summary, [role='button'], [role='tab']");
  if (!element) return null;
  if (element instanceof HTMLAnchorElement) {
    const url = new URL(element.href, window.location.href);
    if (!/^https?:$/.test(url.protocol)) return { kind: "contact", label: url.protocol.replace(":", "") };
    if (url.origin !== window.location.origin) return { kind: "outbound", label: url.hostname };
    return { kind: "link", label: canonicalizeAnalyticsPath(url.pathname) };
  }
  const named = element.closest<HTMLElement>("[data-track]")?.dataset.track;
  if (named) return { kind: "button", label: named };
  if (PRIVATE_PAGES.test(page)) return { kind: "button", label: "button" };
  const text = (element.getAttribute("aria-label") || element.textContent || "button").replace(/\s+/g, " ").trim();
  const lower = text.toLowerCase();
  // Suggestions and "remove filter" buttons can repeat what someone typed.
  if (/[@\d]{6,}|@/.test(text) || typedOnThisPage().some((value) => lower.includes(value))) return { kind: "button", label: "button" };
  return { kind: "button", label: text || "button" };
}

/** Counts presses and prints across the whole site. Returns the function that stops it. */
export function startSiteActionTracking(): () => void {
  const onClick = (event: MouseEvent) => {
    const page = window.location.pathname;
    if (/^\/ops(\/|$)/.test(page)) return;
    const action = describeAction(event.target, page);
    if (action) sendProductEvent("site_action", action);
  };
  // Fires for our own print buttons and for the browser's print menu.
  const onPrint = () => trackDownload("printed page", "print");
  document.addEventListener("click", onClick, { capture: true });
  window.addEventListener("beforeprint", onPrint);
  return () => {
    document.removeEventListener("click", onClick, { capture: true });
    window.removeEventListener("beforeprint", onPrint);
  };
}

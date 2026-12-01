/**
 * FATF list verification through FinCEN's post-plenary news release (US government work, public domain, no bot protection).
 *
 * After each FATF plenary FinCEN publishes "Financial Action Task Force Identifies Jurisdictions with Anti-Money Laundering,
 * Combating the Financing of Terrorism, and Counter-Proliferation Finance Deficiencies". It states the plenary date, the
 * jurisdictions ADDED to and REMOVED from the increased-monitoring (grey) list, and the call-for-action (black) list. It does
 * not print the whole grey list, so the check is: the grey list we hold, with FinCEN's additions and removals applied, must
 * be the list we publish, and the black list must equal FinCEN's.
 */

import { resolveCountry } from "../../src/data/countries.js";
import type { ParsedFatfPage } from "./fatfAutoUpdate.js";

export const FINCEN_BASE = "https://www.fincen.gov";
export const FINCEN_INDEX_URL = `${FINCEN_BASE}/news/news-releases`;
export const FINCEN_USER_AGENT = "RegActions-FATF-verify/1.0 (public-source check)";
const TITLE_RE = /Financial Action Task Force Identifies Jurisdictions/i;

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

export function htmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/&rsquo;|&#8217;|&#039;|&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

/** Latest FATF release on FinCEN's news index (newest first by datetime). Returns an absolute URL or null. */
export function findLatestFincenReleaseUrl(indexHtml: string): string | null {
  const re = /<time datetime=([^>\s]+)>[^<]*<\/time>[^<]*<\/div><div class=fincen-news-article__title><a href=([^>\s]+)>([^<]+)</g;
  const hits: { date: string; href: string }[] = [];
  for (const m of indexHtml.matchAll(re)) {
    if (TITLE_RE.test(m[3])) hits.push({ date: m[1], href: m[2].replace(/^"|"$/g, "") });
  }
  if (!hits.length) return null;
  hits.sort((a, b) => b.date.localeCompare(a.date));
  const href = hits[0].href;
  return href.startsWith("http") ? href : `${FINCEN_BASE}${href}`;
}

function usDate(s: string): string | null {
  const m = s.match(/([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})/);
  if (!m) return null;
  const month = MONTHS.indexOf(m[1].toLowerCase());
  if (month < 0) return null;
  return `${m[3]}-${String(month + 1).padStart(2, "0")}-${m[2].padStart(2, "0")}`;
}

/** "A, B, and C" / "A and B" -> names. Keeps names that contain "and" (Bosnia and Herzegovina) whole. */
export function splitNames(list: string): string[] {
  const cleaned = list
    .replace(/\((?:DPRK|[A-Z]{2,6})\)/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const out: string[] = [];
  for (const chunk of cleaned.split(/,\s*/)) {
    const c = chunk.replace(/^(and|the)\s+/i, "").trim();
    if (!c) continue;
    if (resolveCountry(c)) {
      out.push(c);
      continue;
    }
    const parts = c.split(/\s+and\s+/i).map((p) => p.replace(/^the\s+/i, "").trim()).filter(Boolean);
    out.push(...(parts.length > 1 && parts.every((p) => resolveCountry(p)) ? parts : [c]));
  }
  return out;
}

export interface FincenRelease {
  releaseDate: string | null;
  plenary: string | null;
  addedNames: string[];
  removedNames: string[];
  /** null when the sentence about the call-for-action list was not recognised. */
  blackNames: string[] | null;
  problems: string[];
}

export function parseFincenRelease(html: string): FincenRelease {
  const text = htmlToText(html);
  const problems: string[] = [];
  const rel = text.match(/Immediate Release\s+([A-Za-z]+ \d{1,2}, \d{4})/);
  const releaseDate = rel ? usDate(rel[1]) : null;
  if (!/Jurisdictions Under Increased Monitoring/i.test(text)) problems.push("release does not mention Jurisdictions Under Increased Monitoring");

  let plenary: string | null = null;
  const added: string[] = [];
  const removed: string[] = [];
  const sentenceRe = /On ([A-Za-z]+ \d{1,2}, \d{4}), the FATF ((?:added|removed)[^.]*)\./g;
  for (const s of text.matchAll(sentenceRe)) {
    const d = usDate(s[1]);
    if (d && (!plenary || d > plenary)) plenary = d;
    for (const clause of s[2].split(/\b(?=(?:added|removed)\s)/)) {
      const m = clause.trim().replace(/[,\s]+and$/, "").match(/^(added|removed)\s+(.+?)(?:\s+(?:to|from)\s+its\b.*)?$/);
      if (!m) {
        if (clause.trim()) problems.push(`could not read: "${clause.trim().slice(0, 80)}"`);
        continue;
      }
      (m[1] === "added" ? added : removed).push(...splitNames(m[2].replace(/\s+and$/, "")));
    }
  }
  const blackSentence = text.match(/Call for Action\s+(?:remains the same|is unchanged)[^.]*?,\s+with\s+(.+?)\s+subject to calls? for action/i);
  const blackNames = blackSentence ? splitNames(blackSentence[1]) : null;
  if (!blackNames) problems.push("sentence naming the call-for-action jurisdictions not recognised (list may have changed)");
  if (!plenary && added.length + removed.length === 0) {
    // A plenary with no grey-list change is possible, but we then have no plenary date to read: fall back to nothing.
    problems.push("no dated 'On <date>, the FATF added/removed' sentence found");
  }
  return { releaseDate, plenary, addedNames: added, removedNames: removed, blackNames, problems };
}

/** Express a release as the structure planFatfUpdate expects, given the grey list we currently hold. */
export function releaseToLists(
  release: FincenRelease,
  curatedGrey: Set<string>,
  curatedBlack: Set<string>,
): { black: Set<string>; grey: Set<string>; unmatched: string[] } {
  const unmatched: string[] = [];
  const iso = (names: string[]) => {
    const out: string[] = [];
    for (const n of names) {
      const c = resolveCountry(n);
      if (c) out.push(c.iso2);
      else unmatched.push(n);
    }
    return out;
  };
  const grey = new Set(curatedGrey);
  for (const i of iso(release.addedNames)) grey.add(i);
  for (const i of iso(release.removedNames)) grey.delete(i);
  const black = release.blackNames ? new Set(iso(release.blackNames)) : new Set(curatedBlack);
  return { black, grey, unmatched };
}

export function releaseToParsedPage(
  release: FincenRelease,
  lists: { black: Set<string>; grey: Set<string> },
): ParsedFatfPage {
  const names = (s: Set<string>) => [...s].sort().map((i) => resolveCountry(i)?.name ?? i);
  return { blackPlenary: release.plenary, greyPlenary: release.plenary, blackNames: names(lists.black), greyNames: names(lists.grey) };
}

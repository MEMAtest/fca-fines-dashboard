/**
 * Self-updating FATF status. Given the text of the FATF black/grey list page, work out what changed against the
 * curated src/data/fatfStatus.ts and produce the updated file, a PR body, and a guardrail verdict.
 *
 * The list is read from the page's own structure (the lines under each list heading), not from a name search,
 * so a newly listed country that is missing from our alias list is caught as "unresolved" instead of vanishing.
 */

import { resolveCountry } from "../../src/data/countries.js";
import { FATF_STATUS, type FatfStatus } from "../../src/data/fatfStatus.js";
import { extractMentionedIso2 } from "./fatfVerify.js";

export const MAX_AUTO_CHANGES = 5;

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export interface ParsedFatfPage {
  blackPlenary: string | null; // ISO date
  greyPlenary: string | null;
  blackNames: string[];
  greyNames: string[];
}

export interface FatfChangeItem {
  iso2: string;
  name: string;
  from: "none" | "call-for-action" | "increased-monitoring";
  to: "none" | "call-for-action" | "increased-monitoring";
}

export interface FatfUpdatePlan {
  plenary: string | null;
  plenaryChanged: boolean;
  changes: FatfChangeItem[];
  black: string[];
  grey: string[];
  /** Reasons a person must look before this merges. Empty = safe to auto-merge once CI is green. */
  guardrails: string[];
}

function parseDate(s: string): string | null {
  const m = s.match(/(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/);
  if (!m) return null;
  const month = MONTHS.findIndex((x) => x.toLowerCase() === m[2].toLowerCase());
  if (month < 0) return null;
  return `${m[3]}-${String(month + 1).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
}

const BLACK_HEADING = /^High-Risk Jurisdictions subject to a Call for Action\s*[-–—]\s*(.+)$/im;
const GREY_HEADING = /^Jurisdictions under Increased Monitoring\s*[-–—]\s*(.+)$/im;

function linesAfter(text: string, headingLine: RegExp): { date: string | null; lines: string[] } {
  const m = text.match(headingLine);
  if (!m || m.index === undefined) return { date: null, lines: [] };
  const rest = text.slice(m.index + m[0].length).split("\n");
  const lines: string[] = [];
  for (const raw of rest) {
    const line = raw.trim();
    if (!line) {
      if (lines.length) break;
      continue;
    }
    // A sentence or the start of the next section ends the list; country names are short and have no full stop.
    if (line.length > 60 || /\.\s*$/.test(line) || /^Jurisdictions under/i.test(line)) break;
    lines.push(line);
  }
  return { date: parseDate(m[1]), lines };
}

export function parseFatfPage(text: string): ParsedFatfPage {
  const black = linesAfter(text, BLACK_HEADING);
  const grey = linesAfter(text, GREY_HEADING);
  return { blackPlenary: black.date, greyPlenary: grey.date, blackNames: black.lines, greyNames: grey.lines };
}

export function planFatfUpdate(
  text: string,
  curated: FatfStatus[] = FATF_STATUS,
  currentPlenary: string,
  /** Lists already read from another source (FinCEN); skips the page-text read and its cross-check. */
  parsedOverride?: ParsedFatfPage,
): FatfUpdatePlan {
  const page = parsedOverride ?? parseFatfPage(text);
  const guardrails: string[] = [];

  const resolve = (names: string[], label: string) => {
    const out = new Set<string>();
    for (const n of names) {
      const c = resolveCountry(n);
      if (!c) guardrails.push(`could not match "${n}" (${label}) to a country`);
      else out.add(c.iso2);
    }
    return out;
  };
  const black = resolve(page.blackNames, "black list");
  const grey = resolve(page.greyNames, "grey list");

  if (page.blackNames.length === 0) guardrails.push("parsed black list is empty");
  if (page.greyNames.length === 0) guardrails.push("parsed grey list is empty");
  else if (page.greyNames.length < 5) guardrails.push(`parsed grey list has only ${page.greyNames.length} entries`);
  for (const b of black) if (grey.has(b)) guardrails.push(`${b} appears on both lists`);

  // Cross-check the structured read against the older name-search read of the same page.
  const idx = parsedOverride ? -1 : text.search(/jurisdictions?\s+under\s+increased\s+monitoring/i);
  if (idx >= 0) {
    const mb = extractMentionedIso2(text.slice(0, idx));
    const mg = extractMentionedIso2(text.slice(idx));
    for (const b of mb) mg.delete(b);
    const same = (a: Set<string>, b: Set<string>) => a.size === b.size && [...a].every((x) => b.has(x));
    if (!same(mb, black) || !same(mg, grey)) {
      guardrails.push("structured list read disagrees with the name-search read of the same page");
    }
  }

  let plenary = page.blackPlenary ?? page.greyPlenary;
  if (!page.blackPlenary || !page.greyPlenary) guardrails.push("plenary date missing from a list heading");
  else if (page.blackPlenary !== page.greyPlenary) guardrails.push(`list headings carry different dates (${page.blackPlenary} vs ${page.greyPlenary})`);
  if (plenary && plenary < currentPlenary) guardrails.push(`FATF page date ${plenary} is older than recorded plenary ${currentPlenary}`);
  const plenaryChanged = !!plenary && plenary > currentPlenary;

  const cur = new Map(curated.map((s) => [s.iso2, s.listing]));
  const live = new Map<string, FatfChangeItem["to"]>();
  for (const i of grey) live.set(i, "increased-monitoring");
  for (const i of black) live.set(i, "call-for-action");
  const changes: FatfChangeItem[] = [];
  for (const iso2 of new Set([...cur.keys(), ...live.keys()])) {
    const from = cur.get(iso2) ?? "none";
    const to = live.get(iso2) ?? "none";
    if (from !== to) changes.push({ iso2, name: resolveCountry(iso2)?.name ?? iso2, from, to });
  }
  changes.sort((a, b) => a.iso2.localeCompare(b.iso2));

  if (changes.length > MAX_AUTO_CHANGES) guardrails.push(`${changes.length} countries changed at once (limit ${MAX_AUTO_CHANGES})`);
  if (changes.some((c) => c.to === "call-for-action" || c.from === "call-for-action")) {
    guardrails.push("black list changed (required action must be read from the FATF statement by a person)");
  }
  if (changes.length > 0 && !plenaryChanged) {
    guardrails.push("the list changed but the FATF page date did not (off-cycle change)");
  }
  return { plenary, plenaryChanged, changes, black: [...black].sort(), grey: [...grey].sort(), guardrails };
}

const listingWord = (l: FatfChangeItem["from"]) =>
  l === "none" ? "not listed" : l === "call-for-action" ? "black list" : "grey list";

export function describeChange(c: FatfChangeItem): string {
  return `${c.name} (${c.iso2}): ${listingWord(c.from)} -> ${listingWord(c.to)}`;
}

function plenaryLabel(iso: string): string {
  const [y, m] = iso.split("-");
  return `${MONTHS[Number(m) - 1]} ${y}`;
}

/** Next plenary month, month precision, assuming the Feb / Jun / Oct rhythm. */
export function nextPlenaryMonth(iso: string): string {
  const y = Number(iso.slice(0, 4));
  const m = Number(iso.slice(5, 7));
  const next = [2, 6, 10].find((x) => x > m);
  return next ? `${y}-${String(next).padStart(2, "0")}` : `${y + 1}-02`;
}

export function buildPrBody(plan: FatfUpdatePlan, sourceUrl: string, sha256: string, checkedAt: string): string {
  const lines = [
    "Automated FATF list update, generated from the live FATF page by `scripts/lib/fatfAutoUpdate.ts`.",
    "",
    `FATF source date: ${plan.plenary ?? "unknown"} (${sourceUrl}), read ${checkedAt}, page SHA-256 ${sha256}.`,
    "",
    "Changes:",
    ...(plan.changes.length ? plan.changes.map((c) => `- ${describeChange(c)} (FATF ${plan.plenary})`) : ["- none (plenary date only)"]),
    "",
    plan.guardrails.length
      ? `Not auto-merging. A person must check: ${plan.guardrails.map((g) => `\n- ${g}`).join("")}`
      : "Guardrails clear: auto-merges once the full test suite and CI are green.",
    "",
    "Scores: country scores are computed from `fatfStatus.ts`, so they move with this change. `scoreSnapshots.json` is append-only and forward-only; the Monday weekly-score-snapshot job records the new scores. Nothing is back-dated here.",
  ];
  return lines.join("\n");
}

/** Rewrite src/data/fatfStatus.ts for the plan. Throws if the file's shape is not what we expect. */
export function applyFatfUpdate(source: string, plan: FatfUpdatePlan): string {
  let out = source;
  const plenary = plan.plenary;
  if (!plenary) throw new Error("no plenary date to apply");

  const arrayRe = (name: string) => new RegExp(`(const ${name}: FatfStatus\\[\\] = \\[\\n)([\\s\\S]*?)(\\n\\];)`);
  const entryIso = (line: string) => line.match(/iso2: "([A-Z]{2})"/)?.[1];

  const editArray = (name: "BLACK" | "GREY", listing: "call-for-action" | "increased-monitoring") => {
    const m = out.match(arrayRe(name));
    if (!m) throw new Error(`could not find ${name} array`);
    const removed = new Set(plan.changes.filter((c) => c.from === listing && c.to !== listing).map((c) => c.iso2));
    const added = plan.changes.filter((c) => c.to === listing && c.from !== listing);
    let lines = m[2].split("\n").filter((l) => !removed.has(entryIso(l) ?? ""));
    for (const c of added) {
      if (listing === "call-for-action") {
        lines.push(`  { iso2: "${c.iso2}", listing: "call-for-action", requiredAction: "enhanced-due-diligence", since: "${plenary}", lastReviewed: FATF_LAST_PLENARY, note: "Added to the call-for-action list at the ${plenaryLabel(plenary)} plenary (required action to be confirmed)." },`);
      } else {
        lines.push(`  { iso2: "${c.iso2}", listing: "increased-monitoring", since: "${plenary}", lastReviewed: FATF_LAST_PLENARY, note: "Added to increased monitoring at the ${plenaryLabel(plenary)} plenary." },`);
      }
    }
    out = out.replace(arrayRe(name), (_all, a, _b, c) => `${a}${lines.join("\n")}${c}`);
  };
  editArray("BLACK", "call-for-action");
  editArray("GREY", "increased-monitoring");

  // Headline comments that carry a count.
  const count = (name: string) => (out.match(arrayRe(name))?.[2].split("\n").filter((l) => entryIso(l)).length ?? 0);
  out = out.replace(/\/\/ Black list — [^\n]*\n/, `// Black list — High-Risk Jurisdictions Subject to a Call for Action (${count("BLACK")} as of the ${plenaryLabel(plenary)} plenary).\n`);
  out = out.replace(/\/\/ Grey list — [^\n]*\n/, `// Grey list — Jurisdictions Under Increased Monitoring (${count("GREY")} as of the ${plenaryLabel(plenary)} plenary).\n`);

  if (plan.plenaryChanged) {
    out = out.replace(/export const FATF_LAST_PLENARY = "[^"]+";/, `export const FATF_LAST_PLENARY = "${plenary}";`);
    const next = nextPlenaryMonth(plenary);
    out = out.replace(/export const FATF_NEXT_PLENARY = "[^"]+";[^\n]*/, `export const FATF_NEXT_PLENARY = "${next}"; // month precision until FATF publishes dates`);
    out = out.replace(/export const FATF_NEXT_PLENARY_START = "[^"]+";/, `export const FATF_NEXT_PLENARY_START = "${next}-01";`);
    out = out.replace(/export const FATF_NEXT_PLENARY_START_CONFIRMED = (true|false);/, "export const FATF_NEXT_PLENARY_START_CONFIRMED = false;");

    // Move the old "recent" cycle into the full log, then replace "recent" with this cycle's changes.
    const recentRe = /(export const FATF_RECENT_CHANGES: FatfChange\[\] = \[\n)([\s\S]*?)(\n\];)/;
    const rm = out.match(recentRe);
    if (!rm) throw new Error("could not find FATF_RECENT_CHANGES");
    const oldRecent = rm[2];
    const fresh = plan.changes
      .filter((c) => c.from === "none" || c.to === "none" || c.from !== c.to)
      .map((c) => {
        const added = c.to !== "none";
        const listing = added ? c.to : c.from;
        return `  { date: "${plenary}", iso2: "${c.iso2}", change: "${added ? "added" : "removed"}", listing: "${listing}" }, // ${c.name}`;
      });
    out = out.replace(recentRe, (_a, a, _b, c) => `${a}${fresh.join("\n")}${c}`);
    const oldDate = oldRecent.match(/date: "(\d{4}-\d{2}-\d{2})"/)?.[1];
    const marker = "  ...FATF_RECENT_CHANGES,\n";
    if (!out.includes(marker)) throw new Error("could not find FATF_CHANGE_LOG spread");
    if (oldRecent.trim() && oldDate !== plenary) {
      out = out.replace(marker, `${marker}  // Plenary ${oldDate} (moved from the recent cycle).\n${oldRecent}\n`);
    }
    // "Updated this cycle" notes belong to the previous plenary; do not carry them forward unchecked.
    out = out.replace(/export const FATF_UPDATED_THIS_CYCLE: string\[\] = \[[\s\S]*?\n\];/, "export const FATF_UPDATED_THIS_CYCLE: string[] = [];");
  }
  return out;
}

/** Keep the pinned head-count assertions in countries.test.ts in step with the regenerated lists. */
export function applyCountsToTest(testSource: string, black: number, grey: number, plenary: string): string {
  const total = black + grey;
  const label = plenaryLabel(plenary);
  const a = /it\("has \d+ black-list and \d+ grey-list jurisdictions \([^)]*\)"/;
  const b = /expect\(black\.length\)\.toBe\(\d+\);\n(\s*)expect\(grey\.length\)\.toBe\(\d+\);/;
  const c = /it\("fatfListedIso2 returns all \d+ codes", \(\) => \{\n(\s*)expect\(fatfListedIso2\(\)\.length\)\.toBe\(\d+\);/;
  if (!a.test(testSource) || !b.test(testSource) || !c.test(testSource)) throw new Error("could not find the FATF head-count assertions");
  return testSource
    .replace(a, `it("has ${black} black-list and ${grey} grey-list jurisdictions (${label} plenary)"`)
    .replace(b, (_m, ws) => `expect(black.length).toBe(${black});\n${ws}expect(grey.length).toBe(${grey});`)
    .replace(c, (_m, ws) => `it("fatfListedIso2 returns all ${total} codes", () => {\n${ws}expect(fatfListedIso2().length).toBe(${total});`);
}

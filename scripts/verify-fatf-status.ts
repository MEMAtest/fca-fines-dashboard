#!/usr/bin/env npx tsx
/**
 * Verify our curated FATF list against the live FATF lists and alert on drift.
 *
 * Usage:
 *   npx tsx scripts/verify-fatf-status.ts                 # one plain FATF request, then FinCEN's post-plenary release
 *                                                          # (no browser, no retries against bot protection)
 *   npx tsx scripts/verify-fatf-status.ts --write         # refresh evidence metadata if in sync
 *   npx tsx scripts/verify-fatf-status.ts --file page.txt # diff against saved FATF page text
 *   npx tsx scripts/verify-fatf-status.ts --fincen-file release.html # diff against a saved FinCEN release
 *
 * Exit codes: 0 = in sync · 1 = drift detected (update src/data/fatfStatus.ts) ·
 *             2 = could not obtain live list (manual check needed) ·
 *             3 = unexpected verifier error ·
 *             4 = drift, --update rewrote src/data/fatfStatus.ts, guardrails clear (auto-merge allowed after green tests + CI) ·
 *             5 = drift, --update rewrote the file but a guardrail tripped (open a PR, do NOT merge).
 *
 * --update also prints FATF_PR_BODY_BEGIN ... FATF_PR_BODY_END and "FATF_GUARDRAIL:" lines for the Mac job.
 */

import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { FATF_SOURCE_URL, FATF_STATUS } from "../src/data/fatfStatus.js";
import { applyCountsToTest, applyFatfUpdate, buildPrBody, planFatfUpdate, type ParsedFatfPage } from "./lib/fatfAutoUpdate.js";
import { FATF_LAST_PLENARY } from "../src/data/fatfStatus.js";
import {
  FINCEN_INDEX_URL,
  FINCEN_USER_AGENT,
  findLatestFincenReleaseUrl,
  htmlToText,
  parseFincenRelease,
  releaseToLists,
  releaseToParsedPage,
  type FincenRelease,
} from "./lib/fatfFincen.js";
import {
  extractMentionedIso2,
  diffFatfStatus,
  formatFatfDiff,
  refreshFatfVerificationMetadata,
} from "./lib/fatfVerify.js";

const GREY_HEADING = /jurisdictions?\s+under\s+increased\s+monitoring/i;
const CHALLENGE = /just a moment|checking your browser|captcha|challenge-platform|cf-chl/i;

interface LiveSource {
  /** FATF page text, or the FinCEN release text. */
  text: string;
  raw: string;
  lane: "file" | "fatf-direct" | "fincen";
  url: string;
  /** Present on the FinCEN lane: lists derived from the release plus the lists we hold. */
  fincen?: { release: FincenRelease; black: Set<string>; grey: Set<string>; unmatched: string[] };
}

function argValue(name: string): string | undefined {
  const eq = process.argv.find((a) => a.startsWith(`${name}=`))?.split("=")[1];
  const idx = process.argv.indexOf(name);
  return eq ?? (idx >= 0 ? process.argv[idx + 1] : undefined);
}

function fincenSource(raw: string, url: string, lane: LiveSource["lane"]): LiveSource {
  const release = parseFincenRelease(raw);
  const curatedGrey = new Set(FATF_STATUS.filter((s) => s.listing === "increased-monitoring").map((s) => s.iso2));
  const curatedBlack = new Set(FATF_STATUS.filter((s) => s.listing === "call-for-action").map((s) => s.iso2));
  return { text: htmlToText(raw), raw, lane, url, fincen: { release, ...releaseToLists(release, curatedGrey, curatedBlack) } };
}

async function getLiveSource(): Promise<LiveSource | null> {
  const filePath = argValue("--file");
  if (filePath) {
    try {
      const raw = readFileSync(filePath, "utf8");
      return { text: raw, raw, lane: "file", url: FATF_SOURCE_URL };
    } catch (err) {
      console.error(`Could not read ${filePath}: ${err instanceof Error ? err.message : err}`);
      return null;
    }
  }
  const fincenFile = argValue("--fincen-file");
  if (fincenFile) {
    try {
      return fincenSource(readFileSync(fincenFile, "utf8"), `file:${fincenFile}`, "file");
    } catch (err) {
      console.error(`Could not read ${fincenFile}: ${err instanceof Error ? err.message : err}`);
      return null;
    }
  }

  // 1. One plain request to FATF. It sits behind a bot challenge; we do not try to get past it. Any refusal goes to FinCEN.
  try {
    const res = await fetch(FATF_SOURCE_URL, {
      headers: { "User-Agent": FINCEN_USER_AGENT },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const raw = await res.text();
    if (CHALLENGE.test(raw) || !GREY_HEADING.test(raw)) throw new Error("challenge page or list heading missing");
    const { load } = await import("cheerio");
    const document = load(raw);
    return { text: document("main").text() || document("body").text(), raw, lane: "fatf-direct", url: FATF_SOURCE_URL };
  } catch (err) {
    console.warn(`FATF direct fetch not available (${err instanceof Error ? err.message : err}); using FinCEN's post-plenary release.`);
  }

  // 2. FinCEN: find the newest release on its news index, then read it. Plain HTTP, public domain, no challenge.
  try {
    const get = async (url: string) => {
      const res = await fetch(url, { headers: { "User-Agent": FINCEN_USER_AGENT }, signal: AbortSignal.timeout(30_000) });
      if (!res.ok) throw new Error(`${url} HTTP ${res.status}`);
      const body = await res.text();
      if (CHALLENGE.test(body)) throw new Error(`${url} returned a challenge page`);
      return body;
    };
    const index = await get(FINCEN_INDEX_URL);
    const url = findLatestFincenReleaseUrl(index);
    if (!url) throw new Error("no FATF release found on FinCEN's news index");
    return fincenSource(await get(url), url, "fincen");
  } catch (err) {
    console.error(`FinCEN lane failed: ${err instanceof Error ? err.message : err}`);
    return null;
  }
}

async function main(): Promise<void> {
  const source = await getLiveSource();
  if (!source) {
    writeFileSync("/tmp/country-risk-fatf-list-review.json", `${JSON.stringify({
      checkedAt: new Date().toISOString(),
      sourceUrl: FATF_SOURCE_URL,
      status: "failed",
      requiresHumanReview: true,
      error: "Neither the FATF page nor FinCEN's post-plenary release could be read.",
    }, null, 2)}\n`);
    console.error("\nCould not obtain a verifiable FATF list (FATF direct and FinCEN both unavailable). Verify manually at:\n  " + FATF_SOURCE_URL);
    process.exit(2);
  }

  let liveBlack: Set<string>;
  let liveGrey: Set<string>;
  let parsedOverride: ParsedFatfPage | undefined;
  const extraGuardrails: string[] = [];
  if (source.fincen) {
    const { release, black, grey, unmatched } = source.fincen;
    if (!release.plenary) {
      console.error(`Could not read the plenary date from ${source.url}: ${release.problems.join("; ")}`);
      process.exit(2);
    }
    if (release.plenary < FATF_LAST_PLENARY) {
      // FinCEN publishes some weeks after each plenary. We hold a newer plenary than its newest release, so there is
      // nothing here to check it against. Do not refresh the evidence date: that would claim a check that did not happen.
      console.log(`FATF_NOTE: FinCEN's newest release covers the ${release.plenary} plenary; we hold ${FATF_LAST_PLENARY}. Nothing to verify yet, evidence not refreshed (${source.url}).`);
      process.exit(0);
    }
    liveBlack = black;
    liveGrey = grey;
    parsedOverride = releaseToParsedPage(release, { black, grey });
    for (const p of release.problems) extraGuardrails.push(`FinCEN release: ${p}`);
    for (const n of unmatched) extraGuardrails.push(`could not match "${n}" (FinCEN release) to a country`);
  } else {
    // Split into the "Call for Action" (black) section and the "Increased Monitoring" (grey) section. If the grey
    // heading is missing we cannot separate the two lists, so bail (exit 2) rather than treat everything as grey.
    const greyMatch = source.text.search(GREY_HEADING);
    if (greyMatch < 0) {
      console.error("Could not locate the 'Jurisdictions under Increased Monitoring' heading in the source text; cannot separate the lists. Verify manually at:\n  " + FATF_SOURCE_URL);
      process.exit(2);
    }
    liveBlack = extractMentionedIso2(source.text.slice(0, greyMatch));
    liveGrey = extractMentionedIso2(source.text.slice(greyMatch));
    // Countries can appear in both a preamble and the grey section: keep black out of grey.
    for (const b of liveBlack) liveGrey.delete(b);
  }

  const diff = diffFatfStatus(liveBlack, liveGrey);
  // A source we could not read cleanly, or a plenary newer than the one we hold, is never "in sync".
  const newPlenary = !!source.fincen && source.fincen.release.plenary! > FATF_LAST_PLENARY;
  const clean = diff.inSync && extraGuardrails.length === 0 && !newPlenary;
  const checkedAt = new Date().toISOString();
  const sha256 = createHash("sha256").update(source.raw).digest("hex");
  writeFileSync("/tmp/country-risk-fatf-list-review.json", `${JSON.stringify({
    checkedAt,
    sourceUrl: source.url,
    lane: source.lane,
    sha256,
    release: source.fincen?.release,
    pageText: source.text,
    liveBlack: [...liveBlack].sort(),
    liveGrey: [...liveGrey].sort(),
    diff,
  }, null, 2)}\n`);
  console.log(clean ? formatFatfDiff(diff) : diff.inSync ? "Lists match but the source needs a person to look at it." : formatFatfDiff(diff));
  console.log(`\n(live: ${liveBlack.size} black, ${liveGrey.size} grey; lane: ${source.lane}; source: ${source.url}; sha256: ${sha256})`);
  if (clean && process.argv.includes("--write")) {
    const statusPath = "src/data/fatfStatus.ts";
    const current = readFileSync(statusPath, "utf8");
    const refreshed = refreshFatfVerificationMetadata(current, checkedAt.slice(0, 10), sha256, source.url);
    writeFileSync(statusPath, refreshed);
    console.log(`Refreshed FATF verification metadata in ${statusPath}.`);
  }
  if (!clean && process.argv.includes("--update")) {
    const statusPath = "src/data/fatfStatus.ts";
    const plan = planFatfUpdate(source.text, undefined, FATF_LAST_PLENARY, parsedOverride);
    plan.guardrails.push(...extraGuardrails);
    if (!plan.plenary) {
      console.error("FATF_GUARDRAIL: no plenary date found on the page; nothing written");
      process.exit(1);
    }
    let next = applyFatfUpdate(readFileSync(statusPath, "utf8"), plan);
    next = refreshFatfVerificationMetadata(next, checkedAt.slice(0, 10), sha256, source.url);
    writeFileSync(statusPath, next);
    const testPath = "src/data/countries.test.ts";
    writeFileSync(testPath, applyCountsToTest(readFileSync(testPath, "utf8"), plan.black.length, plan.grey.length, plan.plenary));
    console.log(`FATF_PR_BODY_BEGIN\n${buildPrBody(plan, source.url, sha256, checkedAt.slice(0, 10))}\nFATF_PR_BODY_END`);
    console.log(`FATF_SUMMARY: ${plan.changes.map((c) => `${c.iso2} ${c.from}->${c.to}`).join("; ") || "plenary date only"} (FATF ${plan.plenary})`);
    for (const g of plan.guardrails) console.log(`FATF_GUARDRAIL: ${g}`);
    console.log(`Rewrote ${statusPath} from ${source.lane === "fincen" ? "FinCEN's release" : "the FATF page"}.`);
    process.exit(plan.guardrails.length ? 5 : 4);
  }
  process.exit(clean ? 0 : 1);
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  try {
    writeFileSync("/tmp/country-risk-fatf-list-review.json", `${JSON.stringify({
      checkedAt: new Date().toISOString(),
      sourceUrl: FATF_SOURCE_URL,
      status: "error",
      requiresHumanReview: true,
      error: message,
    }, null, 2)}\n`);
  } catch {
    // Preserve the verifier's explicit error exit even if its review artifact cannot be written.
  }
  console.error(`Unexpected FATF verifier error: ${message}`);
  process.exit(3);
});

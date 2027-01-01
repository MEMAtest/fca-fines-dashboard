/// <reference types="node" />
/** Offline only. Invoke with YYYY-MM-DD and optionally --require-ready. */
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { COUNTRIES } from "../../src/data/countries.js";
import { countryRiskSourcesAsOf } from "../../src/data/countryRiskSources.js";
import { reviewProfile } from "./lib/v4Candidate.js";

const day = process.argv[2];
const asOf = new Date(day + "T12:00:00Z");
if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || asOf.toISOString().slice(0,10) !== day) throw Error("Supply YYYY-MM-DD");
const raw = readFileSync(new URL("./data/wgi-2025-review.json", import.meta.url));
const wgiHash = createHash("sha256").update(raw).digest("hex");
if (wgiHash !== "61da1515de51ee3dd293d2f8ef708637ac42370dd1a15d208fa62966de7ac00b")
  throw Error("Reconcile changed WGI extract");
const wgi = JSON.parse(raw.toString("utf8"));
if (wgi.dimensions.join() !== "cc,rl,rq,ge,pv,va" || wgi.year !== 2025 || day < wgi.accessed)
  throw Error("Unexpected WGI data/dates");
const rows = COUNTRIES.map(c => reviewProfile(c, wgi.values[c.iso3], asOf));
if (rows.length !== 214 || new Set(rows.map(r=>r.iso)).size !== rows.length) throw Error("Check scoring universe");
const counts: Record<string, number> = {};
for (const row of rows) for (const key of row.holds) counts[key] = (counts[key] ?? 0) + 1;
const blocked = rows.filter(r => r.holds.length).length;
const sources = countryRiskSourcesAsOf(asOf).filter(s => s.id === "fatf-lists" || s.id === "sanctions-regimes");
const staleWgi = asOf.getTime() - Date.parse(wgi.accessed) > 400 * 86400000;
const checksClear = !blocked && !staleWgi && sources.every(s => s.state === "current");
console.log(JSON.stringify({
  day, version: "4.0.0-candidate", publication: false, checksClear, staleWgi,
  sources: sources.map(s => [s.id, s.state, s.sha256]),
  wgiHash,
  blocked, counts, rows,
}));
if (process.argv.includes("--require-ready") && !checksClear) process.exitCode = 1;

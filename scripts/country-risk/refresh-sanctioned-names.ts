#!/usr/bin/env npx tsx
/**
 * Reads the UN, UK, EU and US sanctions lists and saves how many names on each
 * are linked to each country. Runs daily. A list that cannot be read, has shrunk
 * suspiciously or spells a country in a way we do not know is not saved: the
 * site keeps showing the last good count with its date.
 *   --dry-run  read and report, save nothing
 */
import "dotenv/config";
import pg from "pg";
import { buildPgPoolConfig, resolveConnectionString } from "../../server/db.js";
import { requireExpectedDbTarget } from "../lib/dbTarget.js";
import { NAME_LIST_IDS, type NameListId } from "../../src/data/sanctionedNames.js";
import { readNames, shrankTooMuch, type ReadNames } from "./lib/sanctionedNames.js";

const PARSER_VERSION = "sanctioned-names/1.0";
const EU_DATASET = "https://data.europa.eu/api/hub/search/datasets/consolidated-list-of-persons-groups-and-entities-subject-to-eu-financial-sanctions";
const FILES: Record<Exclude<NameListId, "eu">, string> = {
  un: "https://scsanctions.un.org/resources/xml/en/consolidated.xml",
  uk: "https://sanctionslist.fcdo.gov.uk/docs/UK-Sanctions-List.xml",
  us: "https://www.treasury.gov/ofac/downloads/sdn.xml",
};

async function fetchText(url: string): Promise<string> {
  let last: unknown;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetch(url, { headers: { "User-Agent": "country-list-check/1.0" }, signal: AbortSignal.timeout(120_000) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return await response.text();
    } catch (error) { last = error; }
  }
  throw last;
}

/** The EU publishes its download address, with the public key in it, in its open data catalogue. */
async function euFile(): Promise<string> {
  const link = /https:\/\/webgate\.ec\.europa\.eu\/[^"]+\/xmlFullSanctionsList_1_1\/content[^"]*/.exec(await fetchText(EU_DATASET))?.[0];
  if (!link) throw new Error("The EU open data catalogue no longer links to the list");
  return link;
}

requireExpectedDbTarget("refresh-sanctioned-names");
const dryRun = process.argv.includes("--dry-run");
const connection = dryRun ? null : resolveConnectionString();
if (!dryRun && !connection) throw new Error("DATABASE_URL is not configured");
const pool = connection ? new pg.Pool(buildPgPoolConfig(connection)) : null;

async function refresh(id: NameListId): Promise<string | null> {
  const page = id === "eu" ? EU_DATASET : FILES[id];
  let read: ReadNames | null = null;
  let problem: string | null = null;
  try {
    read = readNames(id, await fetchText(id === "eu" ? await euFile() : FILES[id]));
    const before = await pool?.query<{ record_count: number }>(
      "SELECT record_count FROM country_risk_source_runs WHERE source_id=$1 AND status='succeeded' ORDER BY retrieved_at DESC, id DESC LIMIT 1", [`names-${id}`]);
    if (read.unknown.length) problem = `Country names we do not know: ${read.unknown.join("; ")}`;
    else if (shrankTooMuch(read.records, before?.rows[0]?.record_count ?? null)) problem = `The list fell from ${before!.rows[0].record_count} to ${read.records} records`;
  } catch (error) {
    problem = error instanceof Error ? error.message : String(error);
  }
  await pool?.query(
    `INSERT INTO country_risk_source_runs (source_id, status, source_url, effective_at, parser_version, record_count, error_message, metadata)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb)`,
    [`names-${id}`, problem ? (read ? "review_required" : "failed") : "succeeded", page, read?.publishedAt ?? null, PARSER_VERSION, read?.records ?? 0, problem, JSON.stringify({ countries: read?.countries ?? {} })],
  );
  console.log(`${id.toUpperCase()}: ${problem ?? `${read!.records} records dated ${read!.publishedAt}, ${Object.keys(read!.countries).length} countries`}`);
  return problem;
}

const problems = (await Promise.all(NAME_LIST_IDS.map(refresh))).filter(Boolean);
await pool?.end();
if (problems.length) process.exitCode = 1;

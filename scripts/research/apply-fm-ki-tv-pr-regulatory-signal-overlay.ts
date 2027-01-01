/**
 * Append the Micronesia, Kiribati, Tuvalu and Puerto Rico evidence (official
 * pages read on 1 January 2027) to the research snapshot, without re-running
 * the network discovery. Existing rows are kept. Safe to run twice.
 */
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

type Row = Record<string, unknown>;

const root = path.resolve("docs/research/regulatory-signal");
const fixture = JSON.parse(await readFile(path.join(root, "fm-ki-tv-pr-regulatory-signal-fixture.json"), "utf8")) as {
  baseline: Row[]; authority: Row[]; discovery: Array<Row & { candidates: Array<{ url: string }> }>; cadence: Row[];
};

const read = async (file: string) => JSON.parse(await readFile(path.join(root, file), "utf8"));
const save = (file: string, payload: unknown) => writeFile(path.join(root, file), `${JSON.stringify(payload, null, 2)}\n`);
const key = (row: Row) => `${row.iso2}|${row.authority ?? ""}`;
const csvCell = (value: unknown): string => {
  const text = Array.isArray(value) ? value.join(";") : value === null || value === undefined ? "" : String(value);
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

async function appendJson(file: string, rows: Row[]): Promise<Row[]> {
  const payload = await read(file) as { rows: Row[] };
  const seen = new Set(payload.rows.map(key));
  payload.rows.push(...rows.filter((row) => !seen.has(key(row))));
  await save(file, payload);
  return payload.rows;
}

/** The first two columns of every file here identify a row well enough to skip repeats. */
async function appendCsv(file: string, rows: Row[]): Promise<void> {
  const target = path.join(root, file);
  let text = (await readFile(target, "utf8")).trimEnd();
  const header = text.split("\n")[0].split(",");
  for (const row of rows) {
    const line = header.map((column) => csvCell(row[column])).join(",");
    if (!text.split("\n").includes(line)) text += `\n${line}`;
  }
  await writeFile(target, `${text}\n`);
}

function countBy(rows: Row[], field: string): Record<string, number> {
  return rows.reduce<Record<string, number>>((counts, row) => {
    const value = String(row[field] ?? "");
    if (value) counts[value] = (counts[value] ?? 0) + 1;
    return counts;
  }, {});
}

const baselineRows = await appendJson("country-regulatory-ecosystem-baseline.json", fixture.baseline);
const directoryRows = await appendJson("official-authority-directory.json", fixture.authority);
const discoveryRows = await appendJson("authority-publication-discovery.json", fixture.discovery);
const cadenceRows = await appendJson("authority-publication-cadence-observations.json", fixture.cadence);

await appendCsv("country-regulatory-ecosystem-baseline.csv", fixture.baseline);
await appendCsv("official-authority-directory.csv", fixture.authority);
await appendCsv("authority-publication-discovery.csv", fixture.discovery.map((row) => ({
  ...row, candidate_link_count: row.candidates.length, candidate_urls: row.candidates.map((candidate) => candidate.url),
})));
await appendCsv("authority-publication-cadence-observations.csv", fixture.cadence);

const countryDiscovery = fixture.baseline.map((country) => {
  const rows = fixture.discovery.filter((row) => row.iso2 === country.iso2);
  const urls = rows.flatMap((row) => row.candidates.map((candidate) => candidate.url));
  return {
    iso2: country.iso2, country: country.country, region: country.region,
    discovery_state: urls.length ? "official-site-candidate-found" : "official-site-reachable-no-root-link",
    mapped_authorities: rows.length, websites_reachable: rows.length, websites_obstructed: 0, websites_without_public_url: 0,
    enforcement_candidate_authorities: rows.filter((row) => row.candidates.length).length,
    enforcement_candidate_links: urls.length, candidate_urls: urls,
    interpretation: urls.length
      ? "Candidate official publication route; requires human validation of scope, archive depth and cadence."
      : "No root-page candidate is not evidence that enforcement is absent; deeper/manual research remains required.",
  };
});
await appendCsv("country-publication-discovery.csv", countryDiscovery);

const summary = await read("baseline-summary.json");
summary.countryUniverse = baselineRows.length;
summary.officialAuthorityRows = directoryRows.length;
summary.countriesWithAnyOfficialAuthority = baselineRows.filter((row) => Number(row.official_directory_authorities ?? 0) > 0).length;
for (const [name, role] of Object.entries({
  centralBanking: "central_banking", prudentialSupervision: "prudential_supervision", securities: "securities",
  insurance: "insurance", pensions: "pensions", financialIntelligence: "financial_intelligence",
})) {
  summary.roleCoverage[name] = baselineRows.filter((row) => (row.official_directory_roles as string[] | undefined)?.includes(role)).length;
}
await save("baseline-summary.json", summary);

const states = (await readFile(path.join(root, "country-publication-discovery.csv"), "utf8")).trimEnd().split("\n").slice(1);
const discoveryStats = {
  authoritiesInspected: discoveryRows.length,
  accessStates: countBy(discoveryRows, "access_state"),
  authoritiesWithCandidateLinks: discoveryRows.filter((row) => (row.candidates as unknown[] | undefined)?.length).length,
  candidateLinks: discoveryRows.reduce((sum, row) => sum + ((row.candidates as unknown[] | undefined)?.length ?? 0), 0),
  countryDiscoveryStates: countBy(states.map((line) => ({ state: /^(?:"[^"]*"|[^,]*),(?:"[^"]*"|[^,]*),(?:"[^"]*"|[^,]*),"?([^",]*)/.exec(line)?.[1] })), "state"),
};
for (const file of ["publication-discovery-summary.json", "authority-publication-discovery.json"]) {
  await save(file, Object.assign(await read(file), discoveryStats));
}
const cadenceStats = {
  candidateAuthoritiesInspected: cadenceRows.length,
  accessStates: countBy(cadenceRows, "access_state"),
  provisionalCadenceSignals: countBy(cadenceRows, "provisional_cadence_signal"),
  publicationRelevance: countBy(cadenceRows, "publication_relevance"),
};
for (const file of ["publication-cadence-summary.json", "authority-publication-cadence-observations.json"]) {
  await save(file, Object.assign(await read(file), cadenceStats));
}

console.log(JSON.stringify({ countries: baselineRows.length, authorityRows: directoryRows.length, candidateRows: cadenceRows.length }));

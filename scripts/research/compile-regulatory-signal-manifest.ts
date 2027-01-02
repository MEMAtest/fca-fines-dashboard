/**
 * Compile the approved research snapshot into the small, public-facing
 * ecosystem manifest. Raw discovery/cadence material stays in docs/research
 * and is never imported by the browser bundle.
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "../..");
const research = path.join(root, "docs/research/regulatory-signal");
const output = path.join(root, "src/data/regulatorySignalManifest.json");
const baseline = JSON.parse(readFileSync(path.join(research, "country-regulatory-ecosystem-baseline.json"), "utf8"));
const authorities = JSON.parse(readFileSync(path.join(research, "official-authority-directory.json"), "utf8")).rows;
const discoverySnapshot = JSON.parse(readFileSync(path.join(research, "authority-publication-discovery.json"), "utf8"));
const cadenceSnapshot = JSON.parse(readFileSync(path.join(research, "authority-publication-cadence-observations.json"), "utf8"));
const qualificationLedger = JSON.parse(readFileSync(path.join(research, "publication-qualification-ledger.json"), "utf8"));
const usviFixture = JSON.parse(readFileSync(path.join(research, "usvi-regulatory-signal-fixture.json"), "utf8"));
const addedFixture = JSON.parse(readFileSync(path.join(research, "fm-ki-tv-pr-regulatory-signal-fixture.json"), "utf8"));

type DiscoveryRow = {
  iso2: string;
  authority: string;
  website: string | null;
  access_state?: string;
  candidates?: Array<{ label?: string; url?: string }>;
};
const appendIfMissing = <T extends { iso2?: string }>(rows: T[], extra: T): T[] => rows.some((row) => row.iso2 === extra.iso2) ? rows : [...rows, extra];
/** A place can have more than one authority, so later additions are matched on both. */
const appendAll = <T extends { iso2?: string; authority?: string }>(rows: T[], extras: T[]): T[] => [
  ...rows,
  ...extras.filter((extra) => !rows.some((row) => row.iso2 === extra.iso2 && row.authority === extra.authority)),
];
const addedAt = new Map<string, string>([
  ["VI", usviFixture.generatedAt],
  ...addedFixture.baseline.map((row: { iso2: string }): [string, string] => [row.iso2, addedFixture.generatedAt]),
]);
const discovery = appendAll(appendIfMissing(
  JSON.parse(readFileSync(path.join(research, "authority-publication-discovery.json"), "utf8")).rows as DiscoveryRow[],
  usviFixture.discovery,
), addedFixture.discovery as DiscoveryRow[]);
const discoveryByAuthority = new Map(discovery.map((row) => [`${row.iso2}|${row.authority}|${row.website ?? ""}`, row]));
const cadenceByCandidate = new Map(appendAll(appendIfMissing(
  cadenceSnapshot.rows as Array<Record<string, any>>,
  usviFixture.cadence,
), addedFixture.cadence as Array<Record<string, any>>).map((row) => [
  `${row.iso2}|${row.authority}|${row.candidate_url ?? ""}`,
  row,
]));
const qualificationByCandidate = new Map<string, Record<string, any>>(
  appendAll<Record<string, any>>(appendIfMissing(qualificationLedger.rows, usviFixture.qualification), addedFixture.qualification).map((row: Record<string, any>) => [
    `${row.iso2}|${row.authority}|${row.evidence_url ?? ""}`,
    row,
  ]),
);

const rows = appendAll<Record<string, any>>(appendIfMissing(baseline.rows, usviFixture.baseline), addedFixture.baseline).map((row: Record<string, any>) => ({
  i: row.iso2,
  c: row.iso3,
  n: row.country,
  r: row.region,
  s: row.subregion,
  p: row.parent_jurisdiction || null,
  e: row.authority_evidence_state === "external-risk-evidence-only" ? "external-evidence-only" : row.authority_evidence_state,
  q: row.authority_evidence_note || null,
  u: row.external_authority_evidence_url || null,
  d: row.ecosystem_research_depth,
  o: row.official_directory_authorities,
  t: row.official_directory_roles,
  x: [row.central_banking_authorities, row.prudential_authorities, row.securities_authorities, row.insurance_authorities, row.pension_authorities, row.financial_intelligence_units],
  l: row.live_regulators,
  g: row.configured_regulators,
  a: row.live_observed_records,
  z: row.latest_observed_action,
  v: row.live_regulator_codes,
  h: row.pipeline_regulator_codes,
  k: row.research_priority,
  q2: appendAll<Record<string, any>>(appendIfMissing(authorities, usviFixture.authority), addedFixture.authority).filter((authority: Record<string, any>) => authority.iso2 === row.iso2).map((authority: Record<string, any>) => {
    const found = discoveryByAuthority.get(`${authority.iso2}|${authority.authority}|${authority.website ?? ""}`);
    const candidates: Array<{ l: string | null; u: string; m: string[]; n: number; z: string | null; s: string; r: string | null; t: string | null; p: string | null; q: string | null; a: string | null }> = (found?.candidates ?? []).filter((candidate: { url?: string }) => candidate.url).map((candidate: { label?: string; url?: string }) => {
      const candidateUrl = candidate.url!;
      const key = `${authority.iso2}|${authority.authority}|${candidateUrl}`;
      const cadence = cadenceByCandidate.get(key);
      const qualified = qualificationByCandidate.get(key);
      return {
        l: candidate.label ?? null,
        u: candidateUrl,
        m: cadence?.observed_months_2024_2026 ?? [],
        n: cadence?.observed_month_count ?? 0,
        z: cadence?.latest_observed_month ?? null,
        s: cadence?.provisional_cadence_signal ?? "not-observable",
        r: qualified?.publication_relevance ?? null,
        t: qualified?.publication_route_type ?? null,
        p: qualified?.source_host_scope ?? null,
        q: qualified?.qualification_state ?? null,
        a: qualified?.archive_boundary ?? null,
      };
    });
    const primary = candidates.find((candidate) => candidate.q === "approved-for-human-contract" && candidate.p === "authority-owned")
      ?? candidates.find((candidate) => candidate.q)
      ?? candidates[0];
    const primaryQualification = primary?.u
      ? qualificationByCandidate.get(`${authority.iso2}|${authority.authority}|${primary.u}`)
      : undefined;
    return {
      n: authority.authority,
      w: authority.website,
      r: authority.roles,
      s: found?.access_state ?? "not-observed",
      u: primary?.u ?? null,
      y: candidates,
      d: authority.directory_sources ?? [],
      e: authority.evidence_urls ?? [],
      f: addedAt.get(authority.iso2) ?? baseline.generatedAt,
      v: addedAt.get(authority.iso2) ?? discoverySnapshot.generatedAt,
      c: primary?.q ? (primaryQualification?.source_checked_at ?? qualificationLedger.sourceCheckedAt) : addedAt.get(authority.iso2) ?? discoverySnapshot.generatedAt,
      m: primary?.m ?? [],
      n2: primary?.n ?? 0,
      z2: primary?.z ?? null,
      s2: primary?.s ?? "not-observable",
      r2: primary?.r ?? null,
      t2: primary?.t ?? null,
      q3: primary?.p ?? null,
      q4: primary?.q ?? null,
    };
  }),
}));

writeFileSync(output, `${JSON.stringify({
  generatedAt: baseline.generatedAt,
  sourceSnapshots: {
    directoryGeneratedAt: authorities.length ? JSON.parse(readFileSync(path.join(research, "official-authority-directory.json"), "utf8")).generatedAt : null,
    discoveryGeneratedAt: discoverySnapshot.generatedAt,
    cadenceGeneratedAt: cadenceSnapshot.generatedAt,
    qualificationSourceCheckedAt: qualificationLedger.sourceCheckedAt,
  },
  rows,
})}\n`);
console.log(`Compiled ${rows.length} country rows and ${rows.reduce((sum: number, row: any) => sum + row.q2.length, 0)} authority entries to ${output}`);

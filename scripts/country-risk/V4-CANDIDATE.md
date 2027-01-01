# Country risk v4 · 28 December 2026 · candidate release notes

**Do not promote.** Offline calculation only. No live score changes, no design files,
no customer or database writes, no changes to approved snapshots or dates.
Base: 96c1c15e. A dry run is not legal approval or an assessment of a customer.

Run from this checkout:

```sh
node_modules/.bin/tsx scripts/country-risk/check-v4-candidate.ts 2026-12-28 --require-ready
node_modules/.bin/vitest run --no-cache scripts/country-risk/lib/v4Candidate.test.ts src/data/countryRiskV3.test.ts src/data/conflictExposure.test.ts
```

The first command prints a review report and currently exits 1. Only use the pinned
date to reproduce this cut; never backdate a release. No command enables publication.
All 214 v3.2 baselines and the earlier 181 comparable scenario scores matched.
191 scores can be calculated but 14 of those require review; 23 have no complete
score. The remaining 177 are not an independently approved subset.
No fallback to zero, regional averages, or silently mixing versions.

## What changed

1. The underlying country calculation preserves existing listing minima. The
   separate 8/10 stress test requires distinct direct, active, broad financial
   measures from US, UK and EU authorities. Repeated measures or targeted
   sanctions alone cannot trigger it. RU stays 7; the scenario is 8 only if rules
   apply to the business. VE is 8 under either calculation. IR and KP are not
   computed. All four need US/UK effective-date evidence. A finance tag alone
   does not establish sector, product, territorial scope, ownership or licensing.
2. Use [UCDP](https://ucdp.uu.se/downloads/) 26.1 (2025, CC BY 4.0) from the
   existing conflict data as a check, not an uplift. Review every downgrade in
   band under high exposure: BF, ML, NE, NG, PK and UA. The underlying counts
   are not population-adjusted. NG 6.4 and UA 4.9 are not approved reductions.
3. [World Bank WGI, 2026 update](https://datacatalog.worldbank.org/search/dataset/0038026/worldwide-governance-indicators),
   CC BY 4.0. The pinned extract retains 205 country rows. From sheets cc, rl,
   rq, ge, pv and va select year 2025 (F), economy code (C), score (M) at seven
   decimals, not a percentile. Compare the workbook hash in the extract.
   1,234 shared observations agreed with the API within 0.000001. CK, NU, JE
   and TW recovered all six; AI and BM lack VA. Keep the existing five-observation
   minimum but require PV; preserve its weight and share the remainder among
   observed dimensions. No regional or income bonus. Of the 33 previous gaps,
   six resolved, four have diagnostic scores with date conflicts, 23 still lack
   assessment (14) or governance (9). SD also has a date conflict.
4. Use 45% effectiveness, 35% technical safeguards and 20% governance. PV is
   35/120 of governance (5.83 percentage points overall). Convert to integer
   units before half-up rounding each pillar, then round the weighted score
   once and apply minima. Example: Rwanda safeguards 4.25 becomes 4.3.

## Evidence still requiring reconciliation

The [FATF consolidated tables](https://www.fatf-gafi.org/en/publications/Mutualevaluations/Assessment-ratings.html)
dated 16 December 2026 were checked via published PDF text, not an approved
workbook refresh. Three changed technical ratings are conditional on the
original date and rating. Reconcile through the normal ingestion process:
[Bahamas R2 LC to C](https://www.fatf-gafi.org/content/dam/fatf-gafi/fsrb-fur/cfatf-4mer-1fur-the-bahamas%20.pdf.coredownload.inline.pdf#page=5),
[Jamaica R19 C to LC](https://www.fatf-gafi.org/content/dam/fatf-gafi/fsrb-fur/Jamaica-FUR-2024.pdf.coredownload.inline.pdf#page=8),
[Moldova R25 PC to LC](https://rm.coe.int/moneyval-2025-3-md-5th-round-3rd-enhanced-fur/1680b66aef#page=25).
No change to the three final candidate scores from these corrections.

EU review: [Burundi](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=OJ%3AL_202602197), [DRC](https://eur-lex.europa.eu/eli/dec/2026/2731/oj/eng),
[Guinea](https://eur-lex.europa.eu/eli/dec/2026/2317/oj/eng), [Niger](https://eur-lex.europa.eu/eli/dec/2026/2277/oj/eng),
[Sudan](https://eur-lex.europa.eu/legal-content/EN/TXT/PDF/?uri=CELEX%3A32026D2261).
Map CFSP decision renewals to the applicable regulations and annexes; do
not substitute decision renewal dates for regulation dates.

## Release check

The browser and API still use v3.2. Before switching, reconcile the above,
recheck dates and current source hashes, review all band transitions, version
the methodology, correct any hard-coded formula wording, and test history,
API, exports and both viewport sizes against a single release cut.
No live E2E or live publication is claimed here.

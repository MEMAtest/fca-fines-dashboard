# Visitor support: definition of done

Five stages, released one at a time. A stage is done only when all of its criteria pass on
https://regactions.com, checked in a real browser at desktop (1440px) and phone (390px) size.
A later stage does not start its release until the earlier stage has passed.

## Rules for every stage
- Unit tests, build and browser tests pass before merge.
- The change is walked on the live site after deployment, starting from the page a visitor lands on.
- No JavaScript errors, failed first-party requests or sideways scrolling on any page touched.
- The production acceptance run passes on the released commit.
- Rehearsal visits are not counted as visitors, and any rehearsal sign-up is removed afterwards.
- Anything not met is recorded here as not met.

## Stage 1: trust
| # | Acceptance criterion |
|---|---|
| 1.1 | For every country, the due diligence heading and the sentence beneath it agree. |
| 1.2 | Search never shows "0 results" while a search is still running. |
| 1.3 | Searching a firm by name lists records about that firm before records that only mention it. |
| 1.4 | "Top penalties - by disclosed value" is in descending order of amount. |
| 1.5 | No raw database code (such as MONETARY_SANCTION) is visible on the pages walked. |
| 1.6 | An amount we hold and publish elsewhere is not shown as "Under review" on the homepage. |
| 1.7 | The latest-records call behind the homepage and Fines page answers in under 2 seconds when warm. |

## Stage 2: country page
| # | Acceptance criterion |
|---|---|
| 2.1 | FATF status, sanctions status and the due diligence answer are visible without scrolling at 1440x900. |
| 2.2 | "What firms should consider", the explanation and the sources are readable without opening anything. |
| 2.3 | No large empty areas on desktop; no sideways scrolling on a phone. |
| 2.4 | Watch asks for an email, sends a confirmation, and says "Watching" only after a request is accepted. |
| 2.5 | A confirmed watcher is emailed about changes to that country only, and can unsubscribe in one click. |

## Stage 3: a next step
| # | Acceptance criterion |
|---|---|
| 3.1 | Country, country comparison and FCA pages each offer "email me when this changes". |
| 3.2 | Each works from page to confirmation email to active to unsubscribed. |
| 3.3 | Each sign-up step is recorded in our own analytics. |

## Stage 4: more clicks from Google
| # | Acceptance criterion |
|---|---|
| 4.1 | The FCA, grey list, comparison and country pages have titles and descriptions that answer the search. |
| 4.2 | The November 2026 FCA fines article is live, with every figure matching our records and the FCA source. |
| 4.3 | Addresses with a trailing slash redirect permanently to the address without one. |

## Stage 5: dependable data and honest numbers
| # | Acceptance criterion |
|---|---|
| 5.1 | Our own automated visits and searches are no longer recorded as visitors. |
| 5.2 | Each failing job is repaired and has a passing run, or its outside cause is recorded with evidence. |
| 5.3 | Sanctions evidence is refreshed and the date shown on country pages is within its limit. |

## Results
### Stage 1: passed, live 23 Dec 2026 (#506)
Walked on regactions.com at 1440px and 390px with analytics blocked: 12 journeys on each size, no page errors, no sideways scrolling.
- 1.1 Met. Heading and advice agree for every country (unit test over the full list) and on Hong Kong, Russia, Serbia, Lebanon, Nigeria and Singapore live.
- 1.2 Met. Four firm searches went from "Searching…" straight to the total.
- 1.3 Met. Barclays, HSBC, NatWest and Revolut each list their own records first. NatWest now also finds National Westminster Bank.
- 1.4 Met. FCA top penalties run £284.4m down to £216.4m.
- 1.5 Met. No raw code on any page walked.
- 1.6 Met. The homepage says "Not disclosed" where no amount was published.
- 1.7 Met. Latest records 0.76s to 0.94s, from 4.7s.
- Code review found two faults (record order on ties, activity rows out of step with the advice); both fixed before release.

### Stage 2: passed, live 23 Dec 2026 (#507)
Walked on regactions.com: six country reports at 1440px and 390px, no page errors, no failed requests, no sideways scrolling.
- 2.1 Met. FATF, sanctions and recommended treatment end 354px to 434px down a 900px screen.
- 2.2 Met. Guidance, score explanation and sources are open on all six.
- 2.3 Met. The right side now runs to about 1,650px beside a 2,050px page; it stopped near 1,000px before.
- 2.4 Met. A real sign-up sent the confirmation email within a minute. The button said "Confirm by email to watch", then "Watching" after the link was opened.
- 2.5 Met for detection, content and unsubscribe. The daily check recorded a silent first answer, then queued one alert about that country only when the saved answer differed. Unsubscribing took one click and cancelled the alert waiting to go. The alert itself goes out in the 07:00 digest; a test alert was left in that queue to prove the last step.
- Code review found six issues, all but one fixed before release. Left as is: if the database fails between queueing an alert and saving the new baseline, the same alert could be sent twice.
- Found on the walk: on phones, the eight countries with a local register showed it above the answers. Fixed with stage 3.

### Stage 3: released 23 December 2026 (PR #508, 4b98638)

| Criterion | Result |
| --- | --- |
| 3.1 Email option on country, comparison and FCA pages | Met. Checked on 6 pages at 1440px and 390px: no JavaScript errors, no sideways scrolling. Every other regulator page has it too. |
| 3.2 Page, confirmation, active, unsubscribed | Met for comparison, FCA and BaFin pages with real sign-ups and real confirmation emails. A first check stays silent; a later change queues one alert. |
| 3.3 Each sign-up step recorded | Met. "Submitted" and "confirmed" are both recorded with the page type. Confirmations were being lost before; fixed. |
| Production acceptance on the released commit | Passed. |
| Rehearsal records removed | Met, except one Lebanon watch kept until the 24 December morning email proves final delivery. |

### Stage 4: released 23 December 2026 (PR #509, 9dfee68)

| Criterion | Result |
| --- | --- |
| 4.1 Titles and descriptions answer the search | Met. The prerendered page and the loaded page agree on FCA, BaFin, grey list, country and comparison pages at 1440px and 390px. |
| 4.2 November 2026 FCA fines article live and correct | Met. Checked against the FCA fines page, the press release and all 11 Final Notices. The article quality check scored 91 of 100, not a pass: it only knows FCA fines in our records, so it flags the two court fines. Those were checked by hand. |
| 4.3 Trailing-slash addresses redirect permanently | Met. 308 to the address without the slash on page and API addresses, keeping any query. |
| Production acceptance on the released commit | Passed. |

Found on the walk and fixed in stage 5: comparisons without a page of their own answered 404 when opened directly, and the blog list changed its title after loading.

### EU sanctions change approved on 23 December 2026

The sanctions refresh stopped on 17 December because the EU source changed. All 110 measures on the five changed regimes are the same as before. What changed:

| Regime | Old end date | New end date | Checked against |
| --- | --- | --- | --- |
| Russia, sectoral | 31 July 2027 | 19 December 2029 | Council Decision (CFSP) 2026/2847, Article 9 |
| Türkiye, drilling | 30 November 2026 | 30 November 2027 | Council Decision (CFSP) 2026/2621 |
| Lebanon | 31 July 2026 | 31 July 2027 | Council Decision (CFSP) 2026/1767 (draft text and the Maltese sanctions board) |
| Belarus, Ukraine | No change | No change | New legal references only |

### Stage 5: released 24 December 2026 (PRs #510, #513 and #514, 7faf227)

| Criterion | Result |
| --- | --- |
| 5.1 Our own automated visits and searches are not recorded | Met. A live walk of 24 page loads and three production acceptance runs left no page views, searches or events behind. |
| 5.2 Failing jobs repaired, or the outside cause recorded | Met, with the outside causes below. |
| 5.3 Sanctions evidence refreshed, date shown and within 8 days | Met. Country pages show "checked 24 Dec 2026". |
| Production acceptance on the released commit | Passed. |
| Final live walk | Passed. 15 pages at 1440px and 390px: no errors, no failed requests, no sideways scrolling. |

**Repaired, each with a real successful run on 24 December**

| Regulator | New records | Notes |
| --- | --- | --- |
| FCA notices | 4 | First success since 9 December. |
| AFM (Netherlands) | 2 | |
| Finanstilsynet (Denmark) | 3 | 53 matched to stored records after the site changed its addresses. |
| FSS (South Korea) | 63 | October to December 2026. |
| FSCA (South Africa) | 0 | 611 read and up to date. |
| SFC (Hong Kong) | 21 | Criminal convictions that were not being read. |
| CSSF (Luxembourg) | 3 | |
| Finansinspektionen (Sweden) | 8 | SEB and Swedbank now show SEK 1 billion and SEK 4 billion; they showed 1 and 4. |

The scraper server was running code from October. It now runs f17e435; the old version is kept there as the branch `server-before-20261224`. It does not update itself after a release.

Older duplicate rows are now kept in line with the corrected record, so the site keeps hiding them. A copy of the affected rows from before that change is on the database server in `/root/regactions-backups`. A comparison with it found no row missing and no amount lost.

**Still failing on 24 December**

| Cause | Regulators |
| --- | --- |
| The regulator refuses automated visits. Not to be bypassed. | BaFin, TWFSC, OJK, ICO, CIRO |
| The regulator's site did not answer | SPK. AMF was down for maintenance that day. |
| The source returned no records | FTNO |

**Not yet proven:** the editorial engine has a new model and no live run yet. Its next scheduled run is 25 December, 03:00 UTC.

**Repaired later on 24 December**

- **Database firewall.** The script that refreshes GitHub's addresses had lost its quotes, and could not find `ipset` when run by cron. It is rewritten: 5,790 ranges are live, from 4,737. It replaces the live list only with a complete new one. The next full regulator run had no database timeouts.
- **Weekly Search Console report.** The key was replaced and the report ran.
- **CVM (Brazil, #516).** Each step of a case was stored as another sanction. A case is now updated in place, and 75 rows left from earlier steps were moved to the archive table `eu_fines_retired_entity_names`.

## Full live rehearsal, 25 December 2026 (#518, #519, #520)

Every sitemap address, 54 pages at desktop and phone size, the visitor journeys, and a real sign-up from form to unsubscribe were run on the live site.

| Found | Fixed |
| --- | --- |
| 12 FCA cases were stored twice; nine added about £78.7m to the total | Duplicates hidden, old addresses forward. The FCA record is 331 fines, £4,917,569,145.40, and matches the FCA's yearly totals. |
| Yearly reviews 2013 to 2025 and article charts carried wrong hand-typed figures | Corrected; charts are generated from the record |
| Theme filters missed FCA cases because themes were saved as text | All rows and the scraper now store lists |
| 152 sound FCA case pages were hidden from search engines | Page check compares readable text, so they are listed again (804 to 914 sitemap addresses) |
| Norway and Portugal feeds failing | Both ran on 25 December: Norway 42 read and 5 new; Portugal 6 read. 12 Portuguese pages that were not sanctions are hidden. |
| A mistyped search took about 10 seconds | Under 3 seconds; the suggestion itself takes about half a second |
| 154 pages were wider than a phone | Tables fit; the live acceptance run now measures them |
| Codes such as MARKET_ABUSE were shown on 153 saved pages | Words are shown |

**One mistake during the work.** A bundled repair script set off the FCA scraper's own start code, so an intended dry run re-saved 45 FCA fines. A comparison with the backup taken just before found no row or amount changed; planned theme corrections arrived early. Run repair scripts from source, never bundled.

**Still failing on 25 December.** Refusing or challenging automated visits: ICO, TWFSC, AUSTRAC, OJK, FMANZ. Timing out: SPK. Not run since September because their sites challenge automated visits: FINRA, MFSA.

Backup of the changed fields: `/root/regactions-repair-20261225/before.json` on the database server. Hidden rows are listed in `regulatory_case_suppressions` and can be restored by deleting the entry.

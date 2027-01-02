# RegActions - Project Knowledge

## Project Overview

Multi-regulator enforcement fines dashboard with 30+ global regulator scrapers. React 19 + Vite + Express, PostgreSQL (Hetzner), TypeScript.
**Prod:** https://regactions.com | **Repo:** github.com/MEMAtest/fca-fines-dashboard | **Deploy:** Vercel (auto on push to `main`)

## Key Commands

```bash
npm run dev              # Vite dev server (frontend, port 5173)
npm run dev:api          # Express API server (port 4000)
npm run build            # vite build + OG images + SEO prerender
npm test                 # Vitest unit tests
npm run test:e2e         # Playwright E2E (build first)
npm run scrape:fines     # FCA enforcement scraper
npm run scrape:fines:dry # Dry-run FCA scraper
npm run scrape:esma      # ESMA scraper (+ 17 other regulator scrapers)
npm run scrape:next-eight # Batch run multiple scrapers
npm run check:live-freshness  # Check scraper health
```

## Architecture

- **Frontend:** React 19 + Vite + React Router 7
- **Backend:** Express 5 server (`server.ts`, port 4000)
- **API (prod):** Vercel serverless functions in `api/` directory
- **Database:** PostgreSQL on Hetzner via `pg` driver
- **Charts:** Recharts 3
- **Animations:** Framer Motion
- **Email:** Resend API + AWS SES
- **Scraping:** Cheerio (HTML) + Puppeteer (JS-heavy sites)
- **Reading is public; exporting data needs a free sign-up** (emailed code, `api/account/*`). Get permission with `requireExportAccess` (`src/account/`) before loading export data; only `src/utils/fileDownload.ts` may create a download

## Directory Structure

```
├── api/                    # Vercel serverless routes
│   ├── fca-fines/          # 11 FCA endpoints (list, stats, trends, etc.)
│   ├── unified/            # Cross-regulator (stats, search, compare)
│   ├── alerts/             # Alert subscriptions
│   ├── digest/             # Daily digest subscriptions
│   ├── watchlist/          # Watchlist management
│   └── homepage/           # Homepage stats
├── src/
│   ├── pages/              # 23 React pages
│   ├── components/         # 51+ components
│   ├── hooks/              # 11 custom hooks
│   ├── styles/             # 27 stylesheets
│   ├── types.ts            # TypeScript types
│   ├── api.ts              # API client
│   ├── router.tsx          # React Router config
│   └── App.tsx             # Root component
├── server/
│   ├── services/           # Express services (fcaFines, hubs, homepage, etc.)
│   └── db.ts               # SQL client
├── scripts/
│   ├── scraper/            # 50+ scraper files
│   │   ├── scrapeFcaFines.ts         # Primary UK scraper
│   │   ├── scrapeEsma.ts, scrapeBafin.ts, scrapeAmf.ts, ...
│   │   ├── scrapeNextEight.ts        # Batch runner
│   │   ├── checkLiveRegulatorFreshness.ts
│   │   └── lib/                      # Shared scraper utilities
│   ├── generate-og-images.ts         # OG image generation (build step)
│   └── prerender-seo.ts             # SEO prerendering (build step)
├── migrations/             # SQL migrations
├── e2e/                    # Playwright tests
├── server.ts               # Express entry point
└── vite.config.ts          # Vite config (proxy /api → localhost:4000)
```

## Key Files

| File | Purpose |
|------|---------|
| `server.ts` | Express server entry (282 lines), serves API + static files |
| `server/db.ts` | PostgreSQL pool with `pg` driver |
| `api/fca-fines/list.ts` | Paginated fines list with filters |
| `api/fca-fines/stats.ts` | Annual statistics aggregation |
| `api/unified/search.ts` | Cross-regulator full-text search |
| `scripts/scraper/scrapeFcaFines.ts` | Primary FCA enforcement scraper |
| `scripts/scraper/lib/runScraper.ts` | Common scraper framework |

## API Routes

**FCA Fines (11):** `/api/fca-fines/{list,stats,trends,notifications,categories,years,sectors,firms,firm,breach,sector}`
**Unified (3):** `/api/unified/{stats,search,compare}`
**Alerts (4):** `/api/alerts/{subscribe,verify/[token],unsubscribe/[token],resend-verification}`
**Digest (3):** `/api/digest/{subscribe,verify/[token],unsubscribe/[token]}`
**Watchlist (3):** `/api/watchlist/{add,verify/[token],unsubscribe/[token]}`
**Account (7):** `/api/account/{start,verify,session,sign-out,export,checklist,country-ratings}` — tables in `migrations/20261228_export_members.sql`
**Other:** `/api/homepage/stats`, `/api/contact`, `/api/daily-digest`, `/api/search`, `/api/pageview`

## Environment Variables

**Required:**
```
DATABASE_URL=postgresql://fca_app:PASSWORD@89.167.95.173:5432/fcafines?sslmode=no-verify
PORT=4000
```

**Email:**
```
RESEND_API_KEY=              # Contact form emails
AWS_ACCESS_KEY_ID=           # SES for alerts/digests
AWS_SECRET_ACCESS_KEY=
AWS_SES_REGION=eu-west-2
SES_FROM_EMAIL=
```

**Optional:**
```
NEXT_PUBLIC_BASE_URL=https://regactions.com
FCA_YEARS=2026,2025         # Years to scrape
```

## Gotchas

- **`fca_fines.breach_categories` must be a real JSON list** — until 25 Dec 2026 the FCA scraper saved it as text holding a list, so theme filters skipped FCA cases. Write it with `sql.json(...)`, never `JSON.stringify(...)`. Older queries still wrap it in `CASE WHEN jsonb_typeof(col) = 'string' THEN (col #>> '{}')::jsonb ELSE col END`, which is harmless on real lists
- **Article chart figures are generated, never typed** — `scripts/generate-fca-chart-data.ts --write` builds `src/data/fcaChartData.ts` from the record (also runs in the build). A test checks the yearly reviews' totals against it
- **Research articles share one layout** — `src/data/articleProduct/model.ts` builds the page, `src/components/article/ArticleDocument.tsx` shows it, and `prerender-seo.ts` prints the same component as HTML. Every article needs an entry in `articleProduct/briefs.json` (takeaway, points, why, checks, headings); a test fails without one, or if a figure in it is not in the article or record. Case studies also need `caseStudies.json` and `articleTemplates.ts`. Cases and charts come from `scripts/generate-article-evidence.ts` (runs in the build)
- **Ask's fine wording rule has an index** — broad questions read `idx_canonical_ask_fine_<fingerprint>`. After changing `enforcementFinesOnlyPredicate` or `FINE_WORDING_SQL`, run `npx tsx scripts/run-ask-fine-index-migration.ts --apply` (dry run without `--apply`) and update the name in `fineWordingIndex.test.ts`. Until then Ask is correct but slow. Never edit the database function in place
- **The Outcome filter has an index too** — `idx_canonical_wording_<fingerprint>`. After changing the outcome rule in `enforcementOutcomeSql.ts`, run the "Developer API schema" workflow from your branch and update the name in `outcomeIndex.test.ts`. Until then the filter is correct but too slow to use
- **Ask's outcomes are judged from wording** — bans, suspensions, lost licences, convictions and warnings each have a sure rule and a wider "unsure" one in `server/services/askOutcomeSql.ts`. After changing one, read a sample of what it matches on the live records: "suspended" is usually a suspended fine. `scripts/checkAskAnswers.ts` checks Ask against the records every Sunday and after any release that touches Ask
- **Ask also gives rules, country risk and sectors** — `src/data/regulatoryRules/` holds what the law requires, each line with its exact provision and official page. Write a new one only after reading the official text, have somebody else check it against the source, and mark `guidance: true` when the source is a regulator's expectation. Country facts come from the same functions as the country page (`server/services/askContext.ts`); `src/data/ukFirmSectors.ts` gives UK firms the sector the FCA list omits
- **A person is not named once the regulator takes its notice down** (owner, 30 December 2026). The FINMA scraper hides them itself; for any other regulator add the row to `HIDDEN_ROWS` in `correctRecords202612.ts` and run "Corrected records". A dead link is not enough: the regulator's own current list must have dropped the person too (the OCC still lists people whose old PDFs give 404). Companies stay, marked as taken down
- **Ask says what its smaller UK regulators leave out** — `PARTIAL` in `src/data/askUnderstanding.ts` (SRA: law firms only, from September 2023; TPR: only the names it publishes, from July 2023; FRC: after any early-settlement discount). Types of firm are recognised by whole phrases in `askVocabulary.ts`: "energy" or "hospital" alone breaks real company names
- **ICO records say what the ICO did** — `scripts/scraper/lib/icoCases.ts` tells fines from reprimands, enforcement notices and prosecutions, and makes one record of a case that has two pages. Only a fine carries `MONETARY_PENALTY` or an amount; a court's confiscation order is not one. The records start in 2022. ico.org.uk has refused the collector since December 2026: do not read it from another machine. About 25 fines have no amount because the ICO's list did not give it
- **CMA fines come from a list read by hand** — `scripts/scraper/data/cmaCases.json`, one entry per company and decision, with its own fine after any appeal and the source's words. The collector never saves a headline: it lists newer announcements on the run record. Read them, update the list, then move `readTo` to that day. Fines still being appealed show no amount, overturned ones are left out, and so are individual doctors
- **PSR and TPR fines come from lists read by hand too** — `psrCases.json` and `tprCases.json`, saved by `lib/reviewedUkCases.ts`. The nightly run compares them with the live pages and puts anything new on the run record; read it and add it. A TPR fine listed again once it is paid is the same fine. People trading in their own name are in `leftOut`
- **SRA fines are read by a strict reader** — `lib/sraFines.ts` adds new fines on law firms by itself from the SRA's 50 latest decisions. A page with no figure, or two, goes on the run record instead: read it, then add it to `sraFines.json`, or its `read` list if there was no fine. The SRA takes decisions offline after about three years, so SRA rows are never retired (`KEEPS_OLD_ROWS`), and an old link can stop working. A firm's fines on one day are saved as one record with their total, because the public view keeps one row per page, day and amount. `scripts/corrections/reviewedUkCases.ts` must never hide SRA rows: the nightly run adds fines the list does not have
- **Ask keeps what it missed, not who asked** — `server/services/askMisses.ts` saves the wording of a question only when Ask gave an error or left something out, with the date and no time, and `api/cron/ask-misses.ts` deletes it within 90 days. The privacy notice and the note by the Ask box promise this, so change them together. Read the misses on `/ops`; the Monday email has totals only. Never copy questions into the repo, an issue or an email
- **Google runs our pages and obeys robots.txt while it does** — a feed it may not load shows it "Unable to load", and the page is dropped as empty ("Soft 404"). A public page's feed must be allowed in `public/robots.txt`; `src/robotsFeeds.test.ts` checks. An old address of an FCA fine is sent on by `fcaFineMovedCase.ts`; a retired article needs a redirect in `vercel.json`
- **Most page views are not people** — `server/services/visitorSplit.ts` splits `fca_pageviews` into our own testing, likely robots and views that could be people, for `/ops` and the daily email. It reads only the page, time and scrambled browser name; never quote the raw count as visitors. A test browser aimed at the live site must carry `RegActionsMonitor/1.0` in its name, or it is counted. `VERSIONS_BEHIND` rests on Chrome's two-week releases: look again if that pace changes
- **Where visits come from** — `server/services/visitDetails.ts` decides what is kept with a page view (country, town, linking site, device, a code that changes daily; never the address, and nothing at all when the browser sends Do Not Track or Global Privacy Control). `visitOrigins.ts` turns it into the `/ops` panel and the daily email, and `visitStories.ts` tells each visit page by page with what was pressed (page names: `src/utils/pageName.ts`). Keep `/privacy` in step with any change, and name a town only when two visits share it
- **RUNway shows the visitor report** — `/ops` has no sign-in secret, so nobody can open it. `api/cron/visitor-report.ts` saves the report every 15 minutes in `visitor_reports` and RUNway (Portfolio, RegActions, Visitors) reads that row; change the shape in both repos together. Past months are counted once: raise `YEAR_VERSION` after changing how robots are told apart
- **Firm names come from the network** — `networkKinds.ts` decides which networks are a firm, a company or a data centre, and only those are in `visit_networks`. Never record a home, mobile or unclear one: it can be a person's name. Visits from a data centre count as robots unless something was pressed. Reload the list with `scripts/load-networks.ts` a few times a year
- **Some amounts are fines because of their source** — `server/services/askFineSource.ts` lists the regulators whose stored amount is always a fine (SPK, ECB, CBI and others) and those that also need the notice to say so. Never add one whose amounts can be debts, redress or repaid profit (OSC, SEC)
- **A case's industry comes from one SQL expression** — `server/services/sectorSql.ts`: the regulator's label, then `readIndustries.ts` (cases read by hand), a clear name (an auditor, a bank), what the case says, the regulator's remit, then any other name (`industryRules.ts`). Each name rule has a cheap list of word pieces that must cover its pattern, or matches are silently lost. No question marks anywhere in it. Pages: `/sectors`, `src/data/industries.ts`. An industry counts the same regulators as Ask (`defaultRegulatorCodes`), and so does the list of cases once an industry is picked; other pages count only regulators with their own page
- **Legal duties by place are in `src/data/operatingRules.ts`** — a duty is claimed only for a link the law turns on (`linkTriggers`). The pages are `/countries/rules/*`
- **A visitor's country list stays in the address after `#`** — never send it to analytics; `src/main.tsx` strips it
- **Themes are filled in one place** — `scripts/scraper/lib/fillSubjects.ts` runs before every scraper saves: it reads the subject from the source's own words, and keeps a stored one when the page gives none. `fill-themes.yml` reads official notices nightly for regulators whose register omits the subject (FCA, FINRA, SEBI, FSCA). Which stored codes count as a theme is decided only by `isThemeCategory` in `src/utils/labelConversion.ts`
- **Whole lists are behind a key** — `/api/fca-fines/list` and `/api/uk-enforcement/search` need a registered API key. Our own pages use `/api/site/...` with the short-lived page token
- **OCC: one row per order, named after the party** — `scripts/scraper/scrapeOcc.ts` files a person's order under the person, not their bank. The scraper server (`/opt/regactions-scrapers`) does not update itself: after merging a scraper change, check out the new `main` there
- **Re-reading a past FCA year can add copies** — a few old names were tidied in the record, so `FCA_YEARS=2013` stores them again under the page's spelling. Compare the year with the FCA's own table afterwards
- **Correcting one row can uncover its old copies** — the site hides copies only while they match, so list every raw `eu_fines` copy in `suppressions` in the same change (`verifiedAmountCorrections.json`)
- **AUSTRAC has one page per case since Dec 2026** — `scripts/scraper/lib/austracCases.ts` reads them; the date is the day the court ordered the penalty, not the day the case began
- **ASIC headlines can give a group's total** — each company's own amount is in the release text; `sharesHeadlineAmount` holds the total until checked
- **AMF decisions often fine several parties: one row each** — `scripts/scraper/lib/amfFines.ts` reads each party's own fine from the release, and leaves the amount blank when the shares are unclear. The foot of each page lists other cases, so never read amounts from it. Older cases were read by hand (`amfRespondentSplits.json`, applied by `scripts/corrections/amfSplits.ts`) and hold the fine in force after any appeal; use only names the AMF's page still shows
- **An amount stored against a notice's address replaces the amount of every row on that notice** — `regulatory_amount_overrides` is joined by address, so a leftover total hides separate fines for each party. Remove it when a notice is split
- **A list folder's name in an address does not make it a list** — `src/utils/sourceLinks.ts` calls a link a list only when the folder's own page is the address. Matching the name anywhere hid 1,251 real notices. After changing the rule, raise `CHECKER_VERSION` in `check-regulatory-source-evidence.ts` so links set aside before are looked at again, and use `--pause-ms` when checking one regulator by hand (AMF needs 4500)
- **The globe and the Countries map share live counts** — `src/hooks/useRegulatorFigures.ts`; the `count` in `regulatorCoverage.ts` goes out of date, so never show it as a total
- **PDF notices need `pdf: poppler`** — a nightly job without it in `daily-fca-scraper.yml` reads no PDF and says nothing; amounts just stay empty. Turn it on together with `matchStoredByNotice` and `preserveExistingEnrichmentWhenIncomingAmountNull`, and first read every saved notice against its own ruling.
- **Indian (SEBI) penalties must prove themselves** — `lib/sebiPenalty.ts` reads only the final directions, and takes a sum only when its figures and words agree or a stated total adds up. A total owed by several people is never shown as one named firm's fine; the summary explains it. Read every saved order again after changing it
- **One word in a PDF is not a subject** — every Czech decision names the Czech National *Bank*, and most French ones the law on insurance. `lib/nationalNoticeSubject.ts` holds the rules for ACPR, FSMA, CNBCZ and CBI, each read against every saved notice. A row with `subjectFromNotice` replaces the stored subject
- **Belgium takes names off old notices** — the FSMA list has one line per notice, so any stored row for the same notice and date is the same case (`ONE_LINE_PER_NOTICE` in `lib/adoptStoredRows.ts`), and the copy that still has the name is brought into line
- **Czech fines can be lowered on appeal** — the decision still quotes the old ruling; `parseCnbczRuling` takes the sum that replaces it, or none
- **Portugal's CMVM names almost nobody since 2024** — `scrapeCmvm.ts` reads the whole decisions register daily and stores unnamed cases as `Unnamed party (CMVM-<case>)`. Keep the case number: the duplicate check ignores a link's `?GUID=`, so same-day cases merge without it. Suspended or challenged fines carry no amount on purpose. Newly named decisions are only reported; add them to `data/cmvmReviewedDecisions.ts` after review
- **FINRA fines come from its monthly reports** — the register gives no sums, so `scripts/scraper/data/finraMonthlyFines.json` holds them (rebuild with `build-finra-fines.ts --offline --cache <dir>`; the nightly job reads the three newest reports). FINRA's robots.txt forbids `/fda_documents/`, so never fetch the decisions. Keep requests 8 seconds apart: it answers 429 otherwise. The full export has answered 403 since September 2026, so new cases come from the same reports (`lib/finraReportCases.ts`). The largest fines are only in the press pages at the back of a report, without a case number: add those by hand to `data/finraPressFines.json`. `regulatory_amount_overrides` wins over a stored amount, so run `retireFinraAssessments.ts` after a big load. Joint fines, repaid profit and misprinted sums stay blank. A fine shared with exchanges shows FINRA's part
- **A case without a fine says how it ended** — the sentence at the end of `summary` ("Outcome in …:", "Complaint only:", "Fine not stated separately:", "Outcome not published:") sets the label (`src/utils/fineAmountLabel.ts`) and the outcome filter, so never reword it. FINRA: `lib/finraOutcomeSync.ts` runs nightly and lists cases a person must read; add those to `data/finraReadOutcomes.json`. Others: `scripts/corrections/data/readOutcomes.json`, applied by `recordReadOutcomes.ts`. A fine named on a first decision and its appeal counts once
- **A regulator that moves its documents doubles its cases** — FINRA's old `www.finra.org` rows are hidden by `scripts/corrections/suppressFinraOldAddress.ts`. Load fines onto the new rows first
- **Regulator logos are the regulator's own, never drawn** — `src/data/regulatorLogoFiles.ts` lists each file and where it came from; `-mark` files are the emblem cut from the logo so it reads at badge size. Look at a new one at 44x30 before adding it (one regulator carried another body's badge). Put `RegulatorMark` beside any regulator code a reader sees
- **A dead notice is deleted, moved or withdrawn: say which** — Italy, Germany, Luxembourg, Austria and the Isle of Man delete notices after about five years (`isRetiredNotice` in `src/utils/sourceLinks.ts`). Moved ones go in `scripts/scraper/lib/movedNotices.ts`. A notice the regulator withdrew, as the FCA did for the overturned LIBOR and EURIBOR cases, comes off the site: add it to a correction script and run the "Corrected records" workflow
- **AUSTRAC refuses the link checker** — its nightly job reads AUSTRAC's own pages, and `lib/confirmListedNotices.ts` records each notice they link to as confirmed. Do not make the checker pretend to be a browser
- **Serious labels need whole words** — market abuse and money laundering are matched by `scripts/scraper/lib/accusingLabels.ts` (FCA: `lib/fcaBreachKeywords.ts`). Loose letters marked firms with "Trading" in their name, every Malaysian case (the "Capital Markets" Act) and Turkish custodians ("saklama" holds "aklama"). Turkey's Article 104 "market-disrupting actions" are market abuse that is not a crime, never "market manipulation"
- **A word in an SEC release is not its subject** — `lib/secSubjects.ts` decides fraud, bribery, insider trading and market manipulation. It sets aside the names of bodies (the "Fraud Section", the "FCPA Unit"), thanks, warnings and earlier cases, and keeps the label when in doubt. Read every stored case a change would relabel
- **Name the party, not the company the case is about** — SESC and SEBI titles often name a company whose shares were traded. `lib/sescCase.ts` and `extractSebiParty` return no party when the notice names none, and the notice's own title is shown
- **Official lists are shown, not scored** — `src/data/officialLists.ts` answers the six lists for the country page, print and prerender; `src/pages/countries/mapLayers.ts` colours the map. Only the FATF and EU high-risk lists affect scores, and that happens elsewhere. `check-official-lists.ts` looks for new US and French editions every Sunday; read the new names from the official text, then update `usCountryLists.ts` or `frenchTaxList.ts`
- **The weekly and monthly country updates stop at a gate** — `scripts/country-risk/lib/releaseGate.ts` rates every place on the list with the published method and refuses the update if one has no rating or lacks sanctions coverage. Its test runs on every change: when it names a new place, give that place what it lacks before merging. The stored 2.0.0 run is history only and may say `insufficient-data`
- **The weekly update replaces the sanctions record and runs only its own tests first** — `countryRisk*`, `sanctions*` and `scripts/country-risk/lib`. Every other test first meets the new record in the monthly update, on the 1st, with no database set. Its build has the database set, so it also rewrites the article and chart figures (`fcaChartData.ts` and three others); the update publishes only `sanctionsApprovedData.ts` and `euSanctionsRegimeData.ts` (`add-paths` in the workflow), because none of its tests read the others. So a test that reads the record must hold for next Sunday's record too: take its day from `RECORD_MOMENT` and the places whose recorded dates have passed from `DATES_TO_CHECK` (`src/test/recordMoment.ts`), and the renewals the pages must show from `OPEN_RENEWALS` (`src/test/euRenewals.ts`). Never write a fixed day, or either list, into a test that reads the record: a later day goes stale, and an earlier one falls before a programme's start date, which is the date of its latest consolidated act and moves on with every amendment. A test that reads today's date uses `datesToCheckOn(new Date())`. EU end dates are days in Brussels. `euSanctionsRenewal.ts` holds renewals the EU's map does not show yet; an entry stops attaching by itself once the map catches up
- **A date in the sanctions record never lowers a rating** — `countryRiskMinimumScore.ts` counts a reviewed measure until the record stops listing its programme as in force. A passed end date only adds a sentence to the reader's note (`endDatePassed`): the EU's map can show a renewal months late, and Belarus would otherwise have dropped from 7.0 to 4.7 on 1 March 2027. Add a measure to `reviewed` on the day it applies, after reading the official text. Every Sunday `scripts/country-risk/check-end-dates.ts` opens an issue a week before an end date in the record, or a renewal on file, runs out (`lane=end-dates` runs it alone). Adding the next renewal to `euSanctionsRenewal.ts` clears the page, that sentence and the issue
- **Sanctioned name counts come from the database** — `refresh-sanctioned-names.ts` runs daily and writes `names-un`, `names-uk`, `names-eu` and `names-us` rows to `country_risk_source_runs`. A new country spelling stops that list from saving: add it to `NAMES` in `scripts/country-risk/lib/sanctionedNames.ts`. Never add the four lists together, they overlap
- **A firm's own country ratings are only ever added to** — `member_country_ratings` keeps every decision, its reason and what our rating was that day; the newest row per country is in force. Never update or delete a row from the site. `src/data/ownRatings.ts` decides when a decision is worth another look
- **"No sanctions" and "no duty" need a finished check** — use `buildCountryHubView` (not `buildCountryView`) for anything a reader sees: it also checks that sanctions instruments are still current. `src/data/countryRules.ts` holds what UK, EU, French and US law asks because of a country; read the official text before changing a line. Ukraine is not sanctioned but its occupied regions are (`src/data/occupiedRegions.ts`)
- **Excel files are written in `src/utils/workbook.ts`** — the xlsx library cannot style cells, so it only zips the sheets. `src/data/countryWorkbook.ts` fills the country file; its scores must match the pages, and own ratings are included only when they were read
- **Research papers bring their own pictures** — `src/data/blogDataPapers.ts` holds the text, `src/components/article/papers/` the charts, placed after a section by its heading. Their figures are a dated copy in `src/data/papers/` (built by `scripts/generate-paper-data.ts --write`), and `papers.test.ts` checks the text against them. A limit goes in `thresholds.ts` only after reading the official text
- **The editorial engine writes articles Mon, Wed and Fri at 03:00 UTC** (`generate-article.yml`): `generate-ai-article.ts` picks a topic with enough evidence and drafts it, `review-article.ts` checks it, `approve-article.ts` publishes it with its brief. A rejected draft is kept as a run artifact and never reaches the site. Every run spends money on models, so do not start one by hand. The bot's push starts no other checks, so the page tests run inside the workflow. Topic words live in `editorialCalendar.ts`: use phrases, not single words ("safeguarding" alone brought in a police force)
- **A checker asked only for problems lists what is right too** — so the brief's checker labels each finding and `briefFaults` keeps the faults. When the head editor finds a slip everyone else missed, `headCorrection.ts` sends it back, the text is verified again, and the head editor decides again (twice at most). A topic title in `editorialCalendar.ts` must not promise a subject the cases may lack: "Safeguarding" in one made the writer tie it to a fine that had nothing to do with it
- **The engine's copy editor does not mark its own work** — it labels its remarks and `copyReview.ts` counts one only if the words it quotes are in the text. The same file finds cases told in too many sections and penalties credited to a regulator when a court ordered them. Anyone asked to correct a text must be given their own last version, or they start again and make the same mistake. Rehearse free of charge: run `review-article.ts --draft-path=` on a refused draft with `fetch` stubbed
- **Engine articles keep fixed headings in their text and show better ones** — the checks rely on "Key Enforcement Actions", "Analysis" and "Regulatory Implications", so the page swaps in `sections` from the article's brief. The brief also carries the search title (58 characters at most), which `approve-article.ts` saves as `seoTitle`. Topic titles in `editorialCalendar.ts` use the words people search for
- **Rewriting a live article** — put titles, cases and Markdown in `scripts/data/revisions/<date>/`, have somebody else compare every claim with its notice, record that in `qa.json`, then run `npx tsx scripts/revise-live-articles.ts <date> --write`. It checks the text against today's record, writes "About the Data" itself and keeps the address and first date. Also add the slug to `CONTROLLED_REVISION_SLUGS` in `blogArticles.ts` and update its brief. "$" is always read as US dollars, so write HKD or NZD before other amounts
- **A fine links to the article on its month** — `src/data/fcaReviews.ts` picks it for the FCA page, year pages, firm pages and case pages (live and prerendered); raise `YEARS.last` once a new yearly review is out. The monthly review of every other regulator is `src/data/globalMonthly2026.ts` (written by hand, at the editorial engine's own address so it skips that month); name the regulators it covers in `worldReviewFor`. New FCA cases get their page id in `lib/registerFcaCases.ts`, after each refresh: without one a case has no page
- **Sharing images read `scripts/og-art/*.jpg`** — copies of `public/research-art`, because the image library cannot read webp. Add both when adding a drawing
- **Do not add a 19th article quality check** — published articles are recognised by exactly 18 check ids, so fold a new rule into an existing check in `articleQuality.ts`
- **An article is marked checked only when every claim in it was** — `reviewed` and `sources` in `articleProduct/briefs.json`
- **Build has 3 steps:** `vite build` → `generate-og-images.ts` → `prerender-seo.ts`
- **Dev requires two processes:** Vite frontend (5173) + Express API (4000). Vite proxies `/api` to Express
- **SSL:** Use `sslmode=no-verify` for Hetzner self-signed cert

## Database

- **Host:** 89.167.95.173 (Hetzner), user `fca_app`, DB `fcafines`
- **Key tables:**
  - `fca_fines` (316+ rows) — FCA enforcement actions
  - `eu_fines` — Multi-regulator EU/global fines
  - `all_regulatory_fines` — Materialized view combining all sources
- **Full-text search:** `tsvector` columns with GIN indexes (migration 20260325)
- **9 tables total** in the database

## Scrapers

30+ global regulator scrapers in `scripts/scraper/`:
- **UK:** FCA (primary), FSCA
- **EU:** ESMA, BaFin, AMF, CNMV, AFM, DNB, CBI, ECB, CONSOB, FINMA
- **Americas:** SEC, CIRO, OCC, FRB, FDIC, CNBV, CVM, CMF
- **Asia-Pacific:** SEBI, MAS, HKMA, ASIC, SFC, CSRC, SESC, TWFSC, FMANZ
- **Middle East:** DFSA, FSRA, CBUAE
- **Caribbean:** JFSC, GFSC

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

# Country Decision Pack pilot

Start from **Build decision pack** on a country report, or open
`/countries/:slug/decision-pack` directly. The initial workflow is for a UK
payments or e-money compliance team reviewing a new payment corridor, a new
customer exposure, or existing exposure.

## Decisions and evidence are separate

- The published model supplies the baseline and source registry. The pack does
  not write to source records, score runs, approvals or the enforcement Board
  Pack. Effective dates, retained retrieval dates and the decision record time
  have distinct meanings.
- The firm records the exposure, policy, controls, any exception, outcome,
  rationale, decision owner and next review. For a proceed record it must supply
  a policy reference, at least one control and a verification reference. These
  checks are completeness checks, not a recommendation or approval to proceed.
- The browser keeps the draft in memory and does not send it to a save endpoint.
  Use non-sensitive descriptions and internal references. It is discarded on
  leaving the workspace; the firm files the downloaded PDF or JSON in its own
  system. There is no authenticated sign-off, shared history or reminder.
- Freezing pins a single dated copy of the decision and its evidence. The
  on-screen record and PDF use the same sections, and JSON retains the fields
  behind them. Going back to the draft and freezing again creates a new record;
  it cannot change an already downloaded file.
- A retained FATF capture hash does not prove linkage to a persisted scoring run.
  Sanctions catalogue fingerprints do not prove instrument applicability or
  independent legal validation. Stale or missing coverage does not show absence
  of restrictions. The pack links to the source and preserves these limitations.

## Pilot acceptance

Use synthetic data until a firm has agreed the decision scope, privacy controls
and record retention. Start with a UK-to-UAE corporate corridor, a jurisdiction
with a FATF call for action or sanctions programmes, and an incomplete/proxy
case. Include a hold that needs more evidence and an attempted proceed with no
verification reference. Compare the on-screen record, PDF and JSON for the
same rationale, source links, effective and retrieval dates, and limitations.
Do not treat a form completion or a referral to an official source as legal
clearance.

Before relying on the product for production sign-off, reconcile the exact FATF
capture to the operational source/scoring run and have sanctions changes reviewed
against the applicable legal instruments. Refresh the existing stratified
30-jurisdiction benchmark with like-for-like evidence vintages and permitted
access. Review material differences rather than tuning to another vendor's
bands. No external benchmark is imported into the score by this pilot.

In a supervised bake-off, ask three to five teams to assess the same scenarios
using their existing process and the pack. Record elapsed time, unsupported
claims, missing controls, and whether a separate reviewer can reproduce the
decision rationale using the exported evidence. An internal QA run is not buyer
or independent legal acceptance.

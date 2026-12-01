# Weekly FATF verification (Mac launchd + EX63)

Why FinCEN: the FATF black/grey list page is behind a bot challenge. We do not try to get past it: no headed browser, no retries.
The job makes ONE plain request to FATF (used only if it answers with the real page), then reads FinCEN's post-plenary news release,
"Financial Action Task Force Identifies Jurisdictions with Anti-Money Laundering, Combating the Financing of Terrorism, and
Counter-Proliferation Finance Deficiencies" (fincen.gov, US government work, public domain, plain HTTP with a descriptive User-Agent).
The newest one is found on `https://www.fincen.gov/news/news-releases` (the page only shows the latest ~20 items; later pages repeat page 1, and there is no RSS).
FinCEN's release gives the plenary date, the jurisdictions ADDED to and REMOVED from the grey list, and the black list; it does not print the whole grey list.
So the check is: our grey list with FinCEN's additions/removals applied must equal ours, and the black list must equal FinCEN's.
Limits: FinCEN publishes weeks after a plenary (and skipped June 2026), so when its newest release is older than the plenary we hold the job says
`FATF_NOTE: ... Nothing to verify yet` and does NOT refresh the evidence date. The EU high-risk third-countries list (EUR-Lex) lags FATF and differs
in scope, so it is not used. The source URL, date and SHA-256 of what was read are recorded in `src/data/fatfStatus.ts`
(`FATF_VERIFIED_SOURCE_URL`, `FATF_VERIFIED_AT`, `FATF_LIST_SHA256`). Parser and tests: `scripts/lib/fatfFincen.ts`, `scripts/lib/fatfFincen.test.ts`
(fixtures in `scripts/ops/fixtures/fincen-*.html`). Test a saved release: `npm run country-risk:verify-fatf -- --fincen-file <release.html>`.
The job's repo checkout is `${FATF_REPO:-$HOME/code/regactions-fatf}` (never ~/Documents: macOS blocks it for scheduled jobs).

How it runs
- launchd agent `~/Library/LaunchAgents/com.mema.regactions-fatf-verify.plist`: Mondays 06:00 local (London). A missed run fires at next wake.
- Script `scripts/ops/fatf-verify-weekly.sh` (installed copy: `~/bin/regactions-fatf-verify.sh`):
  fresh worktree off origin/main under `~/mema-worktrees/`, then `~/bin/rx` runs
  `npm run country-risk:verify-fatf -- --write --update` on EX63 and writes changed files back.
  If evidence changed it commits, pushes `automation/fatf-verify-mac-<stamp>`, opens a PR with the Mac's `gh` auth, waits for CI,
  tests the result (the watch exits 0 on red) and squash-merges only if green. The worktree is removed afterwards.
- No runner is registered on the public repo and no token is stored on EX63.

Check it
- `tail ~/Library/Logs/regactions-fatf-verify.log` (stderr: `regactions-fatf-verify.err`); `launchctl list | grep fatf-verify`.
- Run now: `~/bin/regactions-fatf-verify.sh`.
- Freshness: `verifiedAt` in `src/data/fatfStatus.ts`; source health at the `country-risk` issue in GitHub.
- Failures raise a macOS notification and a `NOTIFY (osascript rc=N)` log line. A good week logs one `SUCCESS:` line.

Drift handling (self-updating)
- Exit 1 used to mean "a person must edit `src/data/fatfStatus.ts`". The job now runs verify with `--update`: `scripts/lib/fatfAutoUpdate.ts`
  reads the lists (and the plenary date) from the source (FATF page structure, or FinCEN's release) and rewrites `fatfStatus.ts` (grey/black additions and removals,
  `FATF_LAST_PLENARY`, next-plenary month, recent/log changes, `FATF_UPDATED_THIS_CYCLE` reset) plus the pinned head counts in `countries.test.ts`.
- It then runs the full vitest suite on EX63 and subtracts failures that already exist on origin/main, so only failures the update causes count
  (the narrative/wording tests usually trip on a real plenary: they must be rewritten by a person).
- It opens a PR whose body lists each change (country, old to new status, FATF source date, page SHA-256), waits for CI, re-reads the result
  (`gh pr checks --watch` exits 0 on red) and squash-merges only if tests and CI are green and no guardrail tripped.
- Guardrails (PR opened, notification fired, nothing merges): empty or under-5 grey list, empty black list, a country name that cannot be matched,
  structured read disagreeing with the name-search read, more than 5 countries changed, any black-list change, mismatched/missing/older plenary date,
  list changed with no new plenary date, or new test failures.
- Scores: country scores are computed from `fatfStatus.ts`, so they move with the merge. `scoreSnapshots.json` is append-only and forward-only;
  the Monday 06:30 UTC weekly-score-snapshot workflow records the new scores. The job never edits or back-dates snapshots.
- Test without touching live data (never pushes, opens a PR or merges, but runs the real tests and the real notification):
  `FATF_FIXTURE=scripts/ops/fixtures/fatf-page-drift.txt ~/bin/regactions-fatf-verify.sh` (also `fatf-page-broken.txt`, `fatf-page-mass.txt`, `fatf-page-base.txt`).
  `FATF_BASE=<branch>` runs a not-yet-merged branch; `FATF_LOG=<file>` redirects the log. Running the script WITHOUT `FATF_FIXTURE` is a live run.
- Keep `~/bin/regactions-fatf-verify.sh` identical to `scripts/ops/fatf-verify-weekly.sh` (`cp` after each change).

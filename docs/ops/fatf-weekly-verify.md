# Weekly FATF verification (Mac launchd + EX63)

Why: the FATF black/grey list page is behind a Cloudflare challenge that GitHub-hosted runners cannot pass, so the
`fatf-weekly-fragile` job in `country-risk-source-assurance.yml` can only retain old evidence, which goes stale after 14 days.
A headed browser from the EX63 IP does pass. The sanctions promotion no longer depends on the FATF job.

How it runs
- launchd agent `~/Library/LaunchAgents/com.mema.regactions-fatf-verify.plist`: Mondays 06:00 local (London). A missed run fires at next wake.
- Script `scripts/ops/fatf-verify-weekly.sh` (installed copy: `~/bin/regactions-fatf-verify.sh`):
  fresh worktree off origin/main under `~/mema-worktrees/`, then `~/bin/rx` runs
  `FATF_BROWSER_HEADLESS=false xvfb-run npm run country-risk:verify-fatf -- --write` on EX63 and writes changed files back.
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
  reads the lists (and the plenary date) from the FATF page's own structure and rewrites `fatfStatus.ts` (grey/black additions and removals,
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

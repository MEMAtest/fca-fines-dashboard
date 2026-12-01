#!/bin/zsh
# Weekly FATF list re-verification AND self-update, run from the Mac (launchd) with the heavy work on EX63 via rx.
# FATF's own site sits behind a bot challenge; we do not try to get past it. The job makes one plain request to FATF, then
# reads FinCEN's public post-plenary release (fincen.gov, US government work, no challenge) and checks our lists against it.
#   in sync        -> PR with refreshed evidence metadata, merged when CI is green
#   drift          -> regenerate src/data/fatfStatus.ts from the FATF page, run the FULL test suite, open a PR whose body lists
#                     every change, merge only when tests and CI are green AND no guardrail tripped
#   guardrail trip -> PR is opened, a notification fires, nothing merges
# Test a branch before it is merged: FATF_BASE=<branch> ... 
# Test without touching live data:  FATF_FIXTURE=scripts/ops/fixtures/fatf-page-drift.txt ~/bin/regactions-fatf-verify.sh
#   (fixture mode never pushes, opens a PR or merges; it still runs the real tests and fires the real notification)
# Installed copy: ~/bin/regactions-fatf-verify.sh   Agent: ~/Library/LaunchAgents/com.mema.regactions-fatf-verify.plist
set -uo pipefail
export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/bin:/usr/bin:/bin:/usr/sbin:/sbin"
REPO="${FATF_REPO:-$HOME/code/regactions-fatf}"  # outside ~/Documents: launchd jobs get EPERM there (macOS privacy)
LOG="${FATF_LOG:-$HOME/Library/Logs/regactions-fatf-verify.log}"
STAMP=$(date +%Y%m%d-%H%M%S)
BRANCH="automation/fatf-verify-mac-$STAMP"
WT="$HOME/mema-worktrees/fatf-verify-$STAMP"
FIXTURE="${FATF_FIXTURE:-}"
OUT=$(mktemp "${TMPDIR:-/tmp}/fatf-verify-out.XXXXXX")
mkdir -p "$(dirname "$LOG")"
log() { echo "$(date '+%Y-%m-%d %H:%M:%S') $*" >> "$LOG"; }
notify() {
  # Always log the message and what osascript said, so the log proves the notification was attempted.
  local m="${1:0:200}"; osascript -e "display notification \"${m//\"/\'}\" with title \"RegActions FATF verify\" sound name \"Basso\"" >/dev/null 2>&1
  log "NOTIFY (osascript rc=$?): $m"
}
cleanup() { rm -f "$OUT"; cd "$REPO" 2>/dev/null && git worktree remove --force "$WT" >/dev/null 2>&1; git -C "$REPO" branch -D "$BRANCH" >/dev/null 2>&1; }
fail() { log "FAILED: $1"; notify "Failed: $1 (see ~/Library/Logs/regactions-fatf-verify.log)"; cleanup; exit 1; }

log "start${FIXTURE:+ (FIXTURE MODE: $FIXTURE, no push/PR/merge)}"
git -C "$REPO" fetch -q origin main >>"$LOG" 2>&1 || fail "git fetch"
git -C "$REPO" worktree add -q -b "$BRANCH" "$WT" "${FATF_BASE:-origin/main}" >>"$LOG" 2>&1 || fail "worktree add"
cd "$WT" || fail "cd worktree"

if [ -n "$FIXTURE" ]; then
  VERIFY="npm run country-risk:verify-fatf -- --update --file $FIXTURE"
else
  VERIFY='npm run country-risk:verify-fatf -- --write --update'
fi
# Plain HTTP only, no browser. rx runs it on EX63 and writes changed files back here.
~/bin/rx bash -c "$VERIFY" >"$OUT" 2>&1
rc=$?
grep -v "^FATF_PR_BODY\|^$" "$OUT" | tail -15 >> "$LOG"

pr_wait_and_merge() { # $1 = PR url; returns 0 only if merged
  sleep 45
  for i in {1..80}; do
    out=$(gh pr checks "$1" 2>&1)
    echo "$out" | grep -qE $'\tpending|\tqueued|\tin_progress' || break
    sleep 30
  done
  out=$(gh pr checks "$1" 2>&1)
  # `gh pr checks --watch` exits 0 on red, so read the result: need at least one pass, no fail/cancel/pending.
  if echo "$out" | grep -qE $'\tfail|\tcancel|\tpending' || ! echo "$out" | grep -qE $'\tpass'; then
    log "checks not green:\n$out"; return 1
  fi
  gh pr merge "$1" --squash >>"$LOG" 2>&1 || return 1
  return 0
}

case $rc in
0)
  if [ -z "$(git status --porcelain -- src scripts)" ]; then
    log "SUCCESS${FIXTURE:+ (fixture)}: FATF lists in sync with the source; no evidence change, nothing to do"; cleanup; exit 0
  fi
  [ -n "$FIXTURE" ] && { log "SUCCESS (fixture): in sync; would open an evidence-refresh PR"; cleanup; exit 0; }
  git add -A src scripts
  git commit -qm "data(country-risk): refresh FATF evidence (weekly Mac verification)" >>"$LOG" 2>&1 || fail "commit"
  git push -q origin "HEAD:$BRANCH" >>"$LOG" 2>&1 || fail "push"
  PR=$(gh pr create --base main --head "$BRANCH" --title "data(country-risk): refresh FATF evidence (weekly Mac verification)" \
    --body "Automated weekly re-verification of the FATF black/grey lists against FinCEN's public post-plenary release, run from EX63 via the Mac. The curated list was confirmed in sync; only verification metadata changed." 2>>"$LOG" | tail -1)
  [ -n "$PR" ] || fail "gh pr create"
  log "opened $PR"
  if pr_wait_and_merge "$PR"; then log "SUCCESS: FATF lists in sync; evidence refresh merged $PR"; cleanup; exit 0; fi
  notify "Evidence PR $PR checks not green; left open"; cleanup; exit 1 ;;
4|5)
  SUMMARY=$(grep '^FATF_SUMMARY:' "$OUT" | head -1 | sed 's/^FATF_SUMMARY: //')
  GUARDS=$(grep '^FATF_GUARDRAIL:' "$OUT" | sed 's/^FATF_GUARDRAIL: //' | paste -sd';' -)
  BODY=$(sed -n '/^FATF_PR_BODY_BEGIN/,/^FATF_PR_BODY_END/p' "$OUT" | sed '1d;$d')
  NCH=$(echo "$SUMMARY" | tr ';' '\n' | wc -l | tr -d ' ')
  SHORT="$NCH change(s), FATF $(echo "$SUMMARY" | sed -n 's/.*(FATF \(.*\))$/\1/p')"
  log "DRIFT: $SUMMARY${GUARDS:+ | GUARDRAILS: $GUARDS}"
  # The full suite, including the wording and score tests, on the regenerated files. Failures that already exist on
  # origin/main (EX63 lacks some local files and binaries) are subtracted, so only failures the update causes count.
  failed_tests() { python3 -c 'import json,sys
d=json.load(open(sys.argv[1]))
for f in d["testResults"]:
    for t in f["assertionResults"]:
        if t["status"]=="failed": print(f["name"].split("/ws/",1)[-1].split("/",1)[-1]+" > "+t["fullName"])
    if f["status"]=="failed" and not any(t["status"]=="failed" for t in f["assertionResults"]): print(f["name"]+" > suite failed to run")' "$1" | sort -u; }
  ~/bin/rx bash -c 'npx vitest run --reporter=json --outputFile=.fatf-tests-after.json >/dev/null 2>&1; true'
  failed_tests .fatf-tests-after.json > "$OUT.after"
  if [ -s "$OUT.after" ]; then
    git stash -q -- src scripts && ~/bin/rx bash -c 'npx vitest run --reporter=json --outputFile=.fatf-tests-base.json >/dev/null 2>&1; true'; git stash pop -q
    failed_tests .fatf-tests-base.json > "$OUT.base"
    comm -23 "$OUT.after" "$OUT.base" > "$OUT.new"
  else : > "$OUT.new"; fi
  log "tests: $(wc -l < "$OUT.after" | tr -d ' ') failing after the update, $(wc -l < "$OUT.new" | tr -d ' ') caused by it"
  trc=0; [ -s "$OUT.new" ] && trc=1
  [ $trc -ne 0 ] && head -8 "$OUT.new" >> "$LOG"
  if [ $trc -ne 0 ]; then
    FAILED=$(cut -c1-160 "$OUT.new" | head -8 | paste -sd';' -)
    BODY="$BODY

Full test suite FAILED on the regenerated file, so this will not auto-merge. New failures: $FAILED"
    GUARDS="${GUARDS:+$GUARDS; }full tests failed"
  fi
  rm -f "$OUT.after" "$OUT.base" "$OUT.new" .fatf-tests-after.json .fatf-tests-base.json
  if [ -n "$FIXTURE" ]; then
    log "DRY RUN (fixture): would open a PR titled 'data(fatf): update FATF lists ($SHORT)'; body:\n$BODY"
    if [ $rc -eq 5 ] || [ $trc -ne 0 ]; then notify "FATF drift needs a person: ${GUARDS:-see log} ($SHORT)"; else notify "FATF drift auto-update ready: $SHORT"; fi
    log "RESULT (fixture): rc=$rc tests=$trc"
    cleanup; exit 0
  fi
  git add -A src scripts
  git commit -qm "data(fatf): update FATF lists ($SHORT)" >>"$LOG" 2>&1 || fail "commit"
  git push -q origin "HEAD:$BRANCH" >>"$LOG" 2>&1 || fail "push"
  PR=$(gh pr create --base main --head "$BRANCH" --title "data(fatf): update FATF lists ($SHORT)" --body "$BODY" 2>>"$LOG" | tail -1)
  [ -n "$PR" ] || fail "gh pr create"
  log "opened $PR"
  if [ $rc -eq 5 ] || [ $trc -ne 0 ]; then
    notify "FATF drift PR $PR NOT merged, needs a person: ${GUARDS:-see PR}"; log "STOPPED: $PR left open (${GUARDS})"; cleanup; exit 1
  fi
  if pr_wait_and_merge "$PR"; then
    log "SUCCESS: FATF drift ($SUMMARY) auto-updated and merged $PR"; notify "FATF lists updated and merged: $SHORT"; cleanup; exit 0
  fi
  notify "FATF drift PR $PR checks not green; left open"; cleanup; exit 1 ;;
*)
  fail "verify-fatf exit $rc (1 = drift but no update possible, 2 = no source readable, 3 = verifier error)" ;;
esac

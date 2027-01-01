# Daily Australian evidence

The workstation reads the public DFAT page once daily at 06:40 London time. From a signed-in GitHub CLI the command is

```sh
set -o pipefail
node scripts/country-risk/dispatch-australia.mjs | gh workflow run country-evidence-watch.yml --repo MEMAtest/fca-fines-dashboard --ref main --json
```

Only the public programme section, its timestamp, source address, section hash and original page hash go to the existing workflow. The section digest is checked again in the runner. The same 35-source compiler, comparison, 12-minute capture window and change review run for both paths. The receipt proves what bytes were compared. It depends on the trusted workstation and repository dispatch permissions for provenance.

At 07:22 UTC the schedule checks for a successful dispatch on main that day. If one has not completed successfully, including when the workstation is offline, it starts a direct comparison. A missing source still fails that check. A dispatch without an input also starts a direct comparison. Inspect the capture and comparison reports associated with the full run before making any decision on a flagged change.

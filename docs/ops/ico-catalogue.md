# UK enforcement catalogue

The UK loader can read a freshly collected, complete public ICO catalogue, including reprimands and other non-monetary cases. Run the standalone Node 22+ collector on the designated workstation. It needs no credentials to read the public data and respects the six-second interval between pages. Send stdout over the existing authenticated administrator connection to `bash scripts/ops/receive-ico.sh` from the deployment directory. Only a validated, complete delivery replaces the previous copy.

The UK job uses `REGACTIONS_ICO_CAPTURE=/var/lib/regactions/ico/latest.json` for the 05:00 UTC import. Schedule collection at 04:15 London time. If a capture is missing, incomplete or over four hours old, the job records the ICO failure, continues the other UK sources and returns an error. Check the workstation login session, network and last capture time. Do not refresh the timestamp on an earlier file.

Use `npm run scrape:uk-enforcement -- --ico-only --dry-run` with that variable for a read check. A production run without the dry-run flag inserts only unseen notice addresses. Paired notices count once. Existing notice-based amounts and names stay in place. New fines without a figure in the listing still need review against the official notice. Removing the environment variable restores direct server collection.

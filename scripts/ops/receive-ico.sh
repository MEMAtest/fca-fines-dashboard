#!/bin/bash
# Read the public catalogue from the existing administrator connection.
# A partial upload must leave the previous file intact and cannot change its timestamp.
set -euo pipefail
umask 077
cd /opt/regactions-scrapers
store=/var/lib/regactions/ico
mkdir -p "$store"
tmp=$(mktemp "$store/received.XXXXXXXX")
trap 'rm -f -- "$tmp"' EXIT
head -c 4000001 > "$tmp"
node --import tsx/esm --input-type=module - "$tmp" <<'NODE'
import { readIcoCapture } from "./scripts/scraper/lib/icoCapture.ts";
console.log("Verified ICO catalogue", readIcoCapture(process.argv[2]).length);
NODE
mv -- "$tmp" "$store/latest.json"

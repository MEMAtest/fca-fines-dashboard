import baseline from "../../src/data/countryEvidenceSnapshot.json" with { type: "json" };
import { compile } from "./compileEvidence.js";
import { compareEvidence } from "./evidenceDiff.js";
import { writeFileSync } from "node:fs";

const [dir, report] = process.argv.slice(2);
if (!dir || !report) throw Error("Provide a fresh capture directory and a new report path");
const next = compile(dir, { reportMissingDfat: true });
const result = compareEvidence(baseline, next);
const ages = Object.values(next.meta).map((r) => Date.now() - Date.parse(r.at));
const fresh = !result.missing?.length && ages.every((age) => age >= 0 && age < 24 * 3600000)
  && Math.max(...ages)-Math.min(...ages)<12*60_000;
writeFileSync(report, JSON.stringify({ fresh, ...result, metadata: next.meta }, null, 2), { flag: "wx" });
console.log({
  fresh,
  missing: result.missing ?? [],
  sourcesChecked: ages.length,
  changedSources: result.sources,
  changes: result.changes.length,
});
if (!fresh || result.reviewRequired) process.exitCode = 1;

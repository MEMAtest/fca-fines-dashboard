// No database client, credentials, ingestion or write path. Scheduled and local
// observations are labelled separately; never advance the published snapshot.
import { setTimeout as delay } from "node:timers/promises";
import { monitorRegister, sources, type Country } from "../lib/offshoreRegisters.js";

const maxBytes = 4 * 1024 * 1024;
const readPage = async (url: string) => {
  await delay(600);
  const response = await fetch(url, {
    headers: { "user-agent": "RegActions-register-monitor/1.0 (+https://regactions.com)" },
    redirect: "manual",
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error("HTTP " + response.status);
  if (!response.body || !response.headers.get("content-type")?.includes("text/html")) throw new Error("Expected HTML");
  let bytes = 0;
  const chunks: Uint8Array[] = [];
  const reader = response.body.getReader();
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) {
        await reader.cancel();
        throw new Error("Response too large");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks).toString("utf8");
};

const reports = await Promise.all((Object.keys(sources) as Country[]).map(code => monitorRegister(code, readPage)));
console.log(JSON.stringify({
  observedAt: new Date().toISOString(),
  scheduledRun: process.env.GITHUB_EVENT_NAME === "schedule" ? process.env.GITHUB_RUN_ID : null,
  comparison: "Dated offshore register indexes only; never evidence of ingestion or promotion.",
  reports,
}, null, 2));
// A register that refuses automated reading was not checked. It is named as a warning on every run, never
// counted as matched. The job fails when a register changed or could not be read for any other reason.
for (const report of reports) {
  if (report.status === "matched") continue;
  const blocked = report.status === "blocked";
  console.log(`::${blocked ? "warning" : "error"} title=${report.code} register ${blocked ? "not checked" : report.status}::${report.source} ${"reason" in report ? report.reason : "differs from the saved copy"}`);
  if (!blocked) process.exitCode = 1;
}
if (reports.every(report => report.status === "blocked")) process.exitCode = 1;

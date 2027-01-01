import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { WGI_2025 } from "../../src/data/governanceV4.js";
import { publishedWorkbook, verifyWorkbookHashes } from "./lib/wgiWatch.js";

async function read(url: string, limit: number) {
  const r = await fetch(url, { signal: AbortSignal.timeout(60_000), redirect: "error" });
  if (!r.ok || !r.body) throw Error(`WGI fetch failed with HTTP ${r.status} at ${url}`);
  let size = 0;
  const chunks: Uint8Array[] = [];
  const reader = r.body.getReader();
  for (;;) {
    const {done, value: chunk} = await reader.read();
    if (done) break;
    if ((size += chunk.length) > limit) throw Error("Unexpected WGI response size");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
async function hash(url: string) {
  return createHash("sha256").update(await read(url, 25_000_000)).digest("hex");
}
const published = publishedWorkbook((await read(WGI_2025.sourceUrl, 3_000_000)).toString("utf8"));
const report = {
  at: new Date().toISOString(), vintage: WGI_2025.vintage,
  published, publishedHash: await hash(published),
  catalogue: WGI_2025.workbook, catalogueHash: await hash(WGI_2025.workbook),
};
console.log(report);
if (process.env.WGI_REPORT) writeFileSync(process.env.WGI_REPORT, JSON.stringify(report, null, 2), {flag:"wx"});
verifyWorkbookHashes(report.publishedHash, report.catalogueHash);

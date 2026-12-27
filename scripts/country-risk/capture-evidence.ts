import { createHash } from "node:crypto";
import { mkdir, writeFile, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { origins, type Origin } from "./evidenceOrigins.js";

const dir = process.argv[2];
if (!dir) throw Error("Supply an evidence archive directory outside the repository");
await mkdir(dir, { recursive: true, mode: 0o700 });
const selected = process.argv.slice(3);
const queue = (Object.keys(origins) as Origin[]).filter((id) => !selected.length || selected.includes(id));
if (selected.some((id) => !queue.includes(id as Origin))) throw Error("Unknown source");
async function worker() {
  for (let id = queue.shift(); id; id = queue.shift()) {
    try {
      const url = origins[id];
      // The full UN SDG table took 176s to first byte and sometimes exceeded
      // three minutes. Keep the full table and its completeness checks.
      const signal = AbortSignal.timeout(id === "traffic" ? 300000 : 90000);
      // Retry a transient DFAT connection failure only. Never bypass an HTTP
      // refusal, certificate error or a challenge, or reuse yesterday's data.
      const request = () => fetch(url, { signal, redirect: "manual" });
      let res = await request().catch(async (error) => {
        const code = error?.cause?.code;
        if (id !== "au" || signal.aborted ||
            !["ECONNRESET","ETIMEDOUT","EAI_AGAIN","UND_ERR_CONNECT_TIMEOUT","UND_ERR_SOCKET"].includes(code))
          throw error;
        console.warn("au transient connection error", code, "retrying once");
        await new Promise(resolve => setTimeout(resolve, 2500));
        return request();
      });
      // Jersey occasionally responds 503. Retry once only when no waiting
      // period was specified; keep refusals and repeated outages visible.
      if (id === "je" && res.status === 503 && !res.headers.has("retry-after")) {
        await res.body?.cancel();
        console.warn("je unavailable (503), retrying once");
        await new Promise(resolve => setTimeout(resolve, 5000));
        res = await request();
      }
      if (id === "wci" && res.status >= 300 && res.status < 400) {
        const dest = new URL(res.headers.get("location") || "");
        if (
          dest.protocol !== "https:" ||
          !/^corpus-prod\.[a-f0-9]+\.r2\.cloudflarestorage\.com$/.test(dest.hostname)
        )
          throw Error("Unexpected PLOS host");
        res = await fetch(dest, { signal, redirect: "error" });
      }
      if (!res.ok || !res.body) throw Error("HTTP " + res.status);
      const parts: Uint8Array[] = [];
      let size = 0;
      const reader=res.body.getReader();
      for (;;) {
        const {done,value:chunk}=await reader.read();
        if(done) break;
        if ((size += chunk.length) > 20_000_000) throw Error("unexpected size");
        parts.push(chunk);
      }
      const body = Buffer.concat(parts);
      if (size < 120 || /just a moment\.\.\.|captcha challenge/i.test(body.toString("utf8", 0, 1500)))
        throw Error("Access page");
      const hash = createHash("sha256").update(body).digest("hex");
      const path = resolve(dir, hash);
      try {
        await writeFile(path, body, { flag: "wx", mode: 0o600 });
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== "EEXIST" || !(await readFile(path)).equals(body)) throw e;
      }
      const meta = { id, url, hash, size, at: new Date().toISOString() };
      await writeFile(resolve(dir, id + "-" + meta.at.replaceAll(":", "-") + ".json"), JSON.stringify(meta), {
        flag: "wx",
      });
      console.log(id, size, hash.slice(0, 10));
    } catch (e) {
      console.error(id, (e as Error).message, (e as {cause?:{code?:string}}).cause?.code ?? "");
      process.exitCode = 1;
    }
  }
}
await Promise.all([worker(), worker(), worker()]);

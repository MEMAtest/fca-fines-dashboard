import { createHash } from "node:crypto";
import { origins } from "./evidenceOrigins.js";

// The authenticated workflow dispatch contains the original <main> bytes.
// The same programme parser and comparison rules apply to either transport.
export function readDfatSection(input: string, now = Date.now()) {
  if (input.length > 24_000) throw Error("Excessive DFAT input");
  const { url, pageHash, hash, at, main } = JSON.parse(input);
  const age = now - Date.parse(at);
  if (url !== origins.au || typeof pageHash !== "string" || !/^[a-f0-9]{64}$/.test(pageHash) ||
      typeof main !== "string" || !Number.isFinite(age) || age < 0 || age >= 12 * 60_000)
    throw Error("Invalid or stale DFAT evidence");
  const body = Buffer.from(main, "base64");
  if (body.toString("base64") !== main || createHash("sha256").update(body).digest("hex") !== hash ||
      !/^<main[ >][\s\S]*<\/main>$/i.test(body.toString()) || /<(?:script|iframe|form|input|style)|captcha/i.test(body.toString()))
    throw Error("Invalid DFAT section or checksum");
  return {body, at: new Date(at).toISOString(), pageHash};
}

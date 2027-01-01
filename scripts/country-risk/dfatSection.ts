import { createHash } from "node:crypto";
import { load } from "cheerio";
import { origins } from "./evidenceOrigins.js";

// The authenticated workflow dispatch contains the original <main> bytes.
// The same programme parser and comparison rules apply to either transport.
export function readDfatSection(input: string, now = Date.now()) {
  if (input.length > 24_000) throw Error("Excessive DFAT input");
  const { url, pageHash, hash, at, main } = JSON.parse(input);
  const age = typeof at === "string" ? now - Date.parse(at) : NaN;
  if (url !== origins.au || typeof pageHash !== "string" || !/^[a-f0-9]{64}$/.test(pageHash) ||
      typeof main !== "string" || !Number.isFinite(age) || age < 0 || age >= 12 * 60_000 ||
      new Date(at).toISOString() !== at)
    throw Error("Invalid or stale DFAT evidence");
  const body = Buffer.from(main, "base64");
  const html = body.toString("utf8");
  if (body.toString("base64") !== main || createHash("sha256").update(body).digest("hex") !== hash ||
      !Buffer.from(html).equals(body) || html.length > 12_000 ||
      !/^<main[ >][\s\S]*<\/main>$/i.test(html) || /<(?:script|iframe|form|input|style)|captcha/i.test(html))
    throw Error("Invalid DFAT section or checksum");
  // A valid checksum alone must not make a truncated dispatch count as a capture.
  const $ = load(html);
  const lists = $("main article ul");
  if ($("main").length !== 1 || !html.includes("United Nations Security Council Sanctions") ||
      !html.includes("Australian Autonomous Sanctions") || lists.length !== 4 ||
      lists.toArray().some(list => !$(list).children("li").text().trim()))
    throw Error("Incomplete DFAT programme section");
  return {body, at, pageHash};
}

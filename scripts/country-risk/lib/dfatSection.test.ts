import { createHash } from "node:crypto";
import { it, expect } from "vitest";
import { origins } from "../evidenceOrigins.js";
import { readDfatSection } from "../dfatSection.js";

const now = Date.parse("2027-01-01T07:00:00Z");
const html = `<main><article><h2>United Nations Security Council Sanctions</h2>
<ul><li>South Sudan</li></ul><h2>Australian Autonomous Sanctions</h2>
<ul><li>Russia/Ukraine</li></ul><ul><li>Serious corruption</li></ul>
<h2>Both</h2><ul><li>Syria</li></ul></article></main>`;
const body = Buffer.from(html);
const digest = createHash("sha256").update(body).digest("hex");
const sample = { url: origins.au, at: new Date(now - 1000).toISOString(), pageHash: digest, hash: digest, main: body.toString("base64") };

it("preserves exact DFAT bytes and their original time", () => {
  expect(readDfatSection(JSON.stringify(sample), now)).toEqual({body, at: sample.at, pageHash: digest});
});

it("rejects stale, future, offsite or altered evidence", () => {
  for (const change of [{at:new Date(now-720000).toISOString()}, {at:new Date(now+500).toISOString()},
    {at:[sample.at]}, {at:sample.at.slice(0, -1)}, {url:"https://example.com/"}, {main:"eA=="}, {hash:"0".repeat(64)}, {pageHash:"none"}])
    expect(() => readDfatSection(JSON.stringify({...sample,...change}), now)).toThrow();
});

it("rejects incomplete or unsafe sections even with a matching checksum", () => {
  for (const text of [html + html, html.replace("Australian Autonomous Sanctions", "Archive"),
    html.replace("<li>Syria</li>", ""), html.replace("<ul><li>South Sudan</li></ul>", ""),
    html.replace("Syria", "x".repeat(12_000)), html.replace("Syria", "<script></script>")]) {
    const main = Buffer.from(text).toString("base64");
    const hash = createHash("sha256").update(text).digest("hex");
    expect(() => readDfatSection(JSON.stringify({...sample, main, hash}), now)).toThrow();
  }
});

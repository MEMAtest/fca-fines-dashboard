// Standalone workstation job. Send only today's public sanctions programme
// section to the repository's own workflow. Never transmit browser state.
import {createHash} from "node:crypto";
const url = "https://www.dfat.gov.au/international-relations/security/sanctions/sanctions-regimes-currently-implemented-under-australian-sanction-law";
const response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(90_000) });
if (!response.ok) throw Error("DFAT HTTP " + response.status);
const page = Buffer.from(await response.arrayBuffer());
const sections = page.toString("utf8").match(/<main[ >][\s\S]*?<\/main>/gi);
if (sections?.length !== 1 || sections[0].length > 12000 ||
    !sections[0].includes("United Nations Security Council Sanctions") ||
    !sections[0].includes("Australian Autonomous Sanctions") ||
    /<(?:script|iframe|form|input|style)|captcha/i.test(sections[0])) throw Error("Unexpected DFAT layout");
const section = Buffer.from(sections[0]);
const hash = body => createHash("sha256").update(body).digest("hex");
const input = {
  url, at: new Date().toISOString(), pageHash: hash(page),
  hash: hash(section), main: section.toString("base64"),
};
console.error("DFAT public section", input.at, input.hash, section.length);
console.log(JSON.stringify({ dfat_section: JSON.stringify(input) }));

import { describe, expect, it } from "vitest";
import { buildEuFineRecord } from "../lib/euFineHelpers.js";
import { adoptAustracRows, austracCaseLinks, parseAustracCourtPage } from "../lib/austracCases.js";
import { buildAustracCourtEntries, parseAustracListPage } from "../scrapeAustrac.js";

const BASE = "https://www.austrac.gov.au/about-us/record-our-actions/enforcement-actions-taken";
const page = (title: string, ...parts: string[]) => `<main><h1>${title}</h1>${parts.join("")}</main>`;
const p = (text: string) => `<p>${text}</p>`;

const CASTRA = page("Castra Licensee Pty Ltd and Princeton Securities (NSW) Pty Ltd",
  p("We've applied for civil penalty orders against Castra Licensee Pty Ltd (Castra) and Princeton Securities (NSW) Pty Ltd (Princeton)."),
  p("On 10 December 2025, AUSTRAC applied, in separate proceedings, for civil penalty orders against Castra and Princeton for the alleged failure of each to lodge their report."),
  p("On 20 May 2026, both parties proposed a $45,000 penalty."),
  p("On 26 May 2026, the Federal Court of Australia made civil penalty orders against Castra including an order for Castra to pay a $50,000 pecuniary penalty plus $15,000 in costs. On the same day, the Federal Court of Australia made civil penalty orders in the separate proceedings against Princeton including an order for Princeton to pay a $45,000 pecuniary penalty plus $5,000 in costs."));
const STAR = page("The Star Pty Limited and The Star Entertainment QLD Limited",
  p("On 30 November 2022, we applied for civil penalty orders against The Star Pty Limited and The Star Entertainment QLD Limited (the Star Entities) for alleged non-compliance."),
  "<h2>Update 28 October 2026: Penalty order</h2>",
  p("The Federal Court has today ordered The Star Entertainment Group (The Star) to pay a penalty of $260m following findings the casino operator breached laws."),
  p("[T]he Star has received penalties of $200 million for conduct that overlaps."));
const ENTAIN = page("Entain Group Pty Ltd",
  p("On 16 December 2024, we applied for civil penalty orders against Entain Group Pty Ltd (Entain) for alleged non-compliance."),
  p("On 4 December 2026, AUSTRAC and Entain proposed a $185 million penalty. A hearing was scheduled for 10 December 2026 for Justice Thawley to consider the proposed penalty."),
  p("On 10 December 2026, the Federal Court of Australia ordered Entain to pay a $185 million penalty for its breaches of the Act and an agreed $7.35 million towards AUSTRAC’s legal costs."));
const OPEN_CASE = page("Mount Pritchard and District Community Club Ltd",
  p("On 30 July 2025, we applied for civil penalty orders against Mount Pritchard and District Community Club Ltd (Mounties) for alleged non-compliance."),
  p("Last year the Federal Court ordered Crown Melbourne to pay a $450 million penalty on 11 July 2023."));

describe("AUSTRAC court pages", () => {
  it("gives each party on a shared page its own penalty, on the day of the order", () => {
    expect(parseAustracCourtPage(CASTRA).map(({ firm, dateIssued, amount }) => [firm, dateIssued, amount])).toEqual([
      ["Castra Licensee Pty Ltd", "2026-05-26", 50_000],
      ["Princeton Securities (NSW) Pty Ltd", "2026-05-26", 45_000],
    ]);
  });

  it("reads 'today' from the dated heading, and keeps two companies in one case together", () => {
    expect(parseAustracCourtPage(STAR)).toMatchObject([{ dateIssued: "2026-10-28", amount: 260_000_000, ordered: true }]);
  });

  it("uses the order, not the application or the proposed penalty", () => {
    expect(parseAustracCourtPage(ENTAIN)).toMatchObject([{ firm: "Entain Group Pty Ltd", dateIssued: "2026-12-10", amount: 185_000_000 }]);
  });

  it("shows no penalty for an open case, even when the page mentions another firm's", () => {
    expect(parseAustracCourtPage(OPEN_CASE)).toMatchObject([{ dateIssued: "2025-07-30", amount: null, ordered: false }]);
  });

  it("lists each case page once", () => {
    const link = '<a href="/about-us/record-our-actions/enforcement-actions-taken/court-proceedings/tabcorp">Tabcorp</a>';
    expect(austracCaseLinks(`<main>${link}${link}<a href="/news">News</a></main>`, BASE)).toEqual([`${BASE}/court-proceedings/tabcorp`]);
  });

  it("leaves the site menu out of the notice list", () => {
    const html = `<main><ul><li><a href="/plan">Our emissions reduction plan 2024</a></li></ul><h2>2026</h2><ul>
      <li><a href="/a.pdf">Infringement Notice issued to Belside Pty Ltd (PDF, 501.54 KB)</a></li></ul></main>`;
    expect(parseAustracListPage(html, `${BASE}/infringement-notices`, "infringement_notices")).toMatchObject([
      { firmIndividual: "Belside Pty Ltd", dateIssued: "2026-01-01" },
    ]);
  });
});

describe("finding the stored AUSTRAC row", () => {
  const record = (html: string) => {
    const entry = buildAustracCourtEntries(html, `${BASE}/court-proceedings/x`)[0]!;
    return buildEuFineRecord({
      regulator: "AUSTRAC", regulatorFullName: "AUSTRAC", countryCode: "AU", countryName: "Australia", firmCategory: "Reporting Entity",
      currency: "AUD", rawPayload: null, ...entry,
    });
  };
  const row = (contentHash: string, summary: string, amount: number | null = null, updatedAt = "2026-12-01") =>
    ({ contentHash, firm: "Entain Group Pty Ltd (Entain) trading as Ladbrokes and Neds", dateIssued: "2024-12-16", amount, summary, updatedAt });

  it("updates the open case once the court decides, and moves its date", () => {
    const entain = record(ENTAIN);
    expect(adoptAustracRows([entain], [row("open", "AUSTRAC applied for civil penalty orders")])).toEqual([{ contentHash: "open", dateIssued: "2026-12-10" }]);
    expect(entain.contentHash).toBe("open");
  });

  it("never takes over an undertaking by the same firm", () => {
    const entain = record(ENTAIN);
    const before = entain.contentHash;
    expect(adoptAustracRows([entain], [row("other", "Entain is listed by AUSTRAC under ongoing enforceable undertakings in 2024.")])).toEqual([]);
    expect(entain.contentHash).toBe(before);
  });
});

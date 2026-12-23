import { describe, expect, it } from "vitest";
import type { UKEnforcementSeedRecord } from "../data/ukEnforcementSeed.js";
import { adoptStoredIdentities } from "../lib/fcaStoredIdentity.js";
import { parseFcaNewsRss, parseFinalNoticeText, parseNoticeSitemap, parseSitemapIndex } from "../lib/fcaFeeds.js";

const notice = (to: string, dated: string, action: string) =>
  `____ FINAL NOTICE ____ To: ${to} FRN: 960813 ${dated} ACTION 1. For the reasons given in this Final Notice, ${action}`;

describe("FCA published feeds", () => {
  it("reads press releases from the news feed and ignores other sites", () => {
    const items = parseFcaNewsRss(`<rss><channel>
      <item><title>FCA fines Equifax £781,000</title><link>https://www.fca.org.uk/news/press-releases/x</link><description>&lt;p&gt;Failures to protect  data&lt;/p&gt;</description><pubDate>Friday, December 18, 2026 - 07:00</pubDate><category>Press Releases</category></item>
      <item><title>Elsewhere</title><link>https://example.com/x</link><pubDate>Friday, December 18, 2026 - 07:00</pubDate></item>
    </channel></rss>`);
    expect(items).toEqual([{ title: "FCA fines Equifax £781,000", type: "Press Releases", dateIssued: "2026-12-18", description: "Failures to protect data", url: "https://www.fca.org.uk/news/press-releases/x" }]);
  });

  it("finds notices uploaded since the cutoff", () => {
    expect(parseSitemapIndex("<sitemapindex><sitemap><loc>https://www.fca.org.uk/sitemap-main.xml?page=1</loc></sitemap><sitemap><loc>https://example.com/a.xml</loc></sitemap></sitemapindex>"))
      .toEqual(["https://www.fca.org.uk/sitemap-main.xml?page=1"]);
    const url = (path: string, date: string) => `<url><loc>https://www.fca.org.uk/publication/${path}</loc><lastmod>${date}T10:27Z</lastmod></url>`;
    expect(parseNoticeSitemap(`<urlset>${url("final-notices/new-2026.pdf", "2026-12-22")}${url("final-notices/old-2019.pdf", "2019-01-02")}${url("decision-notices/d-2026.pdf", "2026-12-22")}</urlset>`, "2026-12-01"))
      .toEqual(["https://www.fca.org.uk/publication/final-notices/new-2026.pdf"]);
  });

  it("takes the name, date and action from the notice", () => {
    expect(parseFinalNoticeText(notice("ANGLY LIMITED Address: Unit 2 Commerce Way, Colchester", "Dated: 30 November 2026", "the Authority hereby cancels ANGLY LIMITED (“the Firm”)’s Part 4A permission to carry on regulated activities. 2. The Authority issued")))
      .toEqual({ name: "ANGLY LIMITED", dateIssued: "2026-11-30", action: "The Authority hereby cancels ANGLY LIMITED (“the Firm”)’s Part 4A permission to carry on regulated activities." });
  });

  it("drops trading names, so a stored person is matched and not duplicated", () => {
    expect(parseFinalNoticeText(notice("Paul Baker trading as pb prestige cars; and Bakers Cars and Vans", "Dated: 8 December 2026", ""))?.name).toBe("Paul Baker");
    expect(parseFinalNoticeText(notice("Simon Jeffrey Edmonds t/a Future Car Credit Address: The Old Forge", "Dated: 23 December 2026", ""))?.name).toBe("Simon Jeffrey Edmonds");
  });

  it("reads notices laid out in columns, with the labels first", () => {
    expect(parseFinalNoticeText("FINAL NOTICE ____ To: FRN: Dated: Paul Baker trading as pb prestige cars; and Bakers Cars and Vans 688209 8 December 2026 ACTION 1. For the reasons"))
      .toMatchObject({ name: "Paul Baker", dateIssued: "2026-12-08" });
  });

  it("updates the stored row when a notice names the same party differently", () => {
    const record = (firmIndividual: string, file = "john-burford-2026") => ({ regulator: "FCA", firmIndividual, noticeUrl: `https://www.fca.org.uk/publication/final-notices/${file}.pdf` }) as UKEnforcementSeedRecord;
    const row = (firmIndividual: string) => ({ firmIndividual, noticeUrl: record("").noticeUrl, sourceIdentityKey: `FCA::${firmIndividual.toLowerCase()}::${record("").noticeUrl}` });
    expect(adoptStoredIdentities([record("John Charles Burford")], [row("John Burford")])[0]).toMatchObject({ firmIndividual: "John Burford", identityFirm: "john burford" });
    // Two people in one document stay separate, and a new notice is left alone.
    expect(adoptStoredIdentities([record("A Person"), record("B Person")], [row("A Person")])[1].identityFirm).toBeUndefined();
    expect(adoptStoredIdentities([record("New Firm Ltd", "new-firm-2026")], [row("John Burford")])[0].identityFirm).toBeUndefined();
  });

  it("keeps the notice's own date when an old notice is uploaded again", () => {
    expect(parseFinalNoticeText("FINAL NOTICE To: George Leavey Date of Birth: October 1973 Date: 28 February 2013 1. ACTION")?.dateIssued).toBe("2013-02-28");
  });

  it("returns nothing when the name or date is unclear", () => {
    expect(parseFinalNoticeText("FINAL NOTICE Dated: 8 December 2026 ACTION")).toBeNull();
    expect(parseFinalNoticeText("FINAL NOTICE To: Example Ltd Address: 1 Road ACTION")).toBeNull();
    expect(parseFinalNoticeText("Guidance on something else")).toBeNull();
  });
});

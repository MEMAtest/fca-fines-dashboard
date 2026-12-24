import { describe, expect, it } from "vitest";
import type { UKEnforcementSeedRecord } from "../data/ukEnforcementSeed.js";
import { adoptStoredIdentities, sameFcaParty } from "../lib/fcaStoredIdentity.js";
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

  describe("a notice that is already stored", () => {
    const url = (file: string) => `https://www.fca.org.uk/publication/final-notices/${file}.pdf`;
    const press = "https://www.fca.org.uk/news/press-releases/x";
    const record = (firmIndividual: string, file: string, sourceUrl = url(file), amount: number | null = null) =>
      ({ regulator: "FCA", firmIndividual, noticeUrl: url(file), sourceUrl, amount }) as UKEnforcementSeedRecord;
    const row = (firmIndividual: string, file: string) =>
      ({ firmIndividual, noticeUrl: url(file), sourceIdentityKey: `FCA::${firmIndividual.toLowerCase()}::${url(file)}` });

    it("never replaces a stored fine once its press release has left the feed", () => {
      expect(adoptStoredIdentities([record("Example Bank Plc", "example")], [row("Example Bank Plc", "example")])).toEqual([]);
      expect(adoptStoredIdentities([record("John Charles Burford", "burford")], [row("John Burford", "burford")])).toEqual([]);
      expect(adoptStoredIdentities([record("Terence Peters", "peters")], [row("Terence Peters t/a Dymchurch Car Centre", "peters")])).toEqual([]);
    });

    it("lets a press release update the stored row in place", () => {
      expect(adoptStoredIdentities([record("John Charles Burford", "burford", press, 5000)], [row("John Burford", "burford")]))
        .toMatchObject([{ firmIndividual: "John Burford", identityFirm: "john burford", amount: 5000 }]);
    });

    it("keeps two people named in one notice apart", () => {
      const [kept] = adoptStoredIdentities([record("Esmeralda Toni", "shared")], [row("Paul Taylor", "shared")]);
      expect(kept).toMatchObject({ firmIndividual: "Esmeralda Toni" });
      expect(kept.identityFirm).toBeUndefined();
      expect(sameFcaParty("Mary Jones", "Peter Jones")).toBe(false);
      expect(sameFcaParty("First Loans Ltd", "Second Cars Ltd")).toBe(false);
    });

    it("stores a new notice", () => {
      expect(adoptStoredIdentities([record("New Firm Ltd", "new-firm")], [row("John Burford", "burford")])).toHaveLength(1);
    });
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

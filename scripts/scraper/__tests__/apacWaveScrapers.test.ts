import { describe, expect, it } from "vitest";
import { buildEuFineContentHash } from "../lib/euFineHelpers.js";
import {
  parseAustracAmount,
  parseAustracEnforcementHtml,
} from "../scrapeAustrac.js";
import {
  parseAsicAmount,
  parseAsicRegisterHtml,
} from "../scrapeAsic.js";
import {
  isFmanzChallengeHtml,
  isSameFmanzResponseUrl,
  enrichFmanzEntriesSequentially,
  loadFmanzEntries,
  parseFmanzAmount,
  parseFmanzDetailHtml,
  parseFmanzListingHtml,
} from "../scrapeFmanz.js";
import {
  HKMA_LIST_PAGE_SIZE,
  shouldFetchNextHkmaPage,
  extractHkmaActionFragments,
  isRetryableHkmaApiFailure,
  isHkmaEnforcementTitle,
  parseHkmaAmount,
  parseHkmaApiPayload,
  parseHkmaDetailHtml,
  parseHkmaEnforcementListingHtml,
  parseHkmaOfficialListingPayload,
  mergeHkmaOfficialListingEntries,
} from "../scrapeHkma.js";
import {
  isBanOnly,
  extractMasFirm,
  isMasEnforcementTitle,
  parseMasAmount,
  parseMasDetailPayload,
  parseMasListingPayload,
} from "../scrapeMas.js";
import {
  extractSescFirm,
  parseSescAmount,
  parseSescListPage,
  parseSescTopicsPage,
} from "../scrapeSesc.js";

// legacyAmountIdentity is hash plumbing, covered by the identity tests.
const withoutIdentity = (fragments: Array<Record<string, unknown>> | null) =>
  fragments?.map(({ legacyAmountIdentity: _identity, ...rest }) => rest) ?? null;

describe("apac wave scrapers", () => {
  it("detects FMA NZ Cloudflare challenge pages", () => {
    expect(
      isFmanzChallengeHtml(
        '<html><head><title>Just a moment...</title></head><body><div class="cf-chl-widget">Checking</div></body></html>',
      ),
    ).toBe(true);
    expect(
      isFmanzChallengeHtml(
        '<html><head><title>Enforcement Activity | Financial Markets Authority</title></head><body><li class="search-results-semantic__result-item"></li></body></html>',
      ),
    ).toBe(false);
  });

  it("validates FlareSolverr response identity against the exact official FMA case URL", () => {
    const requested = "https://www.fma.govt.nz/about-us/enforcement/cases/cbl/?a=1&b=2";
    expect(
      isSameFmanzResponseUrl(
        requested,
        "https://www.fma.govt.nz/about-us/enforcement/cases/cbl/?b=2&a=1",
      ),
    ).toBe(true);
    expect(
      isSameFmanzResponseUrl(
        requested,
        "https://www.fma.govt.nz/about-us/enforcement/cases/bnz/?a=1&b=2",
      ),
    ).toBe(false);
    expect(isSameFmanzResponseUrl(requested, "https://evil.example/cbl/?a=1&b=2")).toBe(false);
    expect(
      isSameFmanzResponseUrl("https://evil.example/cbl/", "https://evil.example/cbl/"),
    ).toBe(false);
    expect(
      isSameFmanzResponseUrl("http://www.fma.govt.nz/cbl/", "http://www.fma.govt.nz/cbl/"),
    ).toBe(false);
    expect(
      isSameFmanzResponseUrl(
        "https://www.fma.govt.nz:8443/cbl/",
        "https://www.fma.govt.nz:8443/cbl/",
      ),
    ).toBe(false);
    expect(
      isSameFmanzResponseUrl(
        "https://user:pass@www.fma.govt.nz/cbl/",
        "https://user:pass@www.fma.govt.nz/cbl/",
      ),
    ).toBe(false);
    expect(isSameFmanzResponseUrl(requested, "not a URL")).toBe(false);
  });

  it("parses AUSTRAC enforcement sections across court, undertakings, notices, and remedial directions", () => {
    const html = `
      <main>
        <h1>Enforcement actions taken</h1>
        <h2>Current Court Proceedings</h2>
        <h3>Mount Pritchard and District Community Club Ltd (Mounties)</h3>
        <p>On 30 July 2025, AUSTRAC applied for civil penalty orders against Mount Pritchard and District Community Club Ltd for alleged serious and systemic non-compliance with Australia’s AML/CTF laws.</p>
        <ul>
          <li><a href="/media-release/mounties">Media release</a></li>
        </ul>
        <h2>Concluded Court Proceedings</h2>
        <h3>SkyCity Adelaide Pty Ltd</h3>
        <p>On 7 December 2022, AUSTRAC applied for civil penalty orders against SkyCity Adelaide Pty Ltd.</p>
        <p>On 7 June 2024 the Federal Court of Australia ordered SkyCity to pay the $67 million penalty for its breaches of the Act.</p>
        <ul>
          <li><a href="https://example.com/skycity-judgment.pdf">Federal Court judgement</a></li>
        </ul>
        <h2>Ongoing enforceable undertakings</h2>
        <h2>2025</h2>
        <ul>
          <li><a href="/undertakings/cryptolink.pdf">Cryptolink Pty Ltd</a> (PDF, 136KB) Ongoing</li>
        </ul>
        <h2>Concluded enforceable undertakings</h2>
        <ul>
          <li><a href="/undertakings/gold.pdf">Gold Corporation</a> (PDF, 1.76MB) 2023</li>
        </ul>
        <h2>Infringement notices</h2>
        <h3>2025</h3>
        <ul>
          <li><a href="/notices/revolut.pdf">Infringement notice issued to Revolut Australia Pty Ltd</a> (PDF, 236KB)</li>
        </ul>
        <h2>Remedial directions</h2>
        <h3>2015</h3>
        <ul>
          <li><a href="/remedial/classicbet.docx">Remedial direction issued to ClassicBet Pty Ltd</a> (Word, 49KB)</li>
          <li><a href="/remedial/classicbet.pdf">Remedial direction issued to ClassicBet Pty Ltd</a> (PDF, 69KB)</li>
        </ul>
      </main>
    `;

    const entries = parseAustracEnforcementHtml(
      html,
      "https://www.austrac.gov.au/about-us/record-our-actions/enforcement-actions-taken",
    );

    expect(entries).toHaveLength(6);
    expect(entries[0]).toMatchObject({
      firmIndividual: "Mount Pritchard and District Community Club Ltd",
      actionType: "Current court proceeding",
      dateIssued: "2025-07-30",
      amount: null,
      finalNoticeUrl: "https://www.austrac.gov.au/media-release/mounties",
    });
    expect(entries[1]).toMatchObject({
      firmIndividual: "SkyCity Adelaide Pty Ltd",
      actionType: "Concluded court proceeding",
      dateIssued: "2022-12-07",
      amount: 67_000_000,
      finalNoticeUrl: "https://example.com/skycity-judgment.pdf",
    });
    expect(entries[2]).toMatchObject({
      firmIndividual: "Cryptolink Pty Ltd",
      actionType: "Ongoing enforceable undertaking",
      dateIssued: "2025-01-01",
    });
    expect(entries[3]).toMatchObject({
      firmIndividual: "Gold Corporation",
      actionType: "Concluded enforceable undertaking",
      dateIssued: "2023-01-01",
    });
    expect(entries[4]).toMatchObject({
      firmIndividual: "Revolut Australia Pty Ltd",
      actionType: "Infringement notice",
      dateIssued: "2025-01-01",
    });
    expect(entries[5]).toMatchObject({
      firmIndividual: "ClassicBet Pty Ltd",
      actionType: "Remedial direction",
      dateIssued: "2015-01-01",
    });
    expect(parseAustracAmount("Federal Court ordered a $1.3 billion penalty")).toBe(
      1_300_000_000,
    );
  });

  it("splits AUSTRAC combined court headings when the official text says proceedings are separate", () => {
    const html = `
      <main>
        <h2>Current Court Proceedings</h2>
        <h3>Castra and Princeton</h3>
        <p>On 15 November 2024, AUSTRAC commenced separate proceedings against Castra and Princeton for alleged AML/CTF compliance failures.</p>
        <ul>
          <li><a href="/media-release/castra-princeton">Media release</a></li>
        </ul>
      </main>
    `;

    const entries = parseAustracEnforcementHtml(
      html,
      "https://www.austrac.gov.au/about-us/record-our-actions/enforcement-actions-taken",
    );

    expect(entries).toHaveLength(2);
    expect(entries.map((entry) => entry.firmIndividual)).toEqual([
      "Castra",
      "Princeton",
    ]);
    expect(entries[0]?.dateIssued).toBe("2024-11-15");
    expect(entries[1]?.finalNoticeUrl).toBe(
      "https://www.austrac.gov.au/media-release/castra-princeton",
    );
  });

  it("parses AUSTRAC accordion buttons and table-based undertaking rows", () => {
    const html = `
      <main>
        <h2>Ongoing enforceable undertakings</h2>
        <h2>2025</h2>
        <table>
          <tbody>
            <tr>
              <td><a href="/undertakings/cryptolink.pdf">Cryptolink Pty Ltd</a></td>
              <td>Ongoing</td>
            </tr>
          </tbody>
        </table>
        <h2>Concluded enforceable undertakings</h2>
        <table>
          <tbody>
            <tr>
              <td><a href="/undertakings/gold.pdf">Gold Corporation</a></td>
              <td>2023</td>
            </tr>
          </tbody>
        </table>
        <button class="accordion-term clearfix" type="button">Infringement notices</button>
        <h3>2024</h3>
        <ul>
          <li><a href="/notices/katoomba.pdf">Infringement notice issued to Katoomba RSL</a></li>
        </ul>
        <button class="accordion-term clearfix" type="button">Remedial directions</button>
        <h3>2021</h3>
        <ul>
          <li><a href="/remedial/amb.pdf">Remedial direction issued to Australian Military Bank Ltd</a></li>
        </ul>
      </main>
    `;

    const entries = parseAustracEnforcementHtml(
      html,
      "https://www.austrac.gov.au/about-us/record-our-actions/enforcement-actions-taken",
    );

    expect(entries).toHaveLength(4);
    expect(entries.map((entry) => entry.firmIndividual)).toEqual([
      "Cryptolink Pty Ltd",
      "Gold Corporation",
      "Katoomba RSL",
      "Australian Military Bank Ltd",
    ]);
    expect(entries[0]?.dateIssued).toBe("2025-01-01");
    expect(entries[1]?.dateIssued).toBe("2023-01-01");
    expect(entries[2]?.actionType).toBe("Infringement notice");
    expect(entries[3]?.actionType).toBe("Remedial direction");
  });

  it("parses ASIC infringement-register rows and linked media releases", () => {
    const html = `
      <table class="asic-table">
        <tr>
          <th>Name of person / entity</th>
          <th>Licence / credit</th>
          <th>Date</th>
          <th>Notice</th>
          <th>Media release</th>
          <th>Legislation</th>
        </tr>
        <tr valign="top">
          <td>National Australia Bank Limited</td>
          <td>n/a</td>
          <td>22 August 2014</td>
          <td>
            <a href="https://download.asic.gov.au/media/1901915/b806468.pdf">B806468</a>
            <a href="https://download.asic.gov.au/media/1901921/b806469.pdf">B806469</a>
          </td>
          <td>
            <a href="/about-asic/news-centre/find-a-media-release/2014-releases/14-235mr-nab-pays-40-800-penalty-for-misleading-ubank-advertisements/" title="14-235MR NAB pays $40,800 penalty for misleading UBank advertisements">14-235MR</a>
          </td>
          <td>Section 12GXA of the ASIC Act</td>
        </tr>
        <tr valign="top">
          <td>Westpac Banking Corporation</td>
          <td>n/a</td>
          <td><p>19 August 2014</p></td>
          <td><a href="https://download.asic.gov.au/media/1901872/a4229596.pdf">A4229596</a></td>
          <td>14-236MR</td>
          <td>Section 12GXA of the ASIC Act</td>
        </tr>
      </table>
    `;

    const rows = parseAsicRegisterHtml(
      html,
      "https://www.asic.gov.au/online-services/search-asic-registers/infringement-notices-register/",
    );

    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      firmIndividual: "National Australia Bank Limited",
      dateIssued: "2014-08-22",
      mediaReleaseCode: "14-235MR",
      mediaReleaseUrl:
        "https://www.asic.gov.au/about-asic/news-centre/find-a-media-release/2014-releases/14-235mr-nab-pays-40-800-penalty-for-misleading-ubank-advertisements/",
      legislation: "Section 12GXA of the ASIC Act",
    });
    expect(rows[0]?.noticeUrls).toEqual([
      "https://download.asic.gov.au/media/1901915/b806468.pdf",
      "https://download.asic.gov.au/media/1901921/b806469.pdf",
    ]);
    expect(rows[1]?.dateIssued).toBe("2014-08-19");
    expect(rows[1]?.mediaReleaseCode).toBe("14-236MR");
    expect(parseAsicAmount(rows[0]?.mediaReleaseTitle || "")).toBe(40_800);
  });

  it("parses FMA NZ enforcement listings, detail pages, and amount extraction", () => {
    const listHtml = `
      <li class="search-results-semantic__result-item">
        <article class="search-results-semantic__result-item-content">
          <header>
            <h3><a href="/about-us/enforcement/cases/anz/" target="_blank">ANZ Bank New Zealand Limited</a></h3>
          </header>
          <section>
            <p>FMA filed proceedings against ANZ for false and misleading representations over credit card insurance charges.</p>
          </section>
          <footer>
            <span class="search-results-semantic__date">8 September 2025</span>
          </footer>
        </article>
      </li>
      <div class="pagination-container">
        <a class="next page-link" aria-label="Next" href="/about-us/enforcement/cases/0/?start=15">Next</a>
      </div>
    `;
    const detailHtml = `
      <div class="registry-item-page__heading-wrap--date-published">Published 8 September 2025</div>
      <h1 class="registry-item-page__heading-wrap--title-item">ANZ Bank New Zealand Limited</h1>
      <div class="registry-item-page__body-wrap-main--elemental">
        <div>ANZ Bank New Zealand Limited has been subject to a series of enforcement actions relating to misleading conduct, fair dealing breaches and disclosure issues.</div>
        <p>September 2025: ANZ admitted breaching fair dealing laws and agreed to pay a total of $3.25 million to the Crown in lieu of a pecuniary penalty.</p>
        <p>March 2021: The Auckland High Court ordered ANZ to pay a $280,000 civil penalty.</p>
        <p>The Commerce Commission reached a $19 million settlement with ANZ in relation to the marketing and sale of interest rate swaps.</p>
        <li><a href="/assets/Enforcement/Judgements/Financial-Markets-Authority-v-ANZ-Bank-NZ-Limited.pdf">Download High Court judgment ANZ bank PDF</a></li>
      </div>
    `;

    const page = parseFmanzListingHtml(
      listHtml,
      "https://www.fma.govt.nz/about-us/enforcement/cases/0/",
    );
    expect(page.entries).toHaveLength(1);
    expect(page.entries[0]).toMatchObject({
      title: "ANZ Bank New Zealand Limited",
      detailUrl: "https://www.fma.govt.nz/about-us/enforcement/cases/anz/",
      dateIssued: "2025-09-08",
    });
    expect(page.nextPageUrl).toBe(
      "https://www.fma.govt.nz/about-us/enforcement/cases/0/?start=15",
    );

    const detail = parseFmanzDetailHtml(
      detailHtml,
      "https://www.fma.govt.nz/about-us/enforcement/cases/anz/",
    );
    expect(detail).toMatchObject({
      title: "ANZ Bank New Zealand Limited",
      dateIssued: "2025-09-08",
      pdfUrl:
        "https://www.fma.govt.nz/assets/Enforcement/Judgements/Financial-Markets-Authority-v-ANZ-Bank-NZ-Limited.pdf",
    });
    expect(detail.summary).toContain("series of enforcement actions");
    expect(parseFmanzAmount(detail.body)).toBe(3_250_000);
  });

  it("fails closed when the official FMA archive returns a challenge or an unparseable page", async () => {
    await expect(
      loadFmanzEntries(null, async () => "<title>Just a moment...</title><div>challenge-platform</div>"),
    ).rejects.toThrow(/Cloudflare challenge/);
    await expect(
      loadFmanzEntries(null, async () => "<html><body><main>Archive changed</main></body></html>"),
    ).rejects.toThrow(/no parseable dated cases/);
  });

  it("does not accept a later empty page as a successful partial FMA archive", async () => {
    const firstPage = `
      <li class="search-results-semantic__result-item">
        <h3><a href="/about-us/enforcement/cases/example/">Example case</a></h3>
        <section><p>Official case summary.</p></section>
        <span class="search-results-semantic__date">22 June 2026</span>
      </li>
      <a class="next page-link" href="/about-us/enforcement/cases/0/?start=15">Next</a>`;
    const urls: string[] = [];

    await expect(
      loadFmanzEntries(null, async (url) => {
        urls.push(url);
        return urls.length === 1 ? firstPage : "<html><body>Unexpected empty archive page</body></html>";
      }),
    ).rejects.toThrow(/no parseable dated cases/);
    expect(urls).toHaveLength(2);
  });

  it("fails instead of silently truncating when FMA pagination cycles", async () => {
    const page = `
      <li class="search-results-semantic__result-item">
        <h3><a href="/about-us/enforcement/cases/example/">Example case</a></h3>
        <section><p>Official case summary.</p></section>
        <span class="search-results-semantic__date">22 June 2026</span>
      </li>
      <a class="next page-link" href="/about-us/enforcement/cases/0/299/">Next</a>`;

    await expect(loadFmanzEntries(null, async () => page)).rejects.toThrow(
      /pagination repeated a page URL/,
    );
  });

  it("keeps the FMA case publication date separate from its later last-updated date", () => {
    const detail = parseFmanzDetailHtml(
      `<div class="registry-item-page__heading-wrap--date-published">06 July 2026</div>
       <h1 class="registry-item-page__heading-wrap--title-item">Chance Voight</h1>
       <div class="registry-item-page__body-wrap-main--elemental">
         <p>Last updated: 7 July 2026</p>
         <p>On 2 July 2026, the High Court made orders.</p>
       </div>`,
      "https://www.fma.govt.nz/about-us/enforcement/cases/chance-voight/",
    );

    expect(detail.dateIssued).toBe("2026-07-06");
  });

  it("serializes FMANZ detail requests that share a browser-backed loader", async () => {
    const entries = [
      {
        title: "BNZ",
        detailUrl: "https://www.fma.govt.nz/about-us/enforcement/cases/bnz/",
        dateIssued: "2026-06-22",
        intro: "BNZ enforcement case.",
      },
      {
        title: "CBL",
        detailUrl: "https://www.fma.govt.nz/about-us/enforcement/cases/cbl/",
        dateIssued: "2026-04-16",
        intro: "CBL enforcement case.",
      },
    ];
    let activeRequests = 0;
    let maxActiveRequests = 0;

    const records = await enrichFmanzEntriesSequentially(entries, async (url) => {
      activeRequests += 1;
      maxActiveRequests = Math.max(maxActiveRequests, activeRequests);
      await new Promise((resolve) => setTimeout(resolve, 0));
      activeRequests -= 1;
      const title = url.endsWith("/bnz/") ? "BNZ" : "CBL";
      const date = title === "BNZ" ? "22 June 2026" : "16 April 2026";
      return `<div class="registry-item-page__heading-wrap--date-published">${date}</div>
        <h1 class="registry-item-page__heading-wrap--title-item">${title}</h1>
        <div class="registry-item-page__body-wrap-main--elemental"><p>${title} official summary.</p></div>`;
    });

    expect(maxActiveRequests).toBe(1);
    expect(records.map((record) => record?.firmIndividual)).toEqual(["BNZ", "CBL"]);
  });

  it("rejects FMANZ detail responses with no case content or a different canonical case URL", async () => {
    const entry = {
      title: "CBL",
      detailUrl: "https://www.fma.govt.nz/about-us/enforcement/cases/cbl/",
      dateIssued: "2026-04-16",
      intro: "CBL enforcement case.",
    };
    const validBody = `<div class="registry-item-page__heading-wrap--date-published">16 April 2026</div>
      <h1 class="registry-item-page__heading-wrap--title-item">CBL</h1>
      <div class="registry-item-page__body-wrap-main--elemental"><p>Official CBL case summary.</p></div>`;

    await expect(
      enrichFmanzEntriesSequentially([entry], async () => "<title>Just a moment...</title>"),
    ).rejects.toThrow(/Cloudflare challenge/);
    await expect(
      enrichFmanzEntriesSequentially([entry], async () => "<h1>Unavailable</h1>"),
    ).rejects.toThrow(/no usable title or body/);
    await expect(
      enrichFmanzEntriesSequentially(
        [entry],
        async () => `<h1 class="registry-item-page__heading-wrap--title-item">CBL</h1>
          <div class="registry-item-page__body-wrap-main--elemental"><p>Official CBL case summary.</p></div>`,
      ),
    ).rejects.toThrow(/no parseable publication date/);
    await expect(
      enrichFmanzEntriesSequentially(
        [entry],
        async () => `<div class="registry-item-page__heading-wrap--date-published">Publication date unavailable</div>
          <h1 class="registry-item-page__heading-wrap--title-item">CBL</h1>
          <div class="registry-item-page__body-wrap-main--elemental"><p>Official CBL case summary.</p></div>`,
      ),
    ).rejects.toThrow(/no parseable publication date/);
    await expect(
      enrichFmanzEntriesSequentially(
        [entry],
        async () => `<link rel="canonical" href="https://www.fma.govt.nz/about-us/enforcement/cases/bnz/">${validBody}`,
      ),
    ).rejects.toThrow(/canonical URL does not match requested case/);
    await expect(
      enrichFmanzEntriesSequentially(
        [entry],
        async () => `<link rel="canonical" href="https://www.fma.govt.nz:8443/about-us/enforcement/cases/cbl/">${validBody}`,
      ),
    ).rejects.toThrow(/official FMA origin/);
    await expect(
      enrichFmanzEntriesSequentially(
        [entry],
        async () => `<link rel="canonical" href="https://user:pass@www.fma.govt.nz/about-us/enforcement/cases/cbl/">${validBody}`,
      ),
    ).rejects.toThrow(/official FMA origin/);
    await expect(
      enrichFmanzEntriesSequentially(
        [entry],
        async () => `<link rel="canonical" href="https://www.fma.govt.nz/about-us/enforcement/cases/cbl">${validBody}`,
      ),
    ).resolves.toHaveLength(1);
  });

  it("preserves an unreviewed native amount and stable content identity while flagging it for review", async () => {
    const entry = {
      title: "CBL",
      detailUrl: "https://www.fma.govt.nz/about-us/enforcement/cases/cbl/",
      dateIssued: "2025-06-27",
      intro: "The court ordered CBL to pay a penalty of $1.4 million.",
    };
    const detail = `<div class="registry-item-page__heading-wrap--date-published">27 June 2025</div>
      <h1 class="registry-item-page__heading-wrap--title-item">CBL</h1>
      <div class="registry-item-page__body-wrap-main--elemental">
        <p>The court ordered CBL to pay a penalty of $1.4 million.</p>
        <a href="https://www.courtsofnz.govt.nz/assets/cases/2025/2025-NZHC-295.pdf">Judgment</a>
      </div>`;

    const [record] = await enrichFmanzEntriesSequentially([entry], async () => detail);
    expect(record).toBeDefined();
    expect(record?.amount).toBe(1_400_000);
    expect(record?.amountReviewReason).toMatch(/^Source-event review required: .*former CFO Carden Mulholland/);
    expect(record?.amountReviewEvidenceUrl).toBe("https://www.fma.govt.nz/about-us/enforcement/cases/cbl/");
    expect(record?.amountGbp).not.toBeNull();
    expect(record?.contentHash).toBe(buildEuFineContentHash({ ...record!, amountReviewReason: null }));
  });

  it("rejects a valid-looking detail page for a different case even without a canonical link", async () => {
    const entry = {
      title: "CBL",
      detailUrl: "https://www.fma.govt.nz/about-us/enforcement/cases/cbl/",
      dateIssued: "2026-04-16",
      intro: "CBL enforcement case.",
    };
    const wrongCaseHtml = `<h1 class="registry-item-page__heading-wrap--title-item">BNZ</h1>
      <div class="registry-item-page__body-wrap-main--elemental"><p>Official BNZ case summary.</p></div>`;

    await expect(
      enrichFmanzEntriesSequentially([entry], async () => wrongCaseHtml),
    ).rejects.toThrow(/detail title does not match requested archive case/);
  });

  it("rejects same-title detail pages whose publication date conflicts with the archive", async () => {
    const entry = {
      title: "CBL",
      detailUrl: "https://www.fma.govt.nz/about-us/enforcement/cases/cbl/",
      dateIssued: "2026-04-16",
      intro: "CBL enforcement case.",
    };
    const conflictingDateHtml = `<div class="registry-item-page__heading-wrap--date-published">22 June 2026</div>
      <h1 class="registry-item-page__heading-wrap--title-item">CBL</h1>
      <div class="registry-item-page__body-wrap-main--elemental"><p>Official CBL case summary.</p></div>`;

    await expect(
      enrichFmanzEntriesSequentially([entry], async () => conflictingDateHtml),
    ).rejects.toThrow(/archive and detail publication dates disagree/);
  });

  it("keeps decimal millions and selects the FMA penalty rather than overcharges", () => {
    expect(
      parseFmanzAmount(
        "The High Court ordered AAI to pay a $6.175 million penalty. Customers were overcharged $11.12 million in total.",
      ),
    ).toBe(6_175_000);
  });

  it("does not treat remediation totals as an FMA penalty", () => {
    expect(
      parseFmanzAmount(
        "The insurer remediated $12 million to customers and entered an enforceable undertaking with no pecuniary penalty.",
      ),
    ).toBeNull();
  });

  it("parses HKMA enforcement candidates and detail pages", () => {
    const payload = {
      result: {
        records: [
          {
            title:
              "Monetary Authority takes disciplinary action against China CITIC Bank International Limited for contraventions of Anti-Money Laundering and Counter-Terrorist Financing Ordinance",
            link: "https://www.hkma.gov.hk/eng/news-and-media/press-releases/2024/12/20241206-6/",
            date: "2024-12-06",
          },
          {
            title:
              "Enforcement collaboration between HKMA and SFC - SFC reprimands and fines HSBC HK$4.2 million for disclosure failures in research reports",
            link: "https://www.hkma.gov.hk/eng/news-and-media/press-releases/2025/08/20250826-4/",
            date: "2025-08-26",
          },
          {
            title: "HKMA Launches Inaugural FiNETech to Promote Fintech Adoption",
            link: "https://www.hkma.gov.hk/eng/news-and-media/press-releases/2024/04/20240426-4/",
            date: "2024-04-26",
          },
        ],
      },
    };
    const html = `
      <div class="content-area">
        <h1>Monetary Authority takes disciplinary action against China CITIC Bank International Limited for contraventions of Anti-Money Laundering and Counter-Terrorist Financing Ordinance</h1>
        <p>The Monetary Authority has taken disciplinary action against China CITIC Bank International Limited and imposed a pecuniary penalty of HK$7.5 million.</p>
        <p>The disciplinary action follows contraventions of the Anti-Money Laundering and Counter-Terrorist Financing Ordinance and weaknesses in internal controls.</p>
      </div>
    `;

    const entries = parseHkmaApiPayload(payload);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      title:
        "Monetary Authority takes disciplinary action against China CITIC Bank International Limited for contraventions of Anti-Money Laundering and Counter-Terrorist Financing Ordinance",
      detailUrl:
        "https://www.hkma.gov.hk/eng/news-and-media/press-releases/2024/12/20241206-6/",
      dateIssued: "2024-12-06",
    });
    expect(isHkmaEnforcementTitle(payload.result.records[0].title)).toBe(true);
    expect(isHkmaEnforcementTitle(payload.result.records[1].title)).toBe(false);
    expect(isHkmaEnforcementTitle(payload.result.records[2].title)).toBe(false);

    const detail = parseHkmaDetailHtml(html);
    expect(detail.summary).toContain("China CITIC Bank International Limited");
    expect(parseHkmaAmount(detail.body)).toBe(7_500_000);
  });

  it("continues after HKMA-capped pages and guards repeated pages", () => {
    expect(HKMA_LIST_PAGE_SIZE).toBe(100);
    const cappedPage = {
      datasize: 250,
      records: Array.from({ length: HKMA_LIST_PAGE_SIZE }, (_, index) => ({
        date: String(index),
        link: "https://www.hkma.gov.hk/press-releases/" + index,
      })),
    };
    const seenPages = new Set<string>();

    expect(cappedPage.records.length).toBeLessThan(cappedPage.datasize);
    expect(shouldFetchNextHkmaPage(cappedPage.records, HKMA_LIST_PAGE_SIZE, seenPages)).toBe(true);
    expect(shouldFetchNextHkmaPage(cappedPage.records, HKMA_LIST_PAGE_SIZE, seenPages)).toBe(false);
    expect(
      shouldFetchNextHkmaPage(cappedPage.records.slice(0, 9), HKMA_LIST_PAGE_SIZE, seenPages),
    ).toBe(false);
    expect(isRetryableHkmaApiFailure(undefined, "ECONNABORTED")).toBe(true);
    expect(isRetryableHkmaApiFailure(429, undefined)).toBe(true);
    expect(isRetryableHkmaApiFailure(503, undefined)).toBe(true);
    expect(isRetryableHkmaApiFailure(404, undefined)).toBe(false);
  });

  it("parses the official HKMA enforcement listing used for API availability fallback", () => {
    const entries = parseHkmaEnforcementListingHtml(`
      <div id="press-release-result">
        <ul><li>11 Dec 2025</li><li><a href="/eng/news-and-media/press-releases/2025/12/20251211-4/" title="Monetary Authority takes disciplinary action against EFG Bank AG for regulatory breaches and internal control failures">EFG Bank AG enforcement</a></li></ul>
        <ul><li>06 Dec 2024</li><li><a href="/eng/news-and-media/press-releases/2024/12/20241206-6/">Monetary Authority takes disciplinary action against China CITIC Bank International Limited for contraventions of Anti-Money Laundering and Counter-Terrorist Financing Ordinance</a></li></ul>
        <ul><li>05 Aug 2026</li><li><a href="/eng/news-and-media/press-releases/2026/08/20260805-3/">Result of the tenders of RMB Sovereign Bonds held on 05 August 2026</a></li></ul>
      </div>
    `);

    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatchObject({
      dateIssued: "2025-12-11",
      detailUrl:
        "https://www.hkma.gov.hk/eng/news-and-media/press-releases/2025/12/20251211-4/",
    });
    expect(entries[1].dateIssued).toBe("2024-12-06");
  });

  it("maps HKMA's official listing API records to canonical entries", () => {
    expect(
      parseHkmaOfficialListingPayload({
        datasize: 1,
        data: [
          {
            publish_date: "2024-04-19",
            title: "Monetary Authority takes disciplinary action against Example Bank",
            url: "/eng/news-and-media/press-releases/2024/04/20240419-1/",
          },
        ],
      }),
    ).toEqual([
      {
        dateIssued: "2024-04-19",
        title: "Monetary Authority takes disciplinary action against Example Bank",
        detailUrl:
          "https://www.hkma.gov.hk/eng/news-and-media/press-releases/2024/04/20240419-1/",
      },
    ]);
  });

  it("merges the complete initial and archive listings and filters non-enforcement items", () => {
    const initial = [
      {
        title: "Monetary Authority takes disciplinary action against Initial Bank",
        detailUrl: "https://www.hkma.gov.hk/initial/",
        dateIssued: "2024-04-20",
      },
      {
        title: "HKMA launches a banking seminar",
        detailUrl: "https://www.hkma.gov.hk/seminar/",
        dateIssued: "2024-04-19",
      },
    ];
    const archive = [
      {
        ...initial[0],
        title: "Monetary Authority takes disciplinary action against Initial Bank (archive copy)",
      },
      {
        title: "Monetary Authority takes disciplinary action against Archive Bank",
        detailUrl: "https://www.hkma.gov.hk/archive/",
        dateIssued: "2024-04-18",
      },
    ];

    // A repeated boundary row cannot make the stated archive count complete.
    expect(() => mergeHkmaOfficialListingEntries(initial, archive, 3, 2)).toThrow(
      /inconsistent or truncated archive/,
    );
    expect(
      mergeHkmaOfficialListingEntries(initial, archive.slice(1), 3, 2),
    ).toEqual([initial[0], archive[1]]);

    expect(
      parseHkmaApiPayload({
        result: {
          records: [
            { title: initial[0].title, link: initial[0].detailUrl, date: initial[0].dateIssued },
            { title: initial[0].title, link: initial[0].detailUrl, date: initial[0].dateIssued },
          ],
        },
      }),
    ).toHaveLength(1);
  });

  it("fails closed for malformed, repeated, or short HKMA archive responses", () => {
    expect(() =>
      parseHkmaOfficialListingPayload({ datasize: 1, data: [{ title: "missing fields" }] }),
    ).toThrow(/malformed archive record/);
    expect(() =>
      parseHkmaOfficialListingPayload({
        datasize: 2,
        data: [
          {
            publish_date: "2024-04-19",
            title: "One",
            url: "/eng/news-and-media/press-releases/2024/04/one/",
          },
          {
            publish_date: "2024-04-19",
            title: "Repeated",
            url: "/eng/news-and-media/press-releases/2024/04/one/",
          },
        ],
      }),
    ).toThrow(/repeated an archive record/);
    expect(() => mergeHkmaOfficialListingEntries([], [], 47, 10)).toThrow(
      /inconsistent or truncated archive/,
    );
  });

  it("accepts relative official press-release URLs and rejects URLs outside HKMA's boundary", () => {
    const invalidUrls = [
      "https://example.com/eng/news-and-media/press-releases/2024/04/example/",
      "http://www.hkma.gov.hk/eng/news-and-media/press-releases/2024/04/example/",
      "/eng/news-and-media/not-press-releases/example/",
    ];

    for (const url of invalidUrls) {
      expect(() =>
        parseHkmaOfficialListingPayload({
          datasize: 1,
          data: [
            {
              publish_date: "2024-04-19",
              title: "Monetary Authority takes disciplinary action against Example Bank",
              url,
            },
          ],
        }),
      ).toThrow(/non-official press release URL/);

      expect(() =>
        parseHkmaEnforcementListingHtml(`
          <div id="press-release-result"><ul>
            <li>19 Apr 2024</li>
            <li><a href="${url}">Monetary Authority takes disciplinary action against Example Bank</a></li>
          </ul></div>
        `),
      ).toThrow(/non-official press release URL/);
    }

    expect(
      parseHkmaEnforcementListingHtml(`
        <div id="press-release-result"><ul>
          <li>19 Apr 2024</li>
          <li><a href="/eng/news-and-media/press-releases/2024/04/example/">Monetary Authority takes disciplinary action against Example Bank</a></li>
        </ul></div>
      `)[0].detailUrl,
    ).toBe("https://www.hkma.gov.hk/eng/news-and-media/press-releases/2024/04/example/");
  });

  it("splits HKMA multi-bank disciplinary notices into firm-level action fragments", () => {
    const threeBankBody = `
      Monetary Authority takes disciplinary actions against three banks for contraventions of Anti-Money Laundering and Counter-Terrorist Financing Ordinance
      The Hong Kong Monetary Authority (HKMA) announced today (22 July) that it had completed investigations and disciplinary proceedings under the Anti-Money Laundering and Counter-Terrorist Financing Ordinance in relation to three banks: Indian Overseas Bank, Hong Kong Branch (IOBHK), Bank of Communications (Hong Kong) Limited (BCOM(HK)) and Bank of Communications Co., Ltd., Hong Kong Branch (BCOM Hong Kong Branch).
      The Monetary Authority (MA) has: (i) reprimanded IOBHK; (ii) ordered IOBHK to conduct a look-back review; and (iii) imposed a pecuniary penalty of HK$8,500,000 on IOBHK.
      Separately, the MA has imposed pecuniary penalties of HK$4,000,000 on BCOM(HK) and HK$3,700,000 on BCOM Hong Kong Branch.
    `;
    const fourBankBody = `
      The Monetary Authority takes disciplinary actions against four banks for contraventions of the Anti-Money Laundering and Counter-Terrorist Financing Ordinance.
      The Monetary Authority (MA) has imposed pecuniary penalties of a total of HK$44,200,000 against China Construction Bank (Asia) Corporation Limited (CCBA), CTBC Bank Co., Ltd., Hong Kong Branch (CTBCHK), Industrial and Commercial Bank of China (Asia) Limited (ICBCA) and UBS AG, Hong Kong Branch (UBSHK), as well as issued orders for remedying the contraventions where warranted.
    `;

    expect(withoutIdentity(extractHkmaActionFragments(threeBankBody))).toEqual([
      {
        firmIndividual: "Indian Overseas Bank, Hong Kong Branch",
        amount: 8_500_000,
        summary:
          "The Monetary Authority (MA) has: (i) reprimanded IOBHK; (ii) ordered IOBHK to conduct a look-back review; and (iii) imposed a pecuniary penalty of HK$8,500,000 on IOBHK.",
      },
      {
        firmIndividual: "Bank of Communications (Hong Kong) Limited",
        amount: 4_000_000,
        summary:
          "Separately, the MA has imposed pecuniary penalties of HK$4,000,000 on BCOM(HK) and HK$3,700,000 on BCOM Hong Kong Branch.",
      },
      {
        firmIndividual: "Bank of Communications Co., Ltd., Hong Kong Branch",
        amount: 3_700_000,
        summary:
          "Separately, the MA has imposed pecuniary penalties of HK$4,000,000 on BCOM(HK) and HK$3,700,000 on BCOM Hong Kong Branch.",
      },
    ]);
    expect(withoutIdentity(extractHkmaActionFragments(fourBankBody))).toEqual([
      {
        firmIndividual: "China Construction Bank (Asia) Corporation Limited",
        amount: null,
        summary:
          "The Monetary Authority (MA) has imposed pecuniary penalties of a total of HK$44,200,000 against China Construction Bank (Asia) Corporation Limited (CCBA), CTBC Bank Co., Ltd., Hong Kong Branch (CTBCHK), Industrial and Commercial Bank of China (Asia) Limited (ICBCA) and UBS AG, Hong Kong Branch (UBSHK), as well as issued orders for remedying the contraventions where warranted.",
      },
      {
        firmIndividual: "CTBC Bank Co., Ltd., Hong Kong Branch",
        amount: null,
        summary:
          "The Monetary Authority (MA) has imposed pecuniary penalties of a total of HK$44,200,000 against China Construction Bank (Asia) Corporation Limited (CCBA), CTBC Bank Co., Ltd., Hong Kong Branch (CTBCHK), Industrial and Commercial Bank of China (Asia) Limited (ICBCA) and UBS AG, Hong Kong Branch (UBSHK), as well as issued orders for remedying the contraventions where warranted.",
      },
      {
        firmIndividual: "Industrial and Commercial Bank of China (Asia) Limited",
        amount: null,
        summary:
          "The Monetary Authority (MA) has imposed pecuniary penalties of a total of HK$44,200,000 against China Construction Bank (Asia) Corporation Limited (CCBA), CTBC Bank Co., Ltd., Hong Kong Branch (CTBCHK), Industrial and Commercial Bank of China (Asia) Limited (ICBCA) and UBS AG, Hong Kong Branch (UBSHK), as well as issued orders for remedying the contraventions where warranted.",
      },
      {
        firmIndividual: "UBS AG, Hong Kong Branch",
        amount: null,
        summary:
          "The Monetary Authority (MA) has imposed pecuniary penalties of a total of HK$44,200,000 against China Construction Bank (Asia) Corporation Limited (CCBA), CTBC Bank Co., Ltd., Hong Kong Branch (CTBCHK), Industrial and Commercial Bank of China (Asia) Limited (ICBCA) and UBS AG, Hong Kong Branch (UBSHK), as well as issued orders for remedying the contraventions where warranted.",
      },
    ]);
  });

  it("parses MAS SGPC listings, detail payloads, and amount extraction", () => {
    const listPayload = {
      result: {
        totalPagesCount: 4,
        items: [
          {
            DateTime: "2026-03-17T17:01:28.28",
            Title:
              "MAS Issues Prohibition Orders against former Relationship Managers, Mr Wang Qiming and Mr Liu Kai",
            Url: "/media_releases/mas/press_release/P-20260317-1",
          },
          {
            DateTime: "2026-04-01T12:00:00",
            Title: "Key Enforcement Actions Taken by MAS in Q1 2026",
            Url: "/media_releases/mas/press_release/P-20260401-1",
          },
        ],
      },
    };
    const detailPayload = {
      result: {
        Title:
          "MAS Issues Prohibition Orders against former Relationship Managers, Mr Wang Qiming and Mr Liu Kai",
        DateTime: "17 Mar 2026",
        DocumentContent:
          "<p>MAS has issued prohibition orders against Mr Wang Qiming and Mr Liu Kai.</p><p>The former relationship managers were involved in misconduct and must pay S$250,000 in penalties.</p>",
        RelatedDocuments: [
          {
            FileName:
              "MAS Issues Prohibition Orders against former Relationship Managers Mr Wang Qiming and Mr Liu Kai - For media.pdf",
            Path:
              "/sgpcmedia/media_releases/mas/press_release/P-20260317-1/attachment/MAS Issues Prohibition Orders against former Relationship Managers Mr Wang Qiming and Mr Liu Kai - For media.pdf",
          },
        ],
      },
    };

    const parsedList = parseMasListingPayload(listPayload);
    expect(parsedList.totalPages).toBe(4);
    expect(parsedList.entries).toHaveLength(1);
    expect(parsedList.entries[0]).toMatchObject({
      title:
        "MAS Issues Prohibition Orders against former Relationship Managers, Mr Wang Qiming and Mr Liu Kai",
      detailPath: "/media_releases/mas/press_release/P-20260317-1",
      dateIssued: "2026-03-17",
    });
    expect(isMasEnforcementTitle(listPayload.result.items[0].Title)).toBe(true);
    expect(isMasEnforcementTitle(listPayload.result.items[1].Title)).toBe(false);

    const detail = parseMasDetailPayload(
      detailPayload,
      "/media_releases/mas/press_release/P-20260317-1",
    );
    expect(detail.summary).toContain("MAS has issued prohibition orders");
    expect(detail.pdfUrl).toContain("/api/file/getfile/");
    expect(parseMasAmount(`${detail.summary} ${detail.body}`)).toBe(250_000);
  });

  it("cleans MAS entity extraction and ignores bogus low-value amount artifacts", () => {
    expect(
      extractMasFirm(
        "MAS Reprimands Mr Tan Chuan Lam for Failing to Discharge his Duty and Function as Chief Executive Officer and Director",
      ),
    ).toBe("Mr Tan Chuan Lam");
    expect(
      extractMasFirm(
        "MAS Imposes Civil Penalty of $3.9 million on Credit Suisse AG for Misconduct by its Relationship Managers",
      ),
    ).toBe("Credit Suisse AG");
    expect(
      extractMasFirm(
        "MAS Bans Mr Ng Chong Hwa for Life",
      ),
    ).toBe("Mr Ng Chong Hwa");
    expect(
      parseMasAmount(
        "The Monetary Authority of Singapore has issued a lifetime prohibition order against Mr Ng Chong Hwa, a former Managing Director of Goldman Sachs (Singapore) Pte. Ltd.",
      ),
    ).toBeNull();
    expect(
      parseMasAmount(
        "MAS has imposed a civil penalty of S$70,000 on Mr Tay Joo Heng for insider trading in the shares of GS Holdings Limited.",
      ),
    ).toBe(70_000);
  });

  it("parses SESC year-grouped listing pages", () => {
    const html = `
      <div id="main">
        <h2>Press Releases of 2026</h2>
        <ul>
          <li>
            <a href="/sesc/english/news/reco/20260331-1.html">
              Recommendation for Administrative Monetary Penalty Payment Order for Market Manipulation in Shares of ANYCOLOR, Inc. and Four Other Securities by Sigmago Co., Ltd. (March 31, 2026)
            </a>
          </li>
        </ul>
        <h2>Press Releases of 2022</h2>
        <ul>
          <li>
            <a href="/sesc/english/news/reco/20220823-2.htm">
              Recommendation for Administrative Action Based on Findings of the Inspection of Japan Advisory LLC (June 29, 2012)
            </a>
          </li>
        </ul>
      </div>
    `;

    const entries = parseSescListPage(
      html,
      "MARKET_MISCONDUCT",
      "https://www.fsa.go.jp/sesc/english/news/market_misconduct.html",
    );

    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      title:
        "Recommendation for Administrative Monetary Penalty Payment Order for Market Manipulation in Shares of ANYCOLOR, Inc. and Four Other Securities by Sigmago Co., Ltd.",
      dateIssued: "2026-03-31",
      category: "MARKET_MISCONDUCT",
      detailUrl:
        "https://www.fsa.go.jp/sesc/english/news/reco/20260331-1.html",
    });
    expect(extractSescFirm(entries[0]?.title || "")).toBe("Sigmago Co., Ltd.");
  });

  it("parses SESC topics pages with multiple anchored recommendation blocks", () => {
    const html = `
      <div id="main">
        <table class="linenone3">
          <tr>
            <th>
              <a id="topics03"></a>December 5,<br />
              2025:<br /><br />
              <a id="topics04"></a>December 5,<br />
              2025:
            </th>
            <td class="no-border">
              <p>
                <a href="/sesc/news/c_2025/2025/20251205-1.html">
                  Recommendation for an administrative monetary penalty payment order against Kushim, Inc. for making false statements in its disclosure documents.
                </a>
              </p>
              <p>
                &lt;Summary&gt;<br />
                The SESC recommended an administrative monetary penalty payment order of 6,000,000 yen against Quantum Solutions CO., Ltd.
              </p>
              <p>
                <a href="/sesc/news/c_2025/2025/20251205-2.html">
                  Recommendation for an administrative monetary penalty payment order against FISCO Ltd. for making false statements in its disclosure documents.
                </a>
              </p>
              <p>
                &lt;Summary&gt;<br />
                The SESC recommended an administrative monetary penalty payment order of 15,000,000 yen against FISCO Ltd.
              </p>
            </td>
          </tr>
        </table>
      </div>
    `;

    const blocks = parseSescTopicsPage(
      html,
      "https://www.fsa.go.jp/sesc/english/topics/20260123.html",
    );

    expect(blocks.get("topics03")).toMatchObject({
      dateIssued: "2025-12-05",
      title:
        "Recommendation for an administrative monetary penalty payment order against Kushim, Inc. for making false statements in its disclosure documents.",
      detailUrl:
        "https://www.fsa.go.jp/sesc/news/c_2025/2025/20251205-1.html",
    });
    expect(blocks.get("topics04")).toMatchObject({
      dateIssued: "2025-12-05",
      title:
        "Recommendation for an administrative monetary penalty payment order against FISCO Ltd. for making false statements in its disclosure documents.",
      detailUrl:
        "https://www.fsa.go.jp/sesc/news/c_2025/2025/20251205-2.html",
    });
    expect(parseSescAmount(blocks.get("topics04")?.summary || "")).toBe(
      15_000_000,
    );
    expect(
      extractSescFirm(
        blocks.get("topics04")?.title || "",
        blocks.get("topics04")?.summary || "",
      ),
    ).toBe("FISCO Ltd.");
    expect(
      extractSescFirm(
        "Recommendation for an administrative monetary penalty payment order for insider trading related to a tender offer for shares of EPS Holdings, Inc. (“the Company”) by an employee (“the Employee”) of the Company.",
      ),
    ).toBe("EPS Holdings, Inc");
    expect(
      extractSescFirm(
        "Filing of a Criminal Charge Regarding Insider Trading Involving Shares of Makino Milling Machine Co., Ltd.",
      ),
    ).toBe("Makino Milling Machine Co., Ltd.");
    expect(
      extractSescFirm(
        "Filing of a Criminal Charges in Connection with Insider Trading of Shares of the Toyo Securities Co., Ltd.",
      ),
    ).toBe("Toyo Securities Co., Ltd.");
    expect(
      extractSescFirm(
        "Recommendation based on Inspection Results for Yamabiko Investment Advisor Inc.",
      ),
    ).toBe("Yamabiko Investment Advisor Inc");
    expect(
      extractSescFirm(
        "Recommendation for an administrative monetary penalty payment order and order to submit amended reports against Alphax Food System Co., LTD. for making false statements in its disclosure documents.",
      ),
    ).toBe("Alphax Food System Co., LTD.");
    expect(
      extractSescFirm(
        "Recommendation for administrative monetary penalty payment orders for insider trading in the shares of Yoshimura Food Holdings K.K. (“Company”) by four persons who were tipped by a contract negotiator (“Contract Negotiator\") having negotiations to enter into an agreement with the Company.",
      ),
    ).toBe("Yoshimura Food Holdings K.K.");
    expect(
      extractSescFirm(
        "Recommendation for an administrative monetary penalty payment order against market manipulation in the shares of JAPAN Creative Platform Group Co., Ltd. (“Company”).",
      ),
    ).toBe("JAPAN Creative Platform Group Co., Ltd.");
    expect(
      extractSescFirm(
        "Recommendation for an administrative monetary penalty payment order against insider trading in the shares of THE NIPPON ROAD CO., LTD. (“Company”) by a person (“Tippee”) who was tipped by an employee (“Employee”) of a party to negotiations to enter into an agreement with a tender offeror.",
      ),
    ).toBe("NIPPON ROAD CO., LTD.");
    expect(
      extractSescFirm(
        "Recommendation for an administrative monetary penalty payment order against insider trading in the shares of MINKABU THE INFONOID, Inc. (“Company”) by a person (“Tippee”) who was tipped by an officer of the Company.",
      ),
    ).toBe("MINKABU THE INFONOID, Inc.");
    expect(
      extractSescFirm(
        "Recommendation for Administrative Monetary Penalty Payment Orders against a Person for Insider Trading and an Employee for Giving Insider Information While Their Company Negotiated an Agreement with Stream Media Corporation",
      ),
    ).toBe("Stream Media Corporation");
    expect(
      extractSescFirm(
        "Recommendation for an administrative monetary penalty payment order against a person for a violation in regard to making false statements in DDS CO. LTD’s disclosure documents.",
      ),
    ).toBe("DDS CO. LTD");
    expect(
      extractSescFirm(
        "Recommendation for Administrative Monetary Penalty Payment Order for Insider Trading in ZOZO, Inc. Stock by an Individual Residing Abroad.",
      ),
    ).toBe("ZOZO, Inc.");
    expect(
      extractSescFirm(
        "Court issuance of prohibition and stay order against a manager and key members of Global Investment Lab Inc.",
      ),
    ).toBe("Global Investment Lab Inc");
    expect(
      extractSescFirm(
        "Court issuance of prohibition and stay order against the president of Mt.light (MTL).",
      ),
    ).toBe("Mt.light");
    expect(
      parseSescAmount(
        "The amount of the administrative monetary penalty applicable to the above violations is 1,470,000 yen.",
      ),
    ).toBe(1_470_000);
    expect(
      parseSescAmount(
        "The three suspects purchased shares for a total amount of approximately 2,349,800,000 yen before disclosure.",
      ),
    ).toBeNull();
  });

  it("does not take a court's sentence as a fine when MAS only banned someone", () => {
    expect(isBanOnly("MAS Issues Prohibition Orders Against Former Insurance Agent")).toBe(true);
    expect(isBanOnly("Civil Penalty and Prohibition Order against A Person")).toBe(false);
    expect(isBanOnly("MAS Imposes Civil Penalty of $3.9 million on A Bank")).toBe(false);
  });
});

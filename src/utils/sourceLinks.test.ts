import { describe, expect, it } from "vitest";
import { deriveSourceLinkStatus, getBestRecordSourceUrl, getRecordListingUrl, getRecordSourceStatus } from "./sourceLinks.js";

it("maps only the legacy Sanne link to the official case statement without upgrading status", () => {
  const record = { regulator: "JFSC", detail_url: "https://www.jerseyfsc.org/news-and-events/jfsc-enforces-first-financial-penalty-on-local-firm/", source_link_status: "official_unverified" as const };
  expect(getBestRecordSourceUrl(record)).toBe("https://www.jerseyfsc.org/news-and-events/sanne-fiduciary-services-limited-sfsl/");
  expect(getRecordSourceStatus(record)).toBe("official_unverified");
  expect(getBestRecordSourceUrl({ ...record, detail_url: "https://www.jerseyfsc.org/news-and-events/other/" })).toBe("https://www.jerseyfsc.org/news-and-events/other/");
});

it("opens FINRA letters on FINRA's main site, where they all still load", () => {
  expect(getBestRecordSourceUrl({ regulator: "FINRA", detail_url: "https://data-portal.finra.org/fda_documents/2016%20X%20AWC.pdf" })).toBe("https://www.finra.org/sites/default/files/fda_documents/2016%20X%20AWC.pdf");
});

describe("deriveSourceLinkStatus", () => {
  it("does not infer verification from URL shape alone", () => {
    expect(deriveSourceLinkStatus(
      "FCA",
      "https://www.fca.org.uk/news/news-stories/example-case",
      "https://www.fca.org.uk/news/search-results",
    )).toBe("official_unverified");
    expect(deriveSourceLinkStatus(
      "FCA",
      "https://www.fca.org.uk/publication/final-notices/example.pdf",
      null,
    )).toBe("official_unverified");
  });

  it("does not present regulator listing pages as verified case evidence", () => {
    const listing = "https://www.fca.org.uk/enforcement-actions";
    expect(deriveSourceLinkStatus("FCA", listing, listing)).toBe("listing_only");
    expect(deriveSourceLinkStatus("FCA", listing, null)).toBe("missing");
  });

  it("keeps the link to a case that sits inside a regulator's list folder", () => {
    for (const [regulator, url] of [
      ["AMF", "https://www.amf-france.org/en/news-publications/news-releases/enforcement-committee-news-releases/amf-enforcement-committee-fines-five-individuals-insider-dealing"],
      ["OCC", "https://occ.gov/static/enforcement-actions/ea2000-100.pdf"],
      ["AUSTRAC", "https://www.austrac.gov.au/about-us/record-our-actions/enforcement-actions-taken/court-proceedings/tabcorp"],
      ["DNB", "https://www.dnb.nl/en/general-news/enforcement-measures-2023/dnb-imposes-administrative-fine-on-coinbase-europe-limited/"],
      ["AFM", "https://www.afm.nl/en/sector/actueel/2026/mrt/mr-boete-lynx"],
      ["ESMA", "https://www.esma.europa.eu/press-news/esma-news/esma-sanctions-regis-tr-serious-breaches-organisational-obligations"],
    ]) {
      expect(deriveSourceLinkStatus(regulator, url, null), regulator).toBe("official_unverified");
      expect(getBestRecordSourceUrl({ regulator, detail_url: url }), regulator).toBe(url);
    }
  });

  it("still treats the list folder's own page as a list", () => {
    for (const url of [
      "https://www.amf-france.org/en/news-publications/news-releases/enforcement-committee-news-releases",
      "https://www.amf-france.org/en/news-publications/news-releases/enforcement-committee-news-releases/?page=2",
      "https://prod-entitysearchwebapplication.azurewebsites.net/enforcement-actions#",
      "https://www.austrac.gov.au/about-us/record-our-actions/enforcement-actions-taken/",
      "https://www.esma.europa.eu/esmas-activities/supervision/sanctions-and-enforcement",
      "https://example.org/register.aspx?id=4",
    ]) expect(deriveSourceLinkStatus("AMF", url, null), url).toBe("missing");
  });

  it("fails closed for synthetic CNMV details", () => {
    expect(deriveSourceLinkStatus(
      "CNMV",
      "https://www.cnmv.es/portal/consultas/registrosanciones/s/2025/example",
      "https://www.cnmv.es/portal/consultas/registrosanciones/",
    )).toBe("listing_only");
  });

  it("reports missing when no usable official URL exists", () => {
    expect(deriveSourceLinkStatus("FCA", "not-a-url", null)).toBe("missing");
    expect(deriveSourceLinkStatus("FCA", "https://", null)).toBe("missing");
  });
});

it("replaces a dead notice with the regulator's current list, never the old one or a report", () => {
  const dead = (regulator: string) => ({ regulator, detail_url: "https://example.org/case.pdf", source_url: "https://example.org/old-list", source_link_status: "official_unverified" as const, source_http_status: 404 });
  expect(getBestRecordSourceUrl(dead("CSSF"))).toBeNull();
  expect(getRecordListingUrl(dead("CSSF"))).toBe("https://www.cssf.lu/en/search/sanction");
  expect(getRecordListingUrl(dead("BaFin"))).toBeNull(); // all we hold is an annual report
  expect(getRecordListingUrl({ ...dead("CSSF"), source_http_status: 200 })).toBe("https://example.org/old-list");
});

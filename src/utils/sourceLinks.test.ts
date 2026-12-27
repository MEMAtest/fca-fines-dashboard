import { describe, expect, it } from "vitest";
import { deriveSourceLinkStatus, getBestRecordSourceUrl, getRecordSourceStatus } from "./sourceLinks.js";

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

  it("fails closed for synthetic CNMV details and regulators without stable case links", () => {
    expect(deriveSourceLinkStatus(
      "CNMV",
      "https://www.cnmv.es/portal/consultas/registrosanciones/s/2025/example",
      "https://www.cnmv.es/portal/consultas/registrosanciones/",
    )).toBe("listing_only");
    expect(deriveSourceLinkStatus(
      "AFM",
      "https://www.afm.nl/en/sector/actueel/2025/example",
      "https://www.afm.nl/en/sector/actueel",
    )).toBe("listing_only");
  });

  it("reports missing when no usable official URL exists", () => {
    expect(deriveSourceLinkStatus("FCA", "not-a-url", null)).toBe("missing");
  });
});

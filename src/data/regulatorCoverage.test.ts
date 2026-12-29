import { describe, expect, it } from "vitest";
import {
  DAILY_LIVE_REGULATOR_CODES,
  BLOG_REGULATOR_CODES,
  EUROPE_EEA_COVERAGE_PHASES,
  FRAGILE_LIVE_REGULATOR_CODES,
  INTERNAL_REGULATOR_NAV_ITEMS,
  LIVE_REGULATOR_NAV_ITEMS,
  LOWER_CONFIDENCE_LIVE_REGULATOR_CODES,
  PIPELINE_REGULATOR_NAV_ITEMS,
  PUBLIC_EU_REGULATOR_CODES,
  PUBLIC_REGULATOR_CODES,
  REGULATOR_STAGE_COUNTS,
  getRegulatorCoverage,
  hasPublicRegulatorHub,
  isValidRegulatorCode,
} from "./regulatorCoverage.js";
import {
  getCoveredCountries,
  getPipelineCountries,
  getRegulatorsForCountry,
} from "./countryRegulatorMapping.js";

describe("regulatorCoverage", () => {
  it("includes published regulators in live public navigation", () => {
    expect(PUBLIC_REGULATOR_CODES).toContain("FCA");
    expect(PUBLIC_REGULATOR_CODES).toContain("DFSA");
    expect(PUBLIC_REGULATOR_CODES).toContain("SEC");
    expect(PUBLIC_REGULATOR_CODES).toContain("BDI");
    expect(PUBLIC_REGULATOR_CODES).toContain("ACPR");
    expect(PUBLIC_REGULATOR_CODES).toContain("CSSF");
    expect(PUBLIC_REGULATOR_CODES).toContain("FSMA");
    expect(PUBLIC_REGULATOR_CODES).toContain("FISE");
    expect(PUBLIC_REGULATOR_CODES).toContain("FTDK");
    expect(PUBLIC_REGULATOR_CODES).toContain("FTNO");
    expect(PUBLIC_REGULATOR_CODES).toContain("CNBCZ");
    expect(PUBLIC_REGULATOR_CODES).toContain("CYSEC");
    expect(PUBLIC_REGULATOR_CODES).toContain("FINFSA");
    expect(PUBLIC_REGULATOR_CODES).toContain("FMAAT");
    expect(PUBLIC_REGULATOR_CODES).toContain("MFSA");
    expect(PUBLIC_REGULATOR_CODES).toContain("IVASS");
    expect(PUBLIC_REGULATOR_CODES).toContain("ASIC");
    expect(PUBLIC_REGULATOR_CODES).toContain("HKMA");
    expect(PUBLIC_REGULATOR_CODES).toContain("FMANZ");
    expect(PUBLIC_REGULATOR_CODES).toContain("MAS");
    expect(PUBLIC_REGULATOR_CODES).toContain("AUSTRAC");
    expect(PUBLIC_REGULATOR_CODES).toContain("OCC");
    expect(PUBLIC_REGULATOR_CODES).toContain("FINCEN");
    expect(PUBLIC_REGULATOR_CODES).toContain("OFAC");
    expect(PUBLIC_REGULATOR_CODES).toContain("FINRA");
    expect(PUBLIC_REGULATOR_CODES).toContain("SC");
    expect(PUBLIC_REGULATOR_CODES).toContain("CMVM");
    expect(PUBLIC_REGULATOR_CODES).not.toContain("ESMA");
    expect(PUBLIC_REGULATOR_CODES).toContain("CVM");
    // Wave F3 go-live: nine scraper-ready regulators promoted to live.
    expect(PUBLIC_REGULATOR_CODES).toContain("FRB");
    expect(PUBLIC_REGULATOR_CODES).toContain("FDIC");
    expect(PUBLIC_REGULATOR_CODES).toContain("SPK");
    expect(PUBLIC_REGULATOR_CODES).toContain("TWFSC");
    expect(PUBLIC_REGULATOR_CODES).toContain("GHSEC");
    expect(PUBLIC_REGULATOR_CODES).toContain("IOMFSA");
    expect(PUBLIC_REGULATOR_CODES).toContain("AMMC");
    expect(PUBLIC_REGULATOR_CODES).toContain("CNV");
    expect(PUBLIC_REGULATOR_CODES).toContain("FSS");
  });

  it("keeps blog generation limited to live enabled regulators", () => {
    expect(BLOG_REGULATOR_CODES).toContain("FCA");
    expect(BLOG_REGULATOR_CODES).not.toContain("DFSA");
    expect(BLOG_REGULATOR_CODES).not.toContain("ECB");
  });

  it("resolves live regulators case-insensitively for shared rendering", () => {
    const coverage = getRegulatorCoverage("dfsa");

    expect(coverage).not.toBeNull();
    expect(coverage?.code).toBe("DFSA");
    expect(coverage?.stage).toBe("live");
  });

  it("records secondary source provenance for fragile regulator feeds", () => {
    expect(getRegulatorCoverage("DFSA")?.officialSources).toEqual(expect.arrayContaining([
      expect.objectContaining({ role: "document_storage", pathPrefix: "/files/" }),
    ]));
    expect(getRegulatorCoverage("MAS")?.officialSources).toEqual(expect.arrayContaining([
      expect.objectContaining({ role: "press_service", url: "https://www.sgpc.gov.sg/" }),
    ]));
    expect(getRegulatorCoverage("OCC")?.officialSources).toEqual(expect.arrayContaining([
      expect.objectContaining({ role: "api", url: "https://apps.occ.gov/EASearch" }),
    ]));
  });

  it("records the FINRA full export as the live source contract", () => {
    expect(getRegulatorCoverage("FINRA")?.officialSources).toEqual(expect.arrayContaining([
      expect.objectContaining({
        role: "export",
        url: "https://data-portal.finra.org/exports/fda_export_all.xlsx",
        pathPrefix: "/exports/",
      }),
      expect.objectContaining({
        role: "document_storage",
        pathPrefix: "/fda_documents/",
      }),
    ]));
  });

  it("keeps AMF public coverage metadata aligned with the live 2026 corpus", () => {
    expect(getRegulatorCoverage("AMF")).toMatchObject({
      stage: "live",
      years: "2023-2026",
      earliestYear: 2023,
      latestYear: 2026,
    });
  });

  it("describes Ghana SEC licence actions and newsletter penalties as distinct, bounded sources", () => {
    const ghsec = getRegulatorCoverage("GHSEC");
    expect(ghsec).toMatchObject({
      count: 68,
      years: "2019-2026",
      earliestYear: 2019,
      latestYear: 2026,
      dataQuality: "Live official licence table and latest-quarter penalty newsletter",
    });
    expect(ghsec?.note).toContain("65 licence actions (2019-2022) and 3 monetary penalties from the Q1 2026 newsletter");
    expect(ghsec?.note).toContain("51 older newsletter PDFs remain outside ingestion");
    expect(ghsec?.note).toContain("Licence actions have no monetary amount by nature");
    expect(ghsec?.note).not.toContain("amounts are null by nature");
    expect(ghsec?.officialSources).toEqual(expect.arrayContaining([
      expect.objectContaining({
        role: "archive",
        url: "https://sec.gov.gh/sec-quarterly-newsletter/",
      }),
      expect.objectContaining({
        role: "archive",
        url: "https://sec.gov.gh/suspension-revocation-cessation-of-licenses/",
      }),
    ]));
  });

  it("describes FSS as a bounded Korean inspection-sanctions source with amount-review provenance", () => {
    const fss = getRegulatorCoverage("FSS");
    expect(fss).toMatchObject({
      count: 280,
      years: "2004-2026",
      earliestYear: 2004,
      latestYear: 2026,
      dataQuality: "Live official Korean inspection-sanctions archive",
    });
    expect(fss?.note).toContain("bounded to 2026 notices");
    expect(fss?.note).toContain("279 listed rows");
    expect(fss?.note).toContain("2004 Kookmin case");
    expect(fss?.note).toContain("142 rows had amount-review markers");
    expect(fss?.note).toContain("missing or uncertain amounts carry review markers");
    expect(fss?.note).not.toContain("amounts are null by nature");
    expect(fss?.officialSources).toEqual(expect.arrayContaining([
      expect.objectContaining({
        role: "archive",
        url: "https://www.fss.or.kr/fss/job/openInfo/list.do?menuNo=200476",
      }),
    ]));
  });

  it("keeps official source entry points on current secure URLs", () => {
    const prohibitedUrls = new Set([
      "https://www.fca.org.uk/news/news-stories",
      "https://www.fca.org.uk/publications/annual-reports",
      "https://www.cnmv.es/portal/Consultas/RegistroSanciones/verRegSanciones.aspx?lang=en",
      "https://www.cnb.cz/en/supervision-financial-market/cnb-final-decisions/",
      "https://www.sgpc.gov.sg/agency/monetary-authority-of-singapore",
      "https://www.sec.gov/newsroom/enforcement-results-fy23",
    ]);

    for (const coverage of LIVE_REGULATOR_NAV_ITEMS) {
      for (const source of coverage.officialSources) {
        expect(source.url).toMatch(/^https:\/\//);
        expect(prohibitedUrls).not.toContain(source.url);
      }
    }

    expect(
      getRegulatorCoverage("FCA")?.officialSources.map((source) => source.url),
    ).toEqual([
      "https://www.fca.org.uk/news/search-results",
      "https://www.fca.org.uk/data/fca-operating-service-metrics-2025-26/enforcement-data",
      "https://handbook.fca.org.uk/",
    ]);
  });

  it("treats all live regulators as valid public hubs", () => {
    expect(hasPublicRegulatorHub("FCA")).toBe(true);
    expect(hasPublicRegulatorHub("BDI")).toBe(true);
    expect(hasPublicRegulatorHub("ACPR")).toBe(true);
    expect(hasPublicRegulatorHub("CSSF")).toBe(true);
    expect(hasPublicRegulatorHub("FMAAT")).toBe(true);
    expect(hasPublicRegulatorHub("MFSA")).toBe(true);
    expect(hasPublicRegulatorHub("IVASS")).toBe(true);
    expect(hasPublicRegulatorHub("ASIC")).toBe(true);
    expect(hasPublicRegulatorHub("HKMA")).toBe(true);
    expect(hasPublicRegulatorHub("FMANZ")).toBe(true);
    expect(hasPublicRegulatorHub("MAS")).toBe(true);
    expect(hasPublicRegulatorHub("AUSTRAC")).toBe(true);
    expect(hasPublicRegulatorHub("OCC")).toBe(true);
    expect(hasPublicRegulatorHub("FINCEN")).toBe(true);
    expect(hasPublicRegulatorHub("OFAC")).toBe(true);
    expect(hasPublicRegulatorHub("FINRA")).toBe(true);
    expect(hasPublicRegulatorHub("SC")).toBe(true);
    expect(hasPublicRegulatorHub("CMVM")).toBe(true);
    expect(hasPublicRegulatorHub("CVM")).toBe(true);
    expect(hasPublicRegulatorHub("FDIC")).toBe(true);
    expect(hasPublicRegulatorHub("FRB")).toBe(true);
    expect(hasPublicRegulatorHub("SPK")).toBe(true);
    expect(hasPublicRegulatorHub("TWFSC")).toBe(true);
    expect(hasPublicRegulatorHub("IOMFSA")).toBe(true);
    expect(hasPublicRegulatorHub("ESMA")).toBe(false);
  });

  it("only treats dashboard-enabled live regulators as valid dashboard routes", () => {
    expect(isValidRegulatorCode("FCA")).toBe(true);
    expect(isValidRegulatorCode("DFSA")).toBe(true);
    expect(isValidRegulatorCode("SEC")).toBe(true);
    expect(isValidRegulatorCode("BDI")).toBe(true);
    expect(isValidRegulatorCode("FMAAT")).toBe(true);
    expect(isValidRegulatorCode("MFSA")).toBe(true);
    expect(isValidRegulatorCode("IVASS")).toBe(true);
    expect(isValidRegulatorCode("ASIC")).toBe(true);
    expect(isValidRegulatorCode("HKMA")).toBe(true);
    expect(isValidRegulatorCode("FMANZ")).toBe(true);
    expect(isValidRegulatorCode("MAS")).toBe(true);
    expect(isValidRegulatorCode("AUSTRAC")).toBe(true);
    expect(isValidRegulatorCode("OCC")).toBe(true);
    expect(isValidRegulatorCode("FINCEN")).toBe(true);
    expect(isValidRegulatorCode("OFAC")).toBe(true);
    expect(isValidRegulatorCode("FINRA")).toBe(true);
    expect(isValidRegulatorCode("SC")).toBe(true);
    expect(isValidRegulatorCode("FDIC")).toBe(true);
    expect(isValidRegulatorCode("FRB")).toBe(true);
    expect(isValidRegulatorCode("SPK")).toBe(true);
    expect(isValidRegulatorCode("TWFSC")).toBe(true);
    expect(isValidRegulatorCode("ESMA")).toBe(false);
  });

  it("derives European live regulators from shared metadata", () => {
    expect(PUBLIC_EU_REGULATOR_CODES).toContain("BaFin");
    expect(PUBLIC_EU_REGULATOR_CODES).toContain("CBI");
    expect(PUBLIC_EU_REGULATOR_CODES).toContain("ECB");
    expect(PUBLIC_EU_REGULATOR_CODES).toContain("BDI");
    expect(PUBLIC_EU_REGULATOR_CODES).toContain("ACPR");
    expect(PUBLIC_EU_REGULATOR_CODES).toContain("CSSF");
    expect(PUBLIC_EU_REGULATOR_CODES).toContain("FSMA");
    expect(PUBLIC_EU_REGULATOR_CODES).toContain("FISE");
    expect(PUBLIC_EU_REGULATOR_CODES).toContain("FTDK");
    expect(PUBLIC_EU_REGULATOR_CODES).toContain("FTNO");
    expect(PUBLIC_EU_REGULATOR_CODES).toContain("CNBCZ");
    expect(PUBLIC_EU_REGULATOR_CODES).toContain("CYSEC");
    expect(PUBLIC_EU_REGULATOR_CODES).toContain("FINFSA");
    expect(PUBLIC_EU_REGULATOR_CODES).toContain("FMAAT");
    expect(PUBLIC_EU_REGULATOR_CODES).toContain("MFSA");
    expect(PUBLIC_EU_REGULATOR_CODES).toContain("IVASS");
    expect(PUBLIC_EU_REGULATOR_CODES).toContain("FINMA");
    expect(PUBLIC_EU_REGULATOR_CODES).toContain("CMVM");
    expect(PUBLIC_EU_REGULATOR_CODES).not.toContain("ESMA");
    expect(PUBLIC_EU_REGULATOR_CODES).not.toContain("CONSOB");
    expect(PUBLIC_EU_REGULATOR_CODES).not.toContain("SFC");
  });

  it("keeps the current live roster aligned with the shared exports", () => {
    expect(LIVE_REGULATOR_NAV_ITEMS).toHaveLength(REGULATOR_STAGE_COUNTS.live);
    expect(INTERNAL_REGULATOR_NAV_ITEMS).toHaveLength(
      REGULATOR_STAGE_COUNTS.internal,
    );
    expect(PIPELINE_REGULATOR_NAV_ITEMS).toHaveLength(
      REGULATOR_STAGE_COUNTS.pipeline,
    );
    expect(PUBLIC_REGULATOR_CODES).toHaveLength(
      LIVE_REGULATOR_NAV_ITEMS.length,
    );
    expect(getRegulatorCoverage("ESMA")?.stage).toBe("internal");
    expect(getRegulatorCoverage("CVM")?.stage).toBe("live");
    expect(getRegulatorCoverage("CNBV")?.stage).toBe("live");
    expect(getRegulatorCoverage("CMF")?.stage).toBe("live");
    expect(getRegulatorCoverage("UAF")?.stage).toBe("live");
    expect(getRegulatorCoverage("FINMA")?.stage).toBe("live");
    expect(getRegulatorCoverage("SESC")?.stage).toBe("live");
    expect(getRegulatorCoverage("FINRA")?.stage).toBe("live");
    expect(getRegulatorCoverage("OCC")?.stage).toBe("live");
    expect(getRegulatorCoverage("FDIC")?.stage).toBe("live");
    expect(getRegulatorCoverage("FRB")?.stage).toBe("live");
    expect(getRegulatorCoverage("SPK")?.stage).toBe("live");
    expect(getRegulatorCoverage("TWFSC")?.stage).toBe("live");
    expect(getRegulatorCoverage("GHSEC")?.stage).toBe("live");
    expect(getRegulatorCoverage("IOMFSA")?.stage).toBe("live");
    expect(getRegulatorCoverage("AMMC")?.stage).toBe("live");
    expect(getRegulatorCoverage("CNV")?.stage).toBe("live");
    expect(getRegulatorCoverage("FSS")?.stage).toBe("live");
    expect(getRegulatorCoverage("OSC")?.stage).toBe("live");
    expect(getRegulatorCoverage("CVM")?.stage).toBe("live");
    expect(getRegulatorCoverage("CONSOB")?.stage).toBe("pipeline");
    expect(getRegulatorCoverage("CMVM")?.stage).toBe("live");
    expect(getRegulatorCoverage("FINCEN")?.stage).toBe("live");
    expect(getRegulatorCoverage("OFAC")?.stage).toBe("live");
    expect(getRegulatorCoverage("SC")?.stage).toBe("live");
    expect(getRegulatorCoverage("AUSTRAC")?.stage).toBe("live");
    expect(getRegulatorCoverage("ASIC")?.stage).toBe("live");
    expect(getRegulatorCoverage("HKMA")?.stage).toBe("live");
    expect(getRegulatorCoverage("FMANZ")?.stage).toBe("live");
    expect(getRegulatorCoverage("FMANZ")?.dataQuality).toBe(
      "Identity-checked official archive; penalties read from the judgments",
    );
    expect(getRegulatorCoverage("FMANZ")?.note).toMatch(/publication dates may differ from individual sanction dates/);
    expect(getRegulatorCoverage("MAS")?.stage).toBe("live");
    expect(getRegulatorCoverage("BDI")?.stage).toBe("live");
    expect(getRegulatorCoverage("ACPR")?.stage).toBe("live");
    expect(getRegulatorCoverage("CSSF")?.stage).toBe("live");
    expect(getRegulatorCoverage("FSMA")?.stage).toBe("live");
    expect(getRegulatorCoverage("FMAAT")?.stage).toBe("live");
    expect(getRegulatorCoverage("IVASS")?.stage).toBe("live");
    expect(getRegulatorCoverage("MFSA")?.stage).toBe("live");
    expect(getRegulatorCoverage("FISE")?.stage).toBe("live");
    expect(getRegulatorCoverage("FTDK")?.stage).toBe("live");
    expect(getRegulatorCoverage("CYSEC")?.stage).toBe("live");
    expect(getRegulatorCoverage("FINFSA")?.stage).toBe("live");
    expect(getRegulatorCoverage("FTNO")?.stage).toBe("live");
    expect(getRegulatorCoverage("CNBCZ")?.stage).toBe("live");
    expect(getRegulatorCoverage("FINMA")?.count).toBe(26);
    expect(getRegulatorCoverage("BDI")?.count).toBe(153);
    expect(getRegulatorCoverage("ACPR")?.count).toBe(78);
    expect(getRegulatorCoverage("CSSF")?.count).toBe(163);
    expect(getRegulatorCoverage("FSMA")?.count).toBe(182);
    expect(getRegulatorCoverage("FMAAT")?.count).toBe(118);
    expect(getRegulatorCoverage("MFSA")?.count).toBe(52);
    expect(getRegulatorCoverage("IVASS")?.count).toBe(111);
    expect(getRegulatorCoverage("FISE")?.count).toBe(39);
    expect(getRegulatorCoverage("FTDK")?.count).toBe(51);
    expect(getRegulatorCoverage("CYSEC")?.count).toBe(1146);
    expect(getRegulatorCoverage("FINFSA")?.count).toBe(44);
    expect(getRegulatorCoverage("FTNO")?.count).toBe(40);
    expect(getRegulatorCoverage("CNBCZ")?.count).toBe(1742);
    expect(getRegulatorCoverage("CMVM")?.count).toBe(26);
    expect(getRegulatorCoverage("OCC")?.count).toBe(5579);
    expect(getRegulatorCoverage("FINCEN")?.count).toBe(118);
    expect(getRegulatorCoverage("OFAC")?.count).toBe(9);
    expect(getRegulatorCoverage("FINRA")?.count).toBe(20151);
    expect(getRegulatorCoverage("OSC")?.count).toBe(653);
    expect(getRegulatorCoverage("SC")?.count).toBe(88);
    expect(getRegulatorCoverage("ASIC")?.count).toBe(112);
    expect(getRegulatorCoverage("HKMA")?.count).toBe(23);
    expect(getRegulatorCoverage("FMANZ")?.count).toBe(99);
    expect(getRegulatorCoverage("MAS")?.count).toBe(21);
    expect(getRegulatorCoverage("AUSTRAC")?.count).toBe(70);
  });

  it("flags lower-confidence live regulators separately from the stable daily set", () => {
    expect(LOWER_CONFIDENCE_LIVE_REGULATOR_CODES).toEqual([
      "DNB",
      "DFSA",
      "CBUAE",
      "JFSC",
      "CIRO",
      "FINMA",
      "FDIC",
      "FMAAT",
      "CMVM",
      "MFSA",
      "AUSTRAC",
      "IOMFSA",
    ]);
    expect(FRAGILE_LIVE_REGULATOR_CODES).toEqual(
      LOWER_CONFIDENCE_LIVE_REGULATOR_CODES,
    );
    expect(DAILY_LIVE_REGULATOR_CODES).toContain("FCA");
    expect(DAILY_LIVE_REGULATOR_CODES).toContain("SEC");
    expect(DAILY_LIVE_REGULATOR_CODES).toContain("OCC");
    expect(DAILY_LIVE_REGULATOR_CODES).toContain("FINCEN");
    expect(DAILY_LIVE_REGULATOR_CODES).toContain("OFAC");
    expect(DAILY_LIVE_REGULATOR_CODES).toContain("FINRA");
    expect(DAILY_LIVE_REGULATOR_CODES).toContain("OSC");
    expect(DAILY_LIVE_REGULATOR_CODES).toContain("SFC");
    expect(DAILY_LIVE_REGULATOR_CODES).toContain("SC");
    // Wave F3: stable HTTP/JSON/CSV feeds join the daily lane.
    expect(DAILY_LIVE_REGULATOR_CODES).toContain("SPK");
    expect(DAILY_LIVE_REGULATOR_CODES).toContain("FRB");
    expect(DAILY_LIVE_REGULATOR_CODES).toContain("TWFSC");
    expect(DAILY_LIVE_REGULATOR_CODES).toContain("GHSEC");
    expect(DAILY_LIVE_REGULATOR_CODES).toContain("AMMC");
    expect(DAILY_LIVE_REGULATOR_CODES).toContain("CNV");
    expect(DAILY_LIVE_REGULATOR_CODES).toContain("FSS");
    // Browser-rendered F3 feeds run in the fragile lane, not daily.
    expect(DAILY_LIVE_REGULATOR_CODES).not.toContain("IOMFSA");
    expect(DAILY_LIVE_REGULATOR_CODES).not.toContain("FDIC");
    expect(DAILY_LIVE_REGULATOR_CODES).not.toContain("DFSA");
    expect(DAILY_LIVE_REGULATOR_CODES).not.toContain("FMAAT");
    expect(DAILY_LIVE_REGULATOR_CODES).not.toContain("FINMA");
    expect(DAILY_LIVE_REGULATOR_CODES).not.toContain("CMVM");
    expect(DAILY_LIVE_REGULATOR_CODES).not.toContain("MFSA");
    expect(DAILY_LIVE_REGULATOR_CODES).not.toContain("AUSTRAC");
    expect(getRegulatorCoverage("DFSA")?.operationalConfidence).toBe("lower");
    expect(getRegulatorCoverage("FMAAT")?.operationalConfidence).toBe("lower");
    expect(getRegulatorCoverage("FINMA")?.operationalConfidence).toBe("lower");
    expect(getRegulatorCoverage("CMVM")?.operationalConfidence).toBe("lower");
    expect(getRegulatorCoverage("MFSA")?.operationalConfidence).toBe("lower");
    expect(getRegulatorCoverage("AUSTRAC")?.operationalConfidence).toBe(
      "lower",
    );
    expect(getRegulatorCoverage("AUSTRAC")?.feedContract.cadence).toBe(
      "fragile",
    );
    expect(getRegulatorCoverage("FMAAT")?.feedContract.cadence).toBe("fragile");
    expect(getRegulatorCoverage("FINMA")?.feedContract.cadence).toBe("fragile");
    expect(getRegulatorCoverage("CMVM")?.feedContract.cadence).toBe("fragile");
    expect(getRegulatorCoverage("MFSA")?.feedContract.cadence).toBe("fragile");
    expect(getRegulatorCoverage("DFSA")?.automationLevel).toBe(
      "curated_archive",
    );
    expect(getRegulatorCoverage("DFSA")?.feedContract.collectionMethod).toBe(
      "Curated official-document archive ingestion",
    );
    expect(getRegulatorCoverage("JFSC")?.automationLevel).toBe("sparse_source");
    expect(getRegulatorCoverage("JFSC")?.feedContract.zeroResultPolicy).toBe(
      "sparse_source",
    );
    for (const code of ["AMMC", "GFSC", "IOMFSA", "HKMA"]) {
      expect(getRegulatorCoverage(code)?.automationLevel).toBe("low_frequency");
      expect(getRegulatorCoverage(code)?.feedContract.zeroResultPolicy).toBe(
        "investigate",
      );
    }
    expect(getRegulatorCoverage("AMMC")?.feedContract.staleAfterDays).toBe(1095);
    expect(getRegulatorCoverage("GFSC")?.feedContract.staleAfterDays).toBe(180);
    expect(getRegulatorCoverage("IOMFSA")?.feedContract.staleAfterDays).toBe(540);
    expect(getRegulatorCoverage("GHSEC")?.feedContract.staleAfterDays).toBe(270);
    expect(getRegulatorCoverage("HKMA")?.feedContract.staleAfterDays).toBe(540);
    expect(getRegulatorCoverage("UAF")?.feedContract.staleAfterDays).toBe(540);
    expect(getRegulatorCoverage("SEC")?.operationalConfidence).toBe("standard");
    expect(getRegulatorCoverage("SEC")?.automationLevel).toBe("automated");
  });

  it("keeps global targets in pipeline until their datasets are genuinely live", () => {
    ["CMASA", "CSRC"].forEach((code) => {
      expect(PUBLIC_REGULATOR_CODES).not.toContain(code);
      expect(getRegulatorCoverage(code)?.stage).toBe("pipeline");
    });
    expect(PUBLIC_REGULATOR_CODES).toContain("FSCA");
    expect(getRegulatorCoverage("FSCA")?.stage).toBe("live");
    expect(PUBLIC_REGULATOR_CODES).toContain("OCC");
    expect(PUBLIC_REGULATOR_CODES).toContain("FINCEN");
    expect(PUBLIC_REGULATOR_CODES).toContain("FINRA");
    expect(PUBLIC_REGULATOR_CODES).toContain("SC");
    expect(PUBLIC_REGULATOR_CODES).toContain("HKMA");
    expect(PUBLIC_REGULATOR_CODES).toContain("MAS");
    expect(PUBLIC_REGULATOR_CODES).toContain("AUSTRAC");
    expect(getRegulatorCoverage("occ")?.dashboardEnabled).toBe(true);
    expect(getRegulatorCoverage("occ")?.count).toBe(5579);
    expect(getRegulatorCoverage("fincen")?.country).toBe("United States");
    expect(getRegulatorCoverage("fincen")?.overviewPath).toBe(
      "/regulators/fincen",
    );
    expect(getRegulatorCoverage("fincen")?.latestYear).toBe(2026);
    expect(getRegulatorCoverage("sc")?.country).toBe("Malaysia");
    expect(getRegulatorCoverage("sc")?.count).toBe(88);
    // Wave F3: FDIC and FRB ingested and promoted live with dashboards enabled.
    expect(getRegulatorCoverage("fdic")?.dashboardEnabled).toBe(true);
    expect(getRegulatorCoverage("fdic")?.stage).toBe("live");
    expect(getRegulatorCoverage("frb")?.dashboardEnabled).toBe(true);
    expect(getRegulatorCoverage("frb")?.stage).toBe("live");
    expect(getRegulatorCoverage("fsca")?.region).toBe("Africa");
  });

  it("keeps the wider global set queued alongside the new Canada regulator", () => {
    // Chile: CMF (market sanctions) and UAF (AML FIU) are both live.
    ["CMF", "UAF"].forEach((code) => {
      expect(PUBLIC_REGULATOR_CODES).toContain(code);
      expect(getRegulatorCoverage(code)?.stage).toBe("live");
      expect(getRegulatorCoverage(code)?.country).toBe("Chile");
    });

    expect(PUBLIC_REGULATOR_CODES).toContain("CNBV");
    expect(getRegulatorCoverage("CNBV")?.stage).toBe("live");
    expect(getRegulatorCoverage("CNBV")?.count).toBe(11206);
    expect(PUBLIC_REGULATOR_CODES).toContain("CVM");
    expect(getRegulatorCoverage("CVM")?.stage).toBe("live");
    expect(getRegulatorCoverage("CVM")?.count).toBe(557);
    // Wave F3: TWFSC ingested and promoted live.
    expect(PUBLIC_REGULATOR_CODES).toContain("TWFSC");
    expect(getRegulatorCoverage("twfsc")?.stage).toBe("live");
    expect(getRegulatorCoverage("twfsc")?.country).toBe("Taiwan");
    expect(getRegulatorCoverage("cvm")?.country).toBe("Brazil");
    expect(getRegulatorCoverage("cvm")?.count).toBe(557);
    expect(getRegulatorCoverage("cnbv")?.country).toBe("Mexico");
    expect(getRegulatorCoverage("cmf")?.country).toBe("Chile");
    expect(getRegulatorCoverage("osc")?.country).toBe("Canada");
    expect(getRegulatorCoverage("osc")?.count).toBe(653);
  });

  it("publishes verified African country coverage including current CBN evidence", () => {
    expect(PUBLIC_REGULATOR_CODES).toContain("FSCA");
    expect(PUBLIC_REGULATOR_CODES).toContain("NGSEC");
    expect(PUBLIC_REGULATOR_CODES).toContain("CBN");
    expect(getRegulatorCoverage("FSCA")?.count).toBe(576);
    expect(getRegulatorCoverage("NGSEC")?.count).toBe(41);
    expect(getRegulatorCoverage("NGSEC")?.automationLevel).toBe("low_frequency");
    expect(getRegulatorCoverage("NGSEC")?.feedContract.staleAfterDays).toBe(730);
    expect(getRegulatorCoverage("CBN")?.stage).toBe("live");
    expect(getRegulatorCoverage("CBN")?.count).toBe(90);
    expect(getRegulatorCoverage("CBN")?.latestYear).toBe(2026);
    expect(getRegulatorCoverage("CBN")?.automationLevel).toBe("low_frequency");
    expect(getCoveredCountries()).toEqual(expect.arrayContaining(["ZA", "NG", "MX"]));
    expect(getRegulatorsForCountry("NG")?.regulators.map((item) => item.code)).toEqual(["CBN", "NGSEC"]);
  });

  it("lists the SARB Prudential Authority and FIC beside the FSCA on the South Africa country page", () => {
    expect(getRegulatorsForCountry("ZA")?.regulators.map((item) => item.code)).toEqual(
      expect.arrayContaining(["FSCA", "SARBPA", "FIC"]),
    );
    expect(getRegulatorCoverage("SARBPA")).toMatchObject({ country: "South Africa", nativeCurrency: "ZAR", stage: "live", count: 90 });
    expect(getRegulatorCoverage("FIC")).toMatchObject({ country: "South Africa", nativeCurrency: "ZAR", stage: "live", count: 382 });
    expect(getRegulatorCoverage("sarbpa")?.overviewPath).toBe("/regulators/sarbpa");
    expect(getRegulatorCoverage("SARBPA")?.automationLevel).toBe("low_frequency");
    expect(getRegulatorCoverage("SARBPA")?.feedContract.staleAfterDays).toBe(540);
  });

  it("groups the Europe and EEA rollout into three explicit phases", () => {
    expect(EUROPE_EEA_COVERAGE_PHASES).toHaveLength(3);
    expect(EUROPE_EEA_COVERAGE_PHASES[0]?.codes).toEqual([
      "CONSOB",
      "BDI",
      "FINMA",
      "ACPR",
      "CSSF",
      "FSMA",
      "FMAAT",
    ]);
    expect(EUROPE_EEA_COVERAGE_PHASES[1]?.codes).toContain("CMVM");
    expect(EUROPE_EEA_COVERAGE_PHASES[1]?.codes).toContain("BDP");
    expect(EUROPE_EEA_COVERAGE_PHASES[1]?.codes).toContain("FTNO");
    expect(EUROPE_EEA_COVERAGE_PHASES[2]?.codes).toEqual(["MFSA", "IVASS"]);
    expect(getRegulatorCoverage("FINMA")?.rolloutPhase).toBe(1);
    expect(getRegulatorCoverage("CONSOB")?.countryCluster).toBe("Italy");
    expect(getRegulatorCoverage("BDI")?.countryCluster).toBe("Italy");
    expect(getRegulatorCoverage("FTNO")?.regionCluster).toBe("EEA");
  });
});

/**
 * Notices the regulator moved without leaving a redirect, or that we were given the wrong address for.
 * Each new page was opened and read on 29 Dec 2026: same party, same date. Every scraper saves through
 * `buildEuFineRecord`, which uses this list, so a nightly run cannot put an old address back.
 * After adding one, run the "Corrected records" workflow to change the row already held.
 */
export const MOVED_NOTICES: Record<string, string> = {
  // OCC: its search gives document 2000-134, but the signed order is 2000-27.
  "https://occ.gov/static/enforcement-actions/ea2000-134.pdf": "https://occ.gov/static/enforcement-actions/ea2000-27.pdf",
  "https://www.finanstilsynet.dk/tilsyn/inspektion-og-afgoerelser/2021/jun/markedsmanipulation_280621": "https://www.finanstilsynet.dk/tilsyn/inspektionsredegoerelser-og-afgoerelser/2021/jun/markedsmanipulation_280621",
  "https://www.finanstilsynet.dk/tilsyn/inspektion-og-afgoerelser/2024/jul/administrativt-boedeforelaeg-nilfisk-holding-a/s": "https://www.finanstilsynet.dk/tilsyn/inspektionsredegoerelser-og-afgoerelser/2024/jul/administrativt-boedeforelaeg-nilfisk-holding-as",
  "https://www.finanstilsynet.dk/tilsyn/inspektion-og-afgoerelser/2024/nov/nilfisk_boedeforlaeg_191124": "https://www.finanstilsynet.dk/tilsyn/inspektionsredegoerelser-og-afgoerelser/2024/nov/nilfisk_boedeforlaeg_191124",
  "https://www.centralbank.ae/en/news-and-publications/news-and-insights/press-release/cbuae-imposes-financial-sanctions-of-aed-18-1-million-on-two-branches-of-foreign-banks-operating-in-the-uae/": "https://centralbank.ae/media/tmddneqk/cbuae-imposes-financial-sanctions-of-aed-18-1-million-on-two-branches-of-foreign-banks-en.pdf",
  "https://www.fi.se/en/published/sanctions/financial-firms/2026/ssab-receives-a-caution-for-deficient-accounting-practices/": "https://www.fi.se/en/published/sanctions/financial-reporting-supervision/ssab-receives-a-caution-for-deficient-accounting-practices/",
  "https://www.finanstilsynet.no/contentassets/8777c557d9704087ae5c51f42bcd8271/vedtak-om-overtredelsesgebyr--markedsmanipulasjon.pdf": "https://www.finanstilsynet.no/contentassets/8777c557d9704087ae5c51f42bcd8271/vedtak-om-overtredelsesgebyr---markedsmanipulasjon.pdf",
  "https://www.amf-france.org/en/press-room/latest-enforcement-committee-news-releases/amf-enforcement-committee-fines-polish-investment-service-provider-breaches-its-professional": "https://www.amf-france.org/en/news-publications/news-releases/enforcement-committee-news-releases/amf-enforcement-committee-fines-polish-investment-service-provider-breaches-its-professional",
};

export const currentNoticeAddress = <T extends string | null | undefined>(url: T): T | string => (url && MOVED_NOTICES[url]) || url;

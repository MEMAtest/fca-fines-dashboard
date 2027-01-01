// Shared blog article metadata — consumed by both React components and build scripts.
// NO React/JSX imports here. The `icon` field lives in Blog.tsx only.

import { regulatorBlogs } from "./regulatorBlogs.js";
import { blogArticleEditorialUpgrades } from "./blogArticleEditorialUpgrades.js";
import { fcaMonthly2026Articles } from "./fcaMonthly2026/index.js";
import { globalMonthly2026Articles } from "./globalMonthly2026.js";
import { dataStudyArticles } from "./blogDataStudies.js";
import { paperArticles } from "./blogDataPapers.js";
import { blogCataloguePart01 } from "./blogCatalogue/part01.js";
import { blogCataloguePart02 } from "./blogCatalogue/part02.js";
import { blogCataloguePart03 } from "./blogCatalogue/part03.js";
import { blogCataloguePart04 } from "./blogCatalogue/part04.js";
import { blogCataloguePart05 } from "./blogCatalogue/part05.js";
import { blogCataloguePart06 } from "./blogCatalogue/part06.js";
import { blogCataloguePart07 } from "./blogCatalogue/part07.js";
import { blogCataloguePart08 } from "./blogCatalogue/part08.js";
import { yearlyArticleData } from "./yearlyArticleData.js";
import type {
  ArticleStatus,
  ArticleType,
  BlogArticleMeta,
  StructuredRegulatorMetric,
  StructuredRegulatorSection,
  StructuredRegulatorLink,
  StructuredRegulatorSignal,
  StructuredRegulatorFaq,
  StructuredRegulatorArticle,
  YearlyArticleMeta,
  YearlyArticleSource,
} from "./blogArticleTypes.js";
import type { EditorialManifest, PublicationManifest } from "../types/editorial.js";
import type { ArticleRevisionManifest } from "../types/articleRevision.js";

const CONTROLLED_REVISION_SLUGS = new Set([
  "aml-kyc-enforcement-trends",
  "cyber-operational-resilience-enforcement",
  "regulatory-roundup-october-2026",
  // Rewritten from the official notices on 29 December 2026 (scripts/revise-live-articles.ts).
  "board-guide-aml-controls",
  "consumer-protection-conduct-risk",
  "enforcement-spotlight-2026-w34",
  "enforcement-spotlight-2026-w40",
  "enforcement-weekly-2026-w33",
  "enforcement-weekly-2026-w36",
  "market-abuse-insider-dealing-analysis",
  "regulatory-roundup-august-2026",
  "regulatory-roundup-september-2026",
  "sanctions-compliance-enforcement",
]);
const REQUIRED_REVISION_CHECK_IDS = [
  "word_count", "section_structure", "takeaway_structure", "data_accuracy",
  "amount_accuracy", "no_truncation", "no_duplicates", "no_hallucinated_firms",
  "no_internal_record_ids", "title_quality", "house_style", "data_usage",
  "specificity", "keyword_count", "editorial_tone", "readability",
  "article_evidence_contract", "grounded_cyber_topic",
];

export type {
  ArticleStatus,
  ArticleType,
  BlogArticleMeta,
  StructuredRegulatorMetric,
  StructuredRegulatorSection,
  StructuredRegulatorLink,
  StructuredRegulatorSignal,
  StructuredRegulatorFaq,
  StructuredRegulatorArticle,
  YearlyArticleMeta,
};


export function isPublished(
  article: {
    slug?: string;
    status?: ArticleStatus | string;
    dateISO: string;
    generatedBy?: "ai" | "manual";
    editorialManifest?: EditorialManifest;
    publicationManifest?: PublicationManifest;
    revisionManifest?: ArticleRevisionManifest;
    updatedAt?: string;
    dateModified?: string;
  },
  todayISO = new Date().toISOString().slice(0, 10),
): boolean {
  if (article.generatedBy === "ai") {
    const manifest = article.editorialManifest;
    const publication = article.publicationManifest;
    const revision = article.revisionManifest;
    const revisionCheckIds = Array.isArray(revision?.checks)
      ? revision.checks.map((check) => check.id)
      : [];
    const revisionSourceIds = Array.isArray(revision?.sourceRecordIds)
      ? revision.sourceRecordIds
      : [];
    const revisionSources = Array.isArray(revision?.sources) ? revision.sources : [];
    const validRevision = Boolean(
      revision?.version === 1 &&
      CONTROLLED_REVISION_SLUGS.has(article.slug || "") &&
      revision.slug === article.slug &&
      /^[a-f0-9]{64}$/.test(revision.contentHash) &&
      /^[a-f0-9]{64}$/.test(revision.previousContentHash) &&
      /^[a-f0-9]{64}$/.test(revision.sourceContractHash) &&
      /^[a-f0-9]{64}$/.test(revision.approvalManifestSha256) &&
      revision.operatorRecord?.identity === "root-primary-qa" &&
      revision.operatorRecord.result === "passed" &&
      revision.revisedAt === revision.operatorRecord.completedAt &&
      Number.isFinite(Date.parse(revision.revisedAt)) &&
      revision.revisedAt.slice(0, 10) <= todayISO &&
      article.dateModified === revision.revisedAt &&
      article.updatedAt === revision.revisedAt.slice(0, 10) &&
      new Set(revisionCheckIds).size === revisionCheckIds.length &&
      REQUIRED_REVISION_CHECK_IDS.every((id) => revision?.checks.some((check) => check.id === id && check.passed === true)) &&
      revisionSourceIds.length > 0 &&
      new Set(revisionSourceIds).size === revisionSourceIds.length &&
      revisionSources.length > 0 &&
      new Set(revisionSources.map((source) => source.id)).size === revisionSources.length &&
      revisionSources.every((source) => revisionSourceIds.includes(source.id)) &&
      /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(article.dateISO) &&
      (article.status === "published" || article.status === "scheduled"),
    );
    if (validRevision) {
      if (article.status === "scheduled") return article.dateISO <= todayISO;
      return true;
    }
    if (
      !manifest ||
      !publication ||
      manifest.headApproval?.status !== "approved" ||
      manifest.headApproval.contentHash !== manifest.contentHash ||
      publication.contentHash !== manifest.contentHash ||
      publication.approvedBy !== "head-editorial-agent" ||
      publication.publishedBy !== "publisher-agent" ||
      !new Set(["scheduled", "published"]).has(manifest.status)
    ) {
      return false;
    }
  }
  if (!article.status || article.status === "published") return true;
  if (article.status === "draft") return false;
  return article.dateISO <= todayISO;
}

const baseBlogArticles: BlogArticleMeta[] = [
  ...paperArticles,
  ...dataStudyArticles,
  ...blogCataloguePart01,
  ...blogCataloguePart02,
  ...fcaMonthly2026Articles,
  ...globalMonthly2026Articles,
  ...blogCataloguePart03,
  ...blogCataloguePart04,
  ...blogCataloguePart05,
  ...blogCataloguePart06,
  ...blogCataloguePart07,
  ...blogCataloguePart08,
  {
    id: "ai-board-guide-aml-controls",
    slug: "board-guide-aml-controls",
    category: "Board Governance",
    date: "13 November 2026",
    dateISO: "2026-11-13",
    status: "published",
    generatedBy: "ai",
    title: "Board Guide to AML Controls: Lessons From Recent Fines",
    seoTitle: "AML Controls: A Board Guide With Real Fines",
    excerpt: "UBS, American Express and Coinbase Europe show where anti-money laundering controls fail: the data, the testing and the follow-up. The cases, and what a board should ask.",
    content: "A firm can have an approved anti-money laundering (AML) policy, a monitoring system and a compliance team, and still be fined. In most of the cases below the control existed. It did not do the job it was there to do.\n\nThe decisions come from the United States, Ireland, Germany, Italy, Hong Kong and the United Arab Emirates. Read together, they give a board a short list of things to check.\n\n## Monitoring that did not see the money\n\nUBS Financial Services is the largest monitoring case here. On 31 July 2026 FINRA fined the firm USD 20 million. Between January 2019 and June 2023 it had not reasonably monitored more than 60,000 foreign currency wires worth over 10 billion US dollars. The firm had already settled over similar failings in 2018. The new tool it brought in after that settlement missed about a third of the wires in some retail accounts, because of an incomplete data file and a change of labels.\n\nFinCEN, the US Treasury's financial crime unit, imposed its own penalty of USD 125 million over related failings, and gave credit for what the firm was paying to other agencies.\n\nCoinbase Europe had a similar gap. The Central Bank of Ireland fined it EUR 21,464,734 in November 2025 after faults left more than 30 million transactions without full monitoring over twelve months. Checking them again took almost three years and led to 2,708 suspicious transaction reports. The monitoring was run by a sister company in the United States, but the Irish firm stayed responsible for it.\n\nSettings can fail as badly as data. FINRA fined RBC Capital Markets USD 275,000 because three new monitoring rules were set in a way that missed many of the payments they were written to catch. They stayed in place for years.\n\n## Testing that looked in the wrong place\n\nAmerican Express National Bank is the clearest warning. On 8 October 2026 the Office of the Comptroller of the Currency (OCC) issued a cease-and-desist order and a USD 350 million penalty. It found that the bank's risk assessment concentrated on a small deposit business and not enough on its much larger card business. Independent testing was not effective for the risks the bank ran. From about June 2014 to May 2025 the bank processed around 13 billion US dollars of suspected trade-based money laundering. The bank neither admitted nor denied the findings.\n\nSmaller firms show the same pattern:\n\n- **Prime Number Capital, USD 335,000.** It ran independent tests in 2022, 2023 and 2024, but they did not address the risks of its business, including accounts opened for customers referred by companies listing their shares. The fine also covered record-keeping and filing failures.\n- **Brentwood Capital Advisors, USD 45,000.** It ran no independent testing between 2018 and 2023, and did not identify and verify the owners behind at least 15 corporate customers.\n- **MCAP, USD 15,000.** It did no independent testing in 2021 or 2022.\n\n## Alerts nobody worked through\n\nMoors & Cabot was fined USD 125,000 in August 2026, partly for a separate failure to give customers a required document. Many of its alerts were left open for more than a month. Once somebody picked them up, most were closed in a matter of seconds.\n\nIn Germany, BaFin fined Volksbank Düsseldorf Neuss EUR 210,000. The bank had outsourced its money laundering officer to a provider that served several clients. Customer relationships were not continuously monitored, and suspicion reports were late or never made. BaFin's notice says final responsibility always stays with the bank.\n\nThe Bank of Italy fined Banco di Credito Paolo Azzoaglio EUR 80,000, Cherry Bank EUR 100,000 and Banca Popolare Pugliese EUR 130,000 in 2026. All three decisions cite weaknesses in customer checks and in reporting suspicions.\n\n## When it costs a licence or a career\n\nA fine is not the upper limit. The Central Bank of the UAE revoked Omda Exchange's licence in December 2025, struck it off the register and imposed a sanction of AED 10 million. In Hong Kong the Securities and Futures Commission (SFC) fined Zheng Da International Financial Holding HKD 7 million in September 2026. It also suspended the firm's responsible officer, Zhong Hao, for seven months.\n\n## Questions a board should ask\n\n- Which payments, products and accounts does the monitoring system not see? Ask for the list, not an assurance.\n- When did somebody last check that the data going into the system was complete?\n- What did the last independent test cover, and which main business line did it leave out?\n- How many alerts are open, how old is the oldest, and how long does a reviewer spend on each one?\n- Where monitoring or the reporting officer's role is outsourced, who inside the firm checks the work?\n- Which weakness has been raised before, and why is it still open?\n\n## Key Takeaways\n\n- Check the data before the dashboard. UBS relied on a monitoring tool that was working from an incomplete file.\n- Test the business the firm really runs. The OCC criticised a risk assessment built around American Express National Bank's smaller activity.\n- Measure how alerts are closed, not only how many. Seconds per alert is a warning sign.\n- Outsourcing moves the work, not the responsibility. Coinbase Europe and Volksbank Düsseldorf Neuss had both outsourced key anti-money laundering work, and both were fined.\n- Treat a repeat finding as urgent. UBS had settled over similar failings less than eight years earlier.\n\n## About the Data\n\nThis article draws on 15 official records from 8 regulators: the Bank of Italy, BaFin, the Central Bank of Ireland, the Central Bank of the UAE, FinCEN, FINRA, the OCC and the SFC. They are dated 6 November 2025 to 8 October 2026. All of them carry a confirmed penalty amount. The cases were chosen because they fit the subject, so this is not a full list of what these regulators did.",
    keywords: ["AML controls","board oversight","transaction monitoring","independent AML testing","FINRA AML fines","BaFin money laundering fines","outsourced MLRO"],
    readTime: "5 min read",
    articleType: "evidence-brief",
    updatedAt: "2026-12-29",
    dateModified: "2026-12-29T17:55:00.000Z",
    revisionManifest: {"version":1,"slug":"board-guide-aml-controls","revisedAt":"2026-12-29T17:55:00.000Z","operatorRecord":{"identity":"root-primary-qa","completedAt":"2026-12-29T17:55:00.000Z","result":"passed"},"previousContentHash":"36dd3d9e18ee58133330919e174f4ccb49868a8b462326b8e0876d498c7517bf","contentHash":"65c7d4af36592aef47a30d45669b624e9936518893916efdf7fdbe8f8fe80ea4","sourceContractHash":"54f2a6c082cd591ec64a05e46c5b081c6ec809b9a893a19a48836688ce5b157f","sourceRecordIds":["03541267-9ca2-46cb-9283-ae54c716a2b5","08c83b79-5573-45ef-946b-4e7e20a04341","316bd10c-3b09-4df7-87be-5f32e43a5f4d","349cf08e-66ba-4544-9963-d873e0d1ff54","437936ff-ab0e-494a-9bd1-1d5312ee5846","4cd1bf16-7d06-4bf9-8fbf-14d8a3ef6ded","55feb1be-ce10-4ece-a53e-62c9150ae385","64f14097-f9a3-45df-a92f-0b90e08b840f","7528a08c-8600-4611-9ed2-60cffeaf1a55","a736dbf3-9720-423c-985d-b73892f40dab","ad94ca3f-9b6d-40bb-95af-322527cbf9e3","b6246180-1ec5-4ca6-b21c-cc43c1377e04","cd9b073d-b271-4b5a-bc34-9c4fbfc6a706","db4dca30-cb65-4e72-bbd0-a2bacc045081","f310d0bf-b8b9-4f5f-a088-4e44bb29cdae"],"approvalManifestSha256":"86e4fe6dc6eca6263488f04513dc18ab17471c76fb59663cf2f8bcf5308c20c1","checks":[{"id":"word_count","passed":true},{"id":"section_structure","passed":true},{"id":"takeaway_structure","passed":true},{"id":"data_accuracy","passed":true},{"id":"amount_accuracy","passed":true},{"id":"no_truncation","passed":true},{"id":"no_duplicates","passed":true},{"id":"no_hallucinated_firms","passed":true},{"id":"no_internal_record_ids","passed":true},{"id":"title_quality","passed":true},{"id":"house_style","passed":true},{"id":"data_usage","passed":true},{"id":"specificity","passed":true},{"id":"keyword_count","passed":true},{"id":"editorial_tone","passed":true},{"id":"readability","passed":true},{"id":"article_evidence_contract","passed":true},{"id":"grounded_cyber_topic","passed":true}],"sources":[{"id":"4cd1bf16-7d06-4bf9-8fbf-14d8a3ef6ded","regulator":"FINRA","url":"https://data-portal.finra.org/fda_documents/2021069426901%20UBS%20Financial%20Services%20Inc.%20CRD%208174%20AWC%20vrp.pdf","name":"UBS Financial Services","date":"2026-07-31","amount":20000000,"currency":"USD","record":"UBS Financial Services Inc."},{"id":"7528a08c-8600-4611-9ed2-60cffeaf1a55","regulator":"FINCEN","url":"https://www.fincen.gov/system/files/2026-07/UBS-Consent-Order.pdf","name":"UBS Financial Services","date":"2026-08-03","amount":125000000,"currency":"USD","record":"UBS Financial Services Inc."},{"id":"316bd10c-3b09-4df7-87be-5f32e43a5f4d","regulator":"CBI","url":"https://www.centralbank.ie/docs/default-source/news-and-media/legal-notices/settlement-agreements/settlement-notice-coinbase-europe-limited-(sanctions-confirmed-by-the-high-court).pdf?sfvrsn=ac2e6f1a_8","name":"Coinbase Europe","date":"2025-11-06","amount":21464734,"currency":"EUR","record":"Coinbase Europe Limited"},{"id":"08c83b79-5573-45ef-946b-4e7e20a04341","regulator":"FINRA","url":"https://data-portal.finra.org/fda_documents/2022075967301%20RBC%20Capital%20Markets%20LLC%20CRD%2031194%20AWC%20lp%20.pdf","name":"RBC Capital Markets","date":"2026-07-28","amount":275000,"currency":"USD","record":"RBC Capital Markets; LLC"},{"id":"a736dbf3-9720-423c-985d-b73892f40dab","regulator":"OCC","url":"https://occ.gov/static/enforcement-actions/eaAA-ENF-2026-47.pdf","name":"American Express National Bank","date":"2026-10-08","amount":350000000,"currency":"USD","record":"American Express National Bank"},{"id":"349cf08e-66ba-4544-9963-d873e0d1ff54","regulator":"FINRA","url":"https://data-portal.finra.org/fda_documents/2023076995501%20Prime%20Number%20Capital%2C%20LLC%20CRD%20297029%20AWC%20ks.pdf","name":"Prime Number Capital","date":"2026-06-10","amount":335000,"currency":"USD","record":"Prime Number Capital; LLC"},{"id":"b6246180-1ec5-4ca6-b21c-cc43c1377e04","regulator":"FINRA","url":"https://data-portal.finra.org/fda_documents/2023077012601%20Brentwood%20Capital%20Advisors%20LLC%20CRD%20118712%20AWC%20lp.pdf","name":"Brentwood Capital Advisors","date":"2026-04-14","amount":45000,"currency":"USD","record":"Brentwood Capital Advisors LLC"},{"id":"03541267-9ca2-46cb-9283-ae54c716a2b5","regulator":"FINRA","url":"https://www.finra.org/sites/default/files/fda_documents/2023077010801%20MCAP%20LLC%20CRD%20139515%20AWC%20ks.pdf","name":"MCAP","date":"2026-04-09","amount":15000,"currency":"USD","record":"MCAP LLC"},{"id":"f310d0bf-b8b9-4f5f-a088-4e44bb29cdae","regulator":"FINRA","url":"https://data-portal.finra.org/fda_documents/2022073341601%20Moors%20%26%20Cabot%2C%20Inc.%20CRD%20594%20AWC%20vrp.pdf","name":"Moors & Cabot","date":"2026-08-24","amount":125000,"currency":"USD","record":"Moors & Cabot; Inc."},{"id":"55feb1be-ce10-4ece-a53e-62c9150ae385","regulator":"BaFin","url":"https://www.bafin.de/SharedDocs/Veroeffentlichungen/DE/Massnahmen/60b_KWG_84_WpIG_und_57_GwG/meldung_2026_09_17_volksbank_duesseldorf_neuss_eg.html","name":"Volksbank Düsseldorf Neuss","date":"2026-09-17","amount":210000,"currency":"EUR","record":"Volksbank Düsseldorf Neuss eG"},{"id":"ad94ca3f-9b6d-40bb-95af-322527cbf9e3","regulator":"BDI","url":"https://www.bancaditalia.it/compiti/vigilanza/provvedimenti-sanzionatori/documenti/2026/Banco_di_Credito_Paolo_Azzoaglio_Spa_provv_281_del_29_09_2026_AML.pdf","name":"Banco di Credito Paolo Azzoaglio","date":"2026-09-29","amount":80000,"currency":"EUR","record":"Banco di Credito Paolo Azzoaglio Spa"},{"id":"437936ff-ab0e-494a-9bd1-1d5312ee5846","regulator":"BDI","url":"https://www.bancaditalia.it/compiti/vigilanza/provvedimenti-sanzionatori/documenti/2026/Cherry_Bank_Spa_provv_112_del_21_04_2026_AML.pdf","name":"Cherry Bank","date":"2026-04-21","amount":100000,"currency":"EUR","record":"Cherry Bank Spa"},{"id":"64f14097-f9a3-45df-a92f-0b90e08b840f","regulator":"BDI","url":"https://www.bancaditalia.it/compiti/vigilanza/provvedimenti-sanzionatori/documenti/2026/Banca_Popolare_Pugliese_Scpa_provv_28_del_03_02_2026_AML.pdf","name":"Banca Popolare Pugliese","date":"2026-02-03","amount":130000,"currency":"EUR","record":"Banca Popolare Pugliese Scpa"},{"id":"cd9b073d-b271-4b5a-bc34-9c4fbfc6a706","regulator":"CBUAE","url":"https://www.centralbank.ae/en/news-and-publications/news-and-insights/press-release/cbuae-revokes-the-licence-of-omda-exchange-and-imposes-a-financial-sanction-of-aed-10-million/","name":"Omda Exchange","date":"2025-12-23","amount":10000000,"currency":"AED","record":"Omda Exchange"},{"id":"db4dca30-cb65-4e72-bbd0-a2bacc045081","regulator":"SFC","url":"https://apps.sfc.hk/edistributionWeb/gateway/EN/news-and-announcements/news/doc?refNo=26PR158","name":"Zheng Da International Financial Holding","date":"2026-09-29","amount":7000000,"currency":"HKD","record":"Zheng Da International Financial Holding Limited"}],"publicationHistory":[{"dateISO":"2026-11-13","publishedAt":"2026-11-13T03:12:32.402Z","publishedBy":"publisher-agent","liveUrl":"https://regactions.com/blog/board-guide-aml-controls","originalContentHash":"36dd3d9e18ee58133330919e174f4ccb49868a8b462326b8e0876d498c7517bf","originalArtifactSha256":"5f479b025c1627b7a380265a50d45702e3f7e4a0f9150a7338400f8d2a022496"}]}
  }
];

export const blogArticles: BlogArticleMeta[] = baseBlogArticles.map(
  (article) => ({
    ...article,
    ...blogArticleEditorialUpgrades[article.slug],
  }),
);


function estimateReadTime(article: YearlyArticleSource): string {
  const words = [
    article.executiveSummary,
    ...(article.extraSections ?? []).map((section) => section.text),
    article.regulatoryContext,
    ...article.keyEnforcementThemes,
    article.professionalInsight,
    article.lookingAhead,
  ].join(" ").trim().split(/\s+/).filter(Boolean).length;
  return `${Math.max(4, Math.ceil(words / 200))} min read`;
}

export const yearlyArticles: YearlyArticleMeta[] = yearlyArticleData.map(
  (article) => ({
    ...article,
    id: `fca-fines-${article.year}-annual-review`,
    articleType: "yearly",
    content: "",
    category: "Annual Analysis",
    readTime: estimateReadTime(article),
    // The day each review went live, not the end of the year it covers.
    date: new Date(`${article.dateISO ?? "2026-01-18"}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }),
    dateISO: article.dateISO ?? "2026-01-18",
  }),
);

const regulatorBlogSlugs = new Set(regulatorBlogs.map((article) => article.slug));
const CANONICAL_STANDARD_REGULATOR_GUIDE_SLUGS = new Set(
  ["fca-fines-enforcement-guide"].filter((slug) =>
    blogArticles.some((article) => article.slug === slug),
  ),
);

// Merge regulator blogs with main blog articles, keeping one canonical source for
// regulator guide slugs that exist in both datasets.
export const allBlogArticles: BlogArticleMeta[] = [
  ...blogArticles.filter(
    (article) =>
      !regulatorBlogSlugs.has(article.slug) ||
      CANONICAL_STANDARD_REGULATOR_GUIDE_SLUGS.has(article.slug),
  ),
  ...regulatorBlogs.filter(
    (article) => !CANONICAL_STANDARD_REGULATOR_GUIDE_SLUGS.has(article.slug),
  ),
];

export function getPublishedBlogArticles(todayISO?: string): BlogArticleMeta[] {
  return allBlogArticles.filter((article) => isPublished(article, todayISO));
}

/** Public editorial surfaces must never promote scheduled or draft material.
 * Legacy entries without a status remain public for backwards compatibility;
 * explicit publication is required once a status is present. */
export function isPubliclyPublished(article: BlogArticleMeta): boolean {
  if (article.status === "scheduled" || article.status === "draft") return false;
  return isPublished(article);
}

export function getPublicBlogArticles(): BlogArticleMeta[] {
  return allBlogArticles.filter(isPubliclyPublished);
}

export function getPublishedYearlyArticles(
  todayISO?: string,
): YearlyArticleMeta[] {
  return yearlyArticles.filter((article) => isPublished(article, todayISO));
}

export function getPublicYearlyArticles(): YearlyArticleMeta[] {
  return yearlyArticles.filter(isPubliclyPublished);
}

export function getPublishedAllArticles(
  todayISO?: string,
): BlogArticleMeta[] {
  return [
    ...getPublishedBlogArticles(todayISO),
    ...getPublishedYearlyArticles(todayISO),
  ];
}

// Helper: get all articles (blog + yearly) for sitemap/prerender
export function getAllArticleSlugs(): {
  slug: string;
  dateISO: string;
  type: "blog" | "yearly";
}[] {
  const blog = getPublishedBlogArticles().map((a) => ({
    slug: a.slug,
    dateISO: a.dateISO,
    type: "blog" as const,
  }));
  const yearly = getPublishedYearlyArticles().map((a) => ({
    slug: a.slug,
    dateISO: a.dateISO,
    type: "yearly" as const,
  }));
  return [...blog, ...yearly];
}

/** Article facts, filters and links behind the Analysis page (/blog). */
import { getPublicBlogArticles, getPublicYearlyArticles, type BlogArticleMeta } from "../data/blogArticles.js";
import { countryStudyFor, isCaseStudy } from "../data/articleTemplates.js";
import { REGULATOR_COVERAGE } from "../data/regulatorCoverage.js";
import { searchResearchArticles, type ResearchMatchKind } from "../data/researchSearch.js";
import { coveredMonth, guideCode } from "../components/research/articleSeries.js";

export type BlogArticle = BlogArticleMeta;
export type SortMode = "latest" | "oldest";
export type ViewMode = "grid" | "list";

export interface TopicPathway {
  title: string;
  description: string;
  links: Array<{ label: string; description: string; to?: string; href?: string }>;
}

export const blogArticles: BlogArticle[] = getPublicBlogArticles();
export const yearlyArticlesMeta = getPublicYearlyArticles();
export const ITEMS_PER_PAGE = 12;
export const ALL_VALUE = "all";

/** Newest first. Monthly notes published on one day run from the latest month covered. */
export const byNewestArticle = (left: BlogArticle, right: BlogArticle): number =>
  right.dateISO.slice(0, 10).localeCompare(left.dateISO.slice(0, 10))
  || (coveredMonth(right.slug) ?? "").localeCompare(coveredMonth(left.slug) ?? "")
  || left.title.localeCompare(right.title);

export const byOldestArticle = (left: BlogArticle, right: BlogArticle): number => byNewestArticle(right, left);

export type ArticleTypeKey = "monthly" | "case" | "country" | "guide" | "study" | "explainer" | "analysis";
export const TYPE_LABELS: Record<ArticleTypeKey, string> = {
  monthly: "Monthly fines review",
  case: "Enforcement case study",
  country: "Country risk analysis",
  guide: "Regulator guide",
  study: "Data study",
  explainer: "Explainer",
  analysis: "Analysis",
};

const EXPLAINERS = new Set(["Database Guide", "Regulatory Guide", "SM&CR"]);

export function articleType(article: BlogArticle): ArticleTypeKey {
  if (isCaseStudy(article.slug)) return "case";
  if (countryStudyFor(article.slug)) return "country";
  if (guideCode(article.slug)) return "guide";
  if (article.category === "Data Studies") return "study";
  if (coveredMonth(article.slug) || /^enforcement-(weekly|spotlight)-/.test(article.slug)) return "monthly";
  if (EXPLAINERS.has(article.category)) return "explainer";
  return "analysis";
}

export type TopicKey = "enforcement" | "crime" | "governance" | "penalties" | "country";
export const TOPICS: ReadonlyArray<{ key: TopicKey; label: string }> = [
  { key: "enforcement", label: "Enforcement" },
  { key: "crime", label: "AML and financial crime" },
  { key: "governance", label: "Governance and controls" },
  { key: "penalties", label: "Financial penalties" },
  { key: "country", label: "Country risk" },
];

/** Each article sits in one topic, so the counts add up. Read from its address. */
export function topicOf(article: BlogArticle): TopicKey {
  const { slug } = article;
  if (guideCode(slug) || countryStudyFor(slug) || /-vs-/.test(slug)) return "country";
  if (/aml|money-laundering|sanctions|kyc|payments|financial-crime/.test(slug)) return "crime";
  if (/board|consumer|wealth|individuals|senior-managers|conduct|cyber|dora/.test(slug)) return "governance";
  if (/^fca-fines-|biggest|trends|database/.test(slug)) return "penalties";
  return "enforcement";
}

/** The small label above a headline. */
export function kickerFor(article: BlogArticle): string {
  const type = articleType(article);
  if (type === "guide" || type === "case" || type === "country") return TYPE_LABELS[type];
  return TOPICS.find((topic) => topic.key === topicOf(article))!.label;
}

export const REGULATOR_FILTERS = ["FCA", "SEC", "BaFin", "AMF", "SFC", "FinCEN", "OFSI", "OFAC", "ESMA", "MAS", "PRA", "Bank of England"];

const corpus = (article: BlogArticle) => [article.title, article.excerpt, article.category, article.slug, article.keywords.join(" ")].join(" ").toLowerCase();

/** Whole words only: "sector" is not the SEC. */
const mentions = (text: string, name: string) => new RegExp(`(^|[^a-z])${name.toLowerCase()}([^a-z]|$)`).test(text);

export function detectRegulators(article: BlogArticle): string[] {
  const text = corpus(article);
  const found = REGULATOR_FILTERS.filter((regulator) => mentions(text, regulator));
  const guide = guideCode(article.slug);
  if (guide && !found.includes(guide)) found.push(guide);
  return found;
}

const counted = <T extends string>(values: T[]) => values.reduce((map, value) => map.set(value, (map.get(value) ?? 0) + 1), new Map<T, number>());

export function regulatorOptions(articles: BlogArticle[]) {
  return [...counted(articles.flatMap(detectRegulators))]
    .map(([value, count]) => ({ value, count, label: REGULATOR_COVERAGE[value] ? `${value}, ${REGULATOR_COVERAGE[value].country}` : value }))
    .sort((left, right) => left.value.localeCompare(right.value));
}

export function typeOptions(articles: BlogArticle[]) {
  const counts = counted(articles.map(articleType));
  return (Object.keys(TYPE_LABELS) as ArticleTypeKey[])
    .filter((value) => counts.has(value))
    .map((value) => ({ value, count: counts.get(value) ?? 0, label: TYPE_LABELS[value] }));
}

export interface ArticleFilters {
  q: string;
  month: string;
  year: string;
  category: string;
  regulator: string;
  type: string;
  topic: string;
  sort: SortMode;
  /** Slugs kept on this device, or null when not filtering by them. */
  saved: string[] | null;
}

/** Older links used these type names. */
const OLD_TYPES: Record<string, ArticleTypeKey[]> = {
  Guides: ["guide", "explainer"],
  Articles: ["monthly", "study", "analysis", "explainer"],
};

export function filterArticles(articles: BlogArticle[], filters: ArticleFilters) {
  const hits = filters.q ? searchResearchArticles(articles, filters.q) : [];
  const hitById = new Map(hits.map((hit) => [hit.article.id, hit]));
  const set = (value: string) => value !== ALL_VALUE && value !== "";
  const list = articles.filter((article) => {
    if (filters.q && !hitById.has(article.id)) return false;
    if (set(filters.month) && !article.dateISO.startsWith(filters.month)) return false;
    if (set(filters.year) && !article.dateISO.startsWith(filters.year)) return false;
    if (set(filters.category) && article.category !== filters.category) return false;
    if (set(filters.regulator) && !detectRegulators(article).includes(filters.regulator)) return false;
    if (set(filters.topic) && topicOf(article) !== filters.topic) return false;
    if (set(filters.type) && !(OLD_TYPES[filters.type] ?? [filters.type]).includes(articleType(article))) return false;
    if (filters.saved && !filters.saved.includes(article.slug)) return false;
    return true;
  });
  list.sort((left, right) => {
    const a = hitById.get(left.id);
    const b = hitById.get(right.id);
    if (a && b) {
      if (a.kind !== b.kind) return a.kind === "focused" ? -1 : 1;
      if (a.score !== b.score) return b.score - a.score;
    }
    return filters.sort === "oldest" ? byOldestArticle(left, right) : byNewestArticle(left, right);
  });
  const kinds = new Map<string, ResearchMatchKind>(hits.map((hit) => [hit.article.id, hit.kind]));
  return { list, kinds };
}

export const TOPIC_PATHWAYS: TopicPathway[] = [
  {
    title: "FCA fines and enforcement",
    description:
      "Monthly reviews, every FCA action on our record and links to the official notices.",
    links: [
      {
        label: "All FCA fines in 2026",
        description: "See this year's fines and reviews together.",
        to: "/topics/fca-fines-2026",
      },
      {
        label: "FCA profile",
        description: "See the FCA's record, trends and largest fines.",
        to: "/regulators/fca",
      },
      {
        label: "FCA fines November 2026",
        description: "Read the latest monthly FCA fines analysis.",
        to: "/blog/fca-fines-november-2026",
      },
    ],
  },
  {
    title: "AML and financial crime controls",
    description:
      "Money laundering, sanctions and payments cases, and the controls that failed.",
    links: [
      {
        label: "AML enforcement",
        description: "See AML cases and articles together.",
        to: "/topics/aml-enforcement",
      },
      {
        label: "FCA fines on banks",
        description: "See every FCA fine on a bank in one list.",
        to: "/blog/fca-fines-banks-complete-list",
      },
      {
        label: "FCA AML fines",
        description: "See the FCA's fines for weak AML controls.",
        to: "/blog/fca-aml-fines-anti-money-laundering",
      },
    ],
  },
  {
    title: "Consumer Duty and accountability",
    description:
      "How regulators act on poor customer outcomes, and when they fine individuals.",
    links: [
      {
        label: "Consumer Duty cases",
        description: "See cases about customer outcomes.",
        to: "/topics/consumer-duty-enforcement",
      },
      {
        label: "Consumer Duty three years in",
        description: "What has and has not been enforced so far.",
        to: "/blog/consumer-duty-three-years-enforcement",
      },
      {
        label: "Wealth managers and Consumer Duty",
        description: "Where advice and suitability problems show up.",
        to: "/blog/wealth-managers-consumer-duty-enforcement",
      },
      {
        label: "Individual accountability",
        description: "Personal fines, bans and the Senior Managers Regime.",
        to: "/blog/fca-fines-individuals-personal-accountability",
      },
    ],
  },
  {
    title: "Market abuse and disclosure",
    description:
      "Insider dealing, late disclosure and weak surveillance, across regulators.",
    links: [
      {
        label: "Market abuse cases",
        description: "See market abuse cases and articles together.",
        to: "/topics/market-abuse-enforcement",
      },
      {
        label: "FCA fines March 2026",
        description: "Market disclosure and controls, led by John Wood Group.",
        to: "/blog/fca-fines-march-2026",
      },
      {
        label: "Search market abuse",
        description: "Find insider trading and manipulation records.",
        to: "/search?q=market%20abuse",
      },
    ],
  },
  {
    title: "For boards",
    description:
      "Turn what regulators did into questions and papers for your board.",
    links: [
      {
        label: "Governance cases",
        description: "See governance cases and board guides.",
        to: "/topics/board-reporting-governance",
      },
      {
        label: "Create board pack",
        description: "Build a board pack from the enforcement record.",
        to: "/board-pack",
      },
      {
        label: "Senior managers and FCA fines",
        description: "Read how the Senior Managers Regime features in fines.",
        to: "/blog/senior-managers-regime-fca-fines",
      },
      {
        label: "MEMA compliance support",
        description: "Speak to a compliance consultant.",
        href: "https://memaconsultants.com",
      },
    ],
  },
];

/** Lists, filters and saved-page data behind the research page. */
import {
  AlertTriangle,
  BookOpen,
  Building2,
  Landmark,
  PoundSterling,
  Scale,
  Shield,
  TrendingUp,
  Users,
} from "lucide-react";
import { getPublicBlogArticles, getPublicYearlyArticles, type BlogArticleMeta } from "../data/blogArticles.js";
import { LIVE_REGULATOR_NAV_ITEMS } from "../data/regulatorCoverage.js";

export interface BlogArticle extends BlogArticleMeta {
  icon: React.ReactNode;
}

export type SortMode = "latest" | "oldest";
export type ViewMode = "grid" | "list";

export interface TopicPathwayLink {
  label: string;
  description: string;
  to?: string;
  href?: string;
}

export interface TopicPathway {
  title: string;
  description: string;
  icon: React.ReactNode;
  links: TopicPathwayLink[];
}

export interface FilterOption {
  label: string;
  value: string;
  count: number;
}

export const LIVE_REGULATOR_COUNT = LIVE_REGULATOR_NAV_ITEMS.length;
export const blogArticlesMeta = getPublicBlogArticles();
export const yearlyArticlesMeta = getPublicYearlyArticles();

export const iconMap: Record<string, React.ReactNode> = {
  "largest-fca-fines-history": <Scale className="blog-card-icon" />,
  "fca-fines-2025": <PoundSterling className="blog-card-icon" />,
  "fca-fines-database-guide": <BookOpen className="blog-card-icon" />,
  "fca-aml-fines": <AlertTriangle className="blog-card-icon" />,
  "fca-fines-banks": <Building2 className="blog-card-icon" />,
  "fca-enforcement-trends": <TrendingUp className="blog-card-icon" />,
  "fca-final-notices": <Landmark className="blog-card-icon" />,
  "senior-managers-regime-fines": <Users className="blog-card-icon" />,
  "fca-fines-january-2026": <Scale className="blog-card-icon" />,
  "fca-enforcement-outlook-february-2026": (
    <TrendingUp className="blog-card-icon" />
  ),
  "fca-fines-february-2026": <PoundSterling className="blog-card-icon" />,
  "fca-fines-individuals": <Users className="blog-card-icon" />,
  "fca-fines-march-2026": <PoundSterling className="blog-card-icon" />,
  "fca-fines-april-2026": <Scale className="blog-card-icon" />,
  "dora-enforcement-18-months": <Shield className="blog-card-icon" />,
  "payments-firms-fca-aml-enforcement": <Building2 className="blog-card-icon" />,
  "fca-vs-sec-enforcement-differences": <Scale className="blog-card-icon" />,
  "fca-fines-may-2026": <PoundSterling className="blog-card-icon" />,
  "consumer-duty-three-years-enforcement": <Users className="blog-card-icon" />,
  "wealth-managers-consumer-duty-enforcement": (
    <Landmark className="blog-card-icon" />
  ),
  "sanctions-enforcement-ofsi-ofac-eu": (
    <AlertTriangle className="blog-card-icon" />
  ),
  "crypto-firms-global-enforcement-mica-fca-mas": (
    <Scale className="blog-card-icon" />
  ),
  "bafin-vs-fca-uk-german-firms": <Scale className="blog-card-icon" />,
  "biggest-fine-h1-2026-forensic": <Scale className="blog-card-icon" />,
  "h1-2026-enforcement-halftime": <TrendingUp className="blog-card-icon" />,
  "fca-fines-june-2026": <PoundSterling className="blog-card-icon" />,
  "fca-fines-july-2026": <PoundSterling className="blog-card-icon" />,
  "fca-fines-august-2026": <PoundSterling className="blog-card-icon" />,
  "fca-fines-september-2026": <PoundSterling className="blog-card-icon" />,
  "fca-fines-november-2026": <PoundSterling className="blog-card-icon" />,
  "fca-fines-october-2026": <PoundSterling className="blog-card-icon" />,
  "fca-fines-insurance": <Shield className="blog-card-icon" />,
  "fca-enforcement-guide": <Landmark className="blog-card-icon" />,
  "bafin-enforcement-guide": <Landmark className="blog-card-icon" />,
  "amf-enforcement-guide": <Landmark className="blog-card-icon" />,
  "cnmv-enforcement-guide": <Landmark className="blog-card-icon" />,
  "cbi-enforcement-guide": <Landmark className="blog-card-icon" />,
  "sfc-enforcement-guide": <Landmark className="blog-card-icon" />,
  "afm-enforcement-guide": <Landmark className="blog-card-icon" />,
  "dnb-enforcement-guide": <Landmark className="blog-card-icon" />,
  "esma-enforcement-guide": <Landmark className="blog-card-icon" />,
  "cvm-enforcement-guide": <Landmark className="blog-card-icon" />,
  "fdic-enforcement-guide": <Landmark className="blog-card-icon" />,
  "frb-enforcement-guide": <Landmark className="blog-card-icon" />,
  "cnbv-enforcement-guide": <Landmark className="blog-card-icon" />,
  "cmf-enforcement-guide": <Landmark className="blog-card-icon" />,
  "finma-enforcement-guide": <Landmark className="blog-card-icon" />,
  "sesc-enforcement-guide": <Landmark className="blog-card-icon" />,
  "twfsc-enforcement-guide": <Landmark className="blog-card-icon" />,
  "hkma-enforcement-guide": <Landmark className="blog-card-icon" />,
  "asic-enforcement-guide": <Landmark className="blog-card-icon" />,
  "mas-enforcement-guide": <Landmark className="blog-card-icon" />,
  "occ-enforcement-guide": <Landmark className="blog-card-icon" />,
  "fsca-enforcement-guide": <Landmark className="blog-card-icon" />,
  "fmanz-enforcement-guide": <Landmark className="blog-card-icon" />,
  "csrc-enforcement-guide": <Landmark className="blog-card-icon" />,
  "cmasa-enforcement-guide": <Landmark className="blog-card-icon" />,
};

export const blogArticles: BlogArticle[] = blogArticlesMeta.map((article) => ({
  ...article,
  icon: iconMap[article.id] || <Scale className="blog-card-icon" />,
}));

export const REGULATOR_FILTERS = [
  "FCA",
  "SEC",
  "BaFin",
  "AMF",
  "SFC",
  "FinCEN",
  "OFSI",
  "OFAC",
  "ESMA",
  "MAS",
  "PRA",
  "Bank of England",
];

/** The two newest months with an article, so these never go out of date. */
export const RECENT_MONTHS = [...new Set(blogArticlesMeta.map((article) => article.dateISO.slice(0, 7)))]
  .sort()
  .reverse()
  .slice(0, 2)
  .map((value) => ({
    value,
    label: new Date(`${value}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }),
    count: blogArticlesMeta.filter((article) => article.dateISO.startsWith(value)).length,
  }));

export const QUICK_FILTERS: Array<{
  label: string;
  updates: Record<string, string | null>;
}> = [
  { label: "All", updates: { q: null, month: null, category: null } },
  ...RECENT_MONTHS.map((month) => ({ label: month.label, updates: { month: month.value, q: null } })),
  {
    label: "FCA Fines 2026",
    updates: { category: "FCA Fines 2026", q: null },
  },
  { label: "Consumer Duty", updates: { q: "consumer duty", month: null } },
  { label: "Payments/AML", updates: { q: "payments aml", month: null } },
  { label: "Cross-regulator", updates: { q: "vs enforcement", month: null } },
];

export const TRENDING_TOPICS = [
  { label: "Individual Accountability", terms: ["individual", "smcr", "senior manager"] },
  { label: "Consumer Duty", terms: ["consumer duty", "fair value"] },
  { label: "Payments & AML", terms: ["payments", "aml", "anti-money"] },
  { label: "Market Abuse", terms: ["market abuse", "insider", "manipulation"] },
  { label: "Governance & Culture", terms: ["governance", "culture", "board"] },
];

export const TOPIC_PATHWAYS: TopicPathway[] = [
  {
    title: "FCA fines and enforcement",
    description:
      "Move from monthly FCA commentary into the live regulator hub and source-backed enforcement records.",
    icon: <Scale className="insights-pathway-icon" />,
    links: [
      {
        label: "FCA fines 2026 cluster",
        description: "Follow the monthly FCA enforcement pathway.",
        to: "/topics/fca-fines-2026",
      },
      {
        label: "FCA regulator hub",
        description: "Open the live FCA data workspace.",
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
      "Connect payments, sanctions, and money-laundering analysis into practical control review material.",
    icon: <AlertTriangle className="insights-pathway-icon" />,
    links: [
      {
        label: "AML enforcement cluster",
        description: "Start with the complete AML pathway.",
        to: "/topics/aml-enforcement",
      },
      {
        label: "FCA fines on banks",
        description: "See every FCA fine on a bank in one list.",
        to: "/blog/fca-fines-banks-complete-list",
      },
      {
        label: "FCA AML fines",
        description: "Review the FCA-specific AML enforcement record.",
        to: "/blog/fca-aml-fines-anti-money-laundering",
      },
    ],
  },
  {
    title: "Consumer Duty and accountability",
    description:
      "Use individual-accountability and Consumer Duty insight to spot governance and conduct-risk signals.",
    icon: <Users className="insights-pathway-icon" />,
    links: [
      {
        label: "Consumer Duty cluster",
        description: "Open the customer-outcomes pathway.",
        to: "/topics/consumer-duty-enforcement",
      },
      {
        label: "Consumer Duty three years in",
        description: "Track how the regime is becoming enforceable.",
        to: "/blog/consumer-duty-three-years-enforcement",
      },
      {
        label: "Wealth managers and Consumer Duty",
        description: "See where advice and suitability risk is emerging.",
        to: "/blog/wealth-managers-consumer-duty-enforcement",
      },
      {
        label: "Individual accountability",
        description: "Review personal fines, bans, and SM&CR themes.",
        to: "/blog/fca-fines-individuals-personal-accountability",
      },
    ],
  },
  {
    title: "Market abuse and disclosure",
    description:
      "Connect insider dealing, disclosure, surveillance, and market integrity analysis across regulators.",
    icon: <TrendingUp className="insights-pathway-icon" />,
    links: [
      {
        label: "Market abuse cluster",
        description: "Open the market integrity pathway.",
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
    title: "Board and advisory workflows",
    description:
      "Turn enforcement themes into board packs, governance reviews, and advisory support for regulated firms.",
    icon: <BookOpen className="insights-pathway-icon" />,
    links: [
      {
        label: "Governance topic cluster",
        description: "Open the board reporting pathway.",
        to: "/topics/board-reporting-governance",
      },
      {
        label: "Create board pack",
        description: "Generate a board-ready enforcement pack.",
        to: "/board-pack",
      },
      {
        label: "Senior managers and FCA fines",
        description: "Read how the Senior Managers Regime features in fines.",
        to: "/blog/senior-managers-regime-fca-fines",
      },
      {
        label: "MEMA compliance support",
        description: "Get implementation support for regulated firms.",
        href: "https://memaconsultants.com",
      },
    ],
  },
];

export const ITEMS_PER_PAGE = 9;
export const ALL_VALUE = "all";

export const byNewestArticle = (left: BlogArticle, right: BlogArticle): number =>
  right.dateISO.localeCompare(left.dateISO) || left.title.localeCompare(right.title);

export const byOldestArticle = (left: BlogArticle, right: BlogArticle): number =>
  left.dateISO.localeCompare(right.dateISO) || left.title.localeCompare(right.title);

export const byNewestMeta = (left: BlogArticleMeta, right: BlogArticleMeta): number =>
  right.dateISO.localeCompare(left.dateISO) || left.title.localeCompare(right.title);

export const normalize = (value: string): string => value.toLowerCase().trim();

export const articleCorpus = (article: BlogArticleMeta): string =>
  normalize(
    [
      article.title,
      article.excerpt,
      article.category,
      article.slug,
      article.keywords.join(" "),
    ].join(" "),
  );

export function inferContentType(article: BlogArticleMeta): string {
  const corpus = articleCorpus(article);
  if (article.articleType === "regulator" || corpus.includes("guide")) return "Guides";
  if (article.category === "Case Study" || corpus.includes("case")) return "Briefings";
  if (article.category.includes("Analysis") || article.category.includes("Benchmark")) {
    return "Articles";
  }
  return "Articles";
}

export function detectRegulators(article: BlogArticleMeta): string[] {
  const corpus = articleCorpus(article);
  return REGULATOR_FILTERS.filter((regulator) =>
    corpus.includes(normalize(regulator)),
  );
}

export function countMatches(
  articles: BlogArticle[],
  predicate: (article: BlogArticle) => boolean,
): number {
  return articles.filter(predicate).length;
}

export function getCategoryOptions(articles: BlogArticle[]): FilterOption[] {
  return Array.from(new Set(articles.map((article) => article.category)))
    .map((category) => ({
      label: category,
      value: category,
      count: countMatches(articles, (article) => article.category === category),
    }))
    .sort((left, right) => right.count - left.count || left.label.localeCompare(right.label))
    .slice(0, 8);
}

export function getYearOptions(articles: BlogArticle[]): FilterOption[] {
  return Array.from(new Set(articles.map((article) => article.dateISO.slice(0, 4))))
    .map((year) => ({
      label: year,
      value: year,
      count: countMatches(articles, (article) => article.dateISO.startsWith(year)),
    }))
    .sort((left, right) => right.value.localeCompare(left.value));
}

export function getRegulatorOptions(articles: BlogArticle[]): FilterOption[] {
  return REGULATOR_FILTERS.map((regulator) => ({
    label: regulator,
    value: regulator,
    count: countMatches(articles, (article) =>
      detectRegulators(article).includes(regulator),
    ),
  }))
    .filter((option) => option.count > 0)
    .sort((left, right) => right.count - left.count || left.label.localeCompare(right.label));
}

export function getTypeOptions(articles: BlogArticle[]): FilterOption[] {
  const types = Array.from(new Set(articles.map(inferContentType)));
  return types
    .map((type) => ({
      label: type,
      value: type,
      count: countMatches(articles, (article) => inferContentType(article) === type),
    }))
    .sort((left, right) => right.count - left.count || left.label.localeCompare(right.label));
}

export function getTopicCounts(articles: BlogArticle[]) {
  return TRENDING_TOPICS.map((topic) => ({
    ...topic,
    count: countMatches(articles, (article) =>
      topic.terms.some((term) => articleCorpus(article).includes(normalize(term))),
    ),
  }));
}

export function formatYearlyCurrency(amount: number): string {
  if (amount >= 1_000_000_000) return `£${(amount / 1_000_000_000).toFixed(2)}bn`;
  if (amount >= 1_000_000) return `£${(amount / 1_000_000).toFixed(0)}m`;
  return `£${(amount / 1_000).toFixed(0)}k`;
}

export function generateItemListSchema() {
  const allArticles = [
    ...[...blogArticlesMeta].sort(byNewestMeta),
    ...[...yearlyArticlesMeta].sort(byNewestMeta),
  ];
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    itemListElement: allArticles.map((article, index) => ({
      "@type": "ListItem",
      position: index + 1,
      url: `https://regactions.com/blog/${article.slug}`,
    })),
  };
}

export function generateBlogListSchema() {
  return {
    "@context": "https://schema.org",
    "@type": "Blog",
    name: "Regulatory Insights",
    description:
      "Expert analysis of global regulator enforcement trends, fines intelligence, and compliance guidance",
    url: "https://regactions.com/blog",
    publisher: {
      "@type": "Organization",
      name: "RegActions",
    },
    blogPost: [...blogArticles].sort(byNewestArticle).map((article) => ({
      "@type": "BlogPosting",
      headline: article.title,
      description: article.excerpt,
      datePublished: article.dateISO,
      url: `https://regactions.com/blog/${article.slug}`,
      author: {
        "@type": "Organization",
        name: "RegActions",
      },
    })),
  };
}

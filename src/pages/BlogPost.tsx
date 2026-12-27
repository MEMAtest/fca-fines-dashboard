import { useParams, useNavigate, Link } from "react-router-dom";
import { useEffect } from "react";
import {
  Calendar,
  Clock,
  ChevronLeft,
  ExternalLink,
  Briefcase,
  BarChart3,
  Search,
} from "lucide-react";
import { useSEO, injectStructuredData } from "../hooks/useSEO.js";
import { REGULATOR_COUNT } from "../constants/site.js";
import { GeneratedArticleCharts } from "../components/GeneratedArticleCharts.js";
import { trackEvent } from "../utils/analytics.js";
import { getPublicBlogArticles, getPublicYearlyArticles } from "../data/blogArticles.js";
import type { BlogArticleMeta, YearlyArticleMeta } from "../data/blogArticles.js";
import { getFaqsForArticle, getFaqsForYearlyArticle, generateFaqSchema } from "../data/faqData.js";
import {
  yearlyFCAData,
  MonthlyFinesChart,
  BreachCategoryChart,
  TopFirmsChart,
  YearOverYearChart,
} from "../components/YearlyArticleCharts.js";
import {
  Top20FinesChart,
  AMLFinesChart,
  AMLTrendChart,
  BankFinesComparisonChart,
  AllYearsEnforcementChart,
  Fines2025MonthlyChart,
  Fines2025BreachChart,
  CumulativeFinesChart,
  Q1_2026_EnforcementChart,
  InsuranceFinesChart,
  InsuranceTrendChart,
  Jan2026EnforcementChart,
  HistoricalJanuaryChart,
  HistoricalFebruaryChart,
  IndividualVsFirmChart,
  TopIndividualFinesChart,
} from "../components/MainArticleCharts.js";
import { RichText, renderMarkdownContent } from "../utils/articleMarkdown.js";
import { ArticleHero, ArticleRecord, ArticleActionPanel, clampToToday, formatRevisionDate, generateArticleSchema } from "./articleParts.js";
import { isStructuredRegulatorArticle, StructuredRegulatorArticlePage } from "./RegulatorGuidePage.js";
import "../styles/blog.css";

const blogArticles = getPublicBlogArticles();
const yearlyArticles = getPublicYearlyArticles();

function EditorialInlineImages({ article }: { article: BlogArticleMeta }) {
  if (article.revisionManifest) return null;
  const images = article.editorialManifest?.images.filter(
    (image) => image.purpose === "inline_illustration" && image.approved,
  ) || [];
  if (images.length === 0) return null;
  return (
    <section className="editorial-inline-images" aria-label="Editorial illustrations">
      {images.map((image) => (
        <figure key={image.id}>
          <img
            src={image.outputPath}
            alt={image.altText}
            width={image.width}
            height={image.height}
            loading="lazy"
          />
          {image.caption && <figcaption>{image.caption}</figcaption>}
        </figure>
      ))}
    </section>
  );
}

function EditorialSources({ article }: { article: BlogArticleMeta }) {
  const revisionSources = article.revisionManifest?.sources;
  const sources = article.revisionManifest
    ? (revisionSources || []).map((source) => ({
        id: source.id,
        title: source.title || `${source.regulator} official notice`,
        publisher: source.regulator,
        url: source.url,
      }))
    : article.editorialManifest?.sources.filter((source) => source.official) || [];
  if (sources.length === 0) return null;
  return (
    <section
      className="regulator-sources-section"
      aria-labelledby="editorial-official-sources"
    >
      <h2 id="editorial-official-sources">
        {article.revisionManifest ? "Official sources cited" : "Official sources reviewed"}
      </h2>
      <p>
        {article.revisionManifest
          ? "Open the official regulator material cited by this revision. RegActions analysis does not replace the official notice."
          : "Open the regulator material used by the editorial and regulatory review gates. RegActions analysis does not replace the official notice."}
      </p>
      <div className="regulator-source-grid">
        {sources.map((source) => (
          <a
            key={source.id}
            className="regulator-source-card"
            href={source.url}
            target="_blank"
            rel="noreferrer"
          >
            <span className="regulator-source-card__label">{source.title}</span>
            <span className="regulator-source-card__description">
              {source.publisher} official material
            </span>
            <span className="regulator-source-card__cta">
              Open source
              <ExternalLink size={14} />
            </span>
          </a>
        ))}
      </div>
    </section>
  );
}

// Helper function to format currency (same as Blog.tsx)
const formatYearlyCurrency = (amount: number): string => {
  if (amount >= 1_000_000_000) {
    return `£${(amount / 1_000_000_000).toFixed(2)}bn`;
  }
  if (amount >= 1_000_000) {
    return `£${(amount / 1_000_000).toFixed(0)}m`;
  }
  return `£${(amount / 1_000).toFixed(0)}k`;
};

// HowTo schema for the database guide article
const HOWTO_SCHEMA = {
  "@context": "https://schema.org",
  "@type": "HowTo",
  name: "How to Search the Global Regulatory Fines Database",
  description:
    `Step-by-step guide to searching and filtering regulatory fines across ${REGULATOR_COUNT} global regulators using RegActions.`,
  step: [
    {
      "@type": "HowToStep",
      position: 1,
      name: "Navigate to Data Hub",
      text: "Open RegActions at regactions.com/regulators to access the complete database of regulatory enforcement penalties.",
      url: "https://regactions.com/regulators",
    },
    {
      "@type": "HowToStep",
      position: 2,
      name: "Search by Firm",
      text: "Use the search bar to find fines by firm or individual name. Type a company name like 'Barclays' or 'HSBC' to filter results instantly.",
    },
    {
      "@type": "HowToStep",
      position: 3,
      name: "Filter by Year",
      text: "Select a specific year from the year dropdown to view all FCA fines issued in that period, from 2013 to the current year.",
    },
    {
      "@type": "HowToStep",
      position: 4,
      name: "Filter by Breach Category",
      text: "Choose a breach category such as AML, Market Abuse, or Consumer Protection to see fines grouped by the type of regulatory failure.",
    },
    {
      "@type": "HowToStep",
      position: 5,
      name: "Filter by Amount",
      text: "Use the advanced filters to set a minimum and maximum fine amount, helping you identify the largest or smallest penalties.",
    },
    {
      "@type": "HowToStep",
      position: 6,
      name: "Export Data",
      text: "Click the export button to download the filtered results as a CSV file for further analysis in Excel or other tools.",
    },
  ],
};

// Related articles mapping for internal linking
const RELATED_ARTICLES: Record<string, string[]> = {
  "20-biggest-fca-fines-of-all-time": [
    "fca-fines-banks-complete-list",
    "fca-enforcement-trends-2013-2025",
    "fca-aml-fines-anti-money-laundering",
  ],
  "fca-fines-2025-complete-list": [
    "fca-enforcement-trends-2013-2025",
    "20-biggest-fca-fines-of-all-time",
    "fca-aml-fines-anti-money-laundering",
  ],
  "fca-fines-database-how-to-search": [
    "fca-fines-enforcement-guide",
    "fca-final-notices-explained",
    "20-biggest-fca-fines-of-all-time",
  ],
  "fca-aml-fines-anti-money-laundering": [
    "fca-fines-banks-complete-list",
    "20-biggest-fca-fines-of-all-time",
    "fca-enforcement-trends-2013-2025",
  ],
  "fca-fines-banks-complete-list": [
    "20-biggest-fca-fines-of-all-time",
    "fca-aml-fines-anti-money-laundering",
    "fca-fines-insurance-sector",
  ],
  "fca-enforcement-trends-2013-2025": [
    "20-biggest-fca-fines-of-all-time",
    "fca-fines-2025-complete-list",
    "fca-aml-fines-anti-money-laundering",
  ],
  "fca-final-notices-explained": [
    "fca-fines-database-how-to-search",
    "senior-managers-regime-fca-fines",
    "fca-enforcement-trends-2013-2025",
  ],
  "senior-managers-regime-fca-fines": [
    "fca-fines-individuals-personal-accountability",
    "fca-final-notices-explained",
    "20-biggest-fca-fines-of-all-time",
  ],
  "fca-fines-january-2026": [
    "fca-fines-february-2026",
    "fca-enforcement-outlook-february-2026",
    "fca-enforcement-trends-2013-2025",
  ],
  "fca-enforcement-outlook-february-2026": [
    "fca-fines-february-2026",
    "fca-fines-january-2026",
    "fca-enforcement-trends-2013-2025",
  ],
  "fca-fines-february-2026": [
    "fca-fines-january-2026",
    "fca-fines-march-2026",
    "fca-enforcement-trends-2013-2025",
  ],
  "fca-fines-individuals-personal-accountability": [
    "senior-managers-regime-fca-fines",
    "fca-final-notices-explained",
    "20-biggest-fca-fines-of-all-time",
  ],
  "fca-fines-march-2026": [
    "fca-fines-february-2026",
    "fca-fines-january-2026",
    "fca-enforcement-trends-2013-2025",
  ],
  "fca-fines-april-2026": [
    "fca-fines-march-2026",
    "fca-fines-may-2026",
    "fca-enforcement-trends-2013-2025",
  ],
  "fca-fines-may-2026": [
    "fca-fines-april-2026",
    "fca-fines-june-2026",
    "fca-fines-individuals-personal-accountability",
  ],
  "fca-fines-june-2026": [
    "fca-fines-may-2026",
    "fca-fines-july-2026",
    "fca-enforcement-trends-2013-2025",
  ],
  "fca-fines-july-2026": [
    "fca-fines-june-2026",
    "fca-fines-august-2026",
    "fca-enforcement-trends-2013-2025",
  ],
  "fca-fines-august-2026": [
    "fca-fines-july-2026",
    "fca-fines-september-2026",
    "fca-fines-individuals-personal-accountability",
  ],
  "fca-fines-september-2026": [
    "fca-fines-august-2026",
    "fca-fines-october-2026",
    "senior-managers-regime-fca-fines",
  ],
  "fca-fines-november-2026": [
    "fca-fines-october-2026",
    "fca-fines-individuals-personal-accountability",
    "fca-enforcement-trends-2013-2025",
  ],
  "fca-fines-october-2026": [
    "fca-fines-november-2026",
    "fca-fines-september-2026",
    "fca-fines-individuals-personal-accountability",
    "fca-enforcement-trends-2013-2025",
  ],
  "fca-fines-insurance-sector": [
    "fca-fines-banks-complete-list",
    "fca-aml-fines-anti-money-laundering",
    "20-biggest-fca-fines-of-all-time",
  ],
  "global-aml-enforcement-comparison-2026": [
    "fca-aml-fines-anti-money-laundering",
    "payments-firms-fca-aml-enforcement",
    "fincen-fines-enforcement-guide",
  ],
  "payments-firms-fca-aml-enforcement": [
    "global-aml-enforcement-comparison-2026",
    "fca-aml-fines-anti-money-laundering",
    "fca-fines-database-how-to-search",
  ],
  "fca-fines-enforcement-guide": [
    "fca-fines-database-how-to-search",
    "fca-fines-2025-complete-list",
    "fca-aml-fines-anti-money-laundering",
  ],
};

function RelatedArticles({ currentSlug }: { currentSlug: string }) {
  const relatedSlugs = RELATED_ARTICLES[currentSlug] || [];
  const related = relatedSlugs
    .map((slug) => blogArticles.find((a) => a.slug === slug))
    .filter((a): a is BlogArticleMeta => !!a);

  if (related.length === 0) return null;

  return (
    <nav className="related-articles" aria-label="Related articles">
      <h3 className="related-articles__title">Related Articles</h3>
      <div className="related-articles__grid">
        {related.map((article) => (
          <Link
            key={article.slug}
            to={`/blog/${article.slug}`}
            className="related-articles__card"
          >
            <span className="related-articles__category">
              {article.category}
            </span>
            <span className="related-articles__headline">{article.title}</span>
            <span className="related-articles__meta">
              {article.date} &middot; {article.readTime}
            </span>
          </Link>
        ))}
      </div>
    </nav>
  );
}

function FcaFinesPathways({ currentSlug, annual = false }: { currentSlug: string; annual?: boolean }) {
  const isFcaArticle = annual || /^fca-|[-_]fca[-_]/i.test(currentSlug);
  if (!isFcaArticle) return null;
  return (
    <nav className="related-articles" aria-label="FCA fines data pathways">
      <h3 className="related-articles__title">Continue with FCA fines data</h3>
      <div className="related-articles__grid">
        <Link to="/regulators/fca" className="related-articles__card">
          <span className="related-articles__category">Live evidence</span>
          <span className="related-articles__headline">FCA fines database and enforcement actions</span>
          <span className="related-articles__meta">Totals, trends, firms and official sources</span>
        </Link>
        <Link to="/topics/fca-fines-2026" className="related-articles__card">
          <span className="related-articles__category">Current year</span>
          <span className="related-articles__headline">FCA fines in 2026 monthly report</span>
          <span className="related-articles__meta">Monthly totals and case-level evidence</span>
        </Link>
        <Link to="/fines" className="related-articles__card">
          <span className="related-articles__category">Global evidence</span>
          <span className="related-articles__headline">Regulatory fines database</span>
          <span className="related-articles__meta">Compare penalties across regulators and jurisdictions</span>
        </Link>
      </div>
    </nav>
  );
}

function RelatedYearlyArticles({ currentYear }: { currentYear: number }) {
  const adjacent = yearlyArticles
    .filter((a) => Math.abs(a.year - currentYear) === 1)
    .sort((a, b) => b.year - a.year);

  const trendsArticle = blogArticles.find(
    (a) => a.slug === "fca-enforcement-trends-2013-2025",
  );
  const items: Array<{
    slug: string;
    title: string;
    category: string;
    meta: string;
  }> = [];

  for (const a of adjacent) {
    items.push({
      slug: a.slug,
      title: a.title,
      category: "Annual Analysis",
      meta: `${a.year} Review`,
    });
  }
  if (trendsArticle) {
    items.push({
      slug: trendsArticle.slug,
      title: trendsArticle.title,
      category: trendsArticle.category,
      meta: trendsArticle.date,
    });
  }

  if (items.length === 0) return null;

  return (
    <nav className="related-articles" aria-label="Related articles">
      <h3 className="related-articles__title">Related Articles</h3>
      <div className="related-articles__grid">
        {items.map((item) => (
          <Link
            key={item.slug}
            to={`/blog/${item.slug}`}
            className="related-articles__card"
          >
            <span className="related-articles__category">{item.category}</span>
            <span className="related-articles__headline">{item.title}</span>
            <span className="related-articles__meta">{item.meta}</span>
          </Link>
        ))}
      </div>
    </nav>
  );
}

/** Articles that already draw their own charts further down. */
const CHARTED = new Set([
  "largest-fca-fines-history", "fca-fines-2025", "fca-aml-fines", "fca-fines-banks", "fca-enforcement-trends",
  "senior-managers-regime-fines", "fca-fines-individuals", "fca-fines-insurance",
]);

function BlogArticlePage({ article }: { article: BlogArticleMeta }) {
  const navigate = useNavigate();
  const articleFaqs = getFaqsForArticle(article.slug);

  useSEO({
    title: article.seoTitle,
    description: article.excerpt,
    keywords: article.keywords.join(", "),
    canonicalPath: `/blog/${article.slug}`,
    ogType: "article",
    ogImage: article.revisionManifest ? "https://regactions.com/og-image.png" : `https://regactions.com/og/${article.slug}.png`,
    articlePublishedTime: article.dateISO,
    articleModifiedTime: article.dateModified || article.dateISO,
    articleSection: article.category,
    articleTags: article.keywords,
  });

  useEffect(() => {
    const cleanup = injectStructuredData(generateArticleSchema(article));
    return cleanup;
  }, [article]);

  // Inject second JSON-LD block for FAQPage schema (alongside Article schema)
  useEffect(() => {
    if (articleFaqs.length === 0) return;
    const script = document.createElement("script");
    script.type = "application/ld+json";
    script.setAttribute("data-faq-ld", "true");
    script.textContent = JSON.stringify(generateFaqSchema(articleFaqs));
    document.head.appendChild(script);
    return () => {
      script.remove();
    };
  }, [article.slug]);

  // Inject HowTo schema for the database guide article
  useEffect(() => {
    if (article.id !== "fca-fines-database-guide") return;
    const script = document.createElement("script");
    script.type = "application/ld+json";
    script.setAttribute("data-howto-ld", "true");
    script.textContent = JSON.stringify(HOWTO_SCHEMA);
    document.head.appendChild(script);
    return () => {
      script.remove();
    };
  }, [article.id]);

  return (
    <div className="blog-page rj-article">
      <div className="blog-post-container">
        <nav className="blog-post-nav">
          <Link to="/blog" className="blog-post-back">
            <ChevronLeft size={18} />
            Back to Research
          </Link>
        </nav>

        <article
          className="blog-article-modal"
          itemScope
          itemType="https://schema.org/Article"
        >
          <h1 className="blog-post-title" itemProp="headline">
            {article.title}
          </h1>

          <div className="blog-article-modal-header">
            <span className="blog-card-category" itemProp="articleSection">
              {article.category}
            </span>
            <div className="blog-card-meta">
              <span className="blog-card-meta-item">
                <Calendar size={14} />
                <time dateTime={article.dateISO} itemProp="datePublished">
                  {article.date}
                </time>
              </span>
              <span className="blog-card-meta-item">
                <Clock size={14} />
                {article.readTime}
              </span>
              {article.dateModified && (
                <span className="blog-card-meta-item">
                  Updated{" "}
                  <time dateTime={article.dateModified} itemProp="dateModified">
                    {formatRevisionDate(article.dateModified)}
                  </time>
                </span>
              )}
            </div>
          </div>

          <ArticleHero article={article} />

          <ArticleActionPanel article={article} />

          <div
            className="blog-article-content"
            itemProp="articleBody"
            dangerouslySetInnerHTML={{
              __html: renderMarkdownContent(article.content),
            }}
          />

          {/* Guides and monthly notes have no chart of their own. */}
          {!CHARTED.has(article.id) && !article.editorialManifest?.charts?.length && <ArticleRecord article={article} />}

          <GeneratedArticleCharts charts={article.revisionManifest ? [] : article.editorialManifest?.charts || []} />
          <EditorialInlineImages article={article} />
          <EditorialSources article={article} />

          {/* Article-specific charts */}
          {article.id === "largest-fca-fines-history" && (
            <div className="article-charts-section">
              <Top20FinesChart />
            </div>
          )}

          {article.id === "fca-fines-2025" && (
            <div className="article-charts-section">
              <Fines2025MonthlyChart />
              <Fines2025BreachChart />
            </div>
          )}

          {article.id === "fca-fines-database-guide" && (
            <div className="article-charts-section">
              <CumulativeFinesChart />
            </div>
          )}

          {article.id === "fca-aml-fines" && (
            <div className="article-charts-section">
              <AMLFinesChart />
              <AMLTrendChart />
            </div>
          )}

          {article.id === "fca-fines-banks" && (
            <div className="article-charts-section">
              <BankFinesComparisonChart />
            </div>
          )}

          {article.id === "fca-enforcement-trends" && (
            <div className="article-charts-section">
              <AllYearsEnforcementChart />
            </div>
          )}

          {article.id === "senior-managers-regime-fines" && (
            <div className="article-charts-section">
              <IndividualVsFirmChart />
            </div>
          )}

          {article.id === "fca-fines-january-2026" && (
            <div className="article-charts-section">
              <Jan2026EnforcementChart />
              <HistoricalJanuaryChart />
            </div>
          )}

          {article.id === "fca-enforcement-outlook-february-2026" && (
            <div className="article-charts-section">
              <AllYearsEnforcementChart />
            </div>
          )}

          {article.id === "fca-fines-february-2026" && (
            <div className="article-charts-section">
              <HistoricalFebruaryChart />
            </div>
          )}

          {article.id === "fca-fines-individuals" && (
            <div className="article-charts-section">
              <IndividualVsFirmChart />
              <TopIndividualFinesChart />
            </div>
          )}

          {article.id === "fca-fines-march-2026" && (
            <div className="article-charts-section">
              <Q1_2026_EnforcementChart />
            </div>
          )}

          {article.id === "fca-fines-insurance" && (
            <div className="article-charts-section">
              <InsuranceFinesChart />
              <InsuranceTrendChart />
            </div>
          )}

          {/* FAQ Section — question-based H2s for PAA extraction */}
          {articleFaqs.length > 0 && (
            <div className="article-faq-section">
              <div className="article-faq-badge">FAQ</div>
              <div className="article-faq-content">
                {articleFaqs.map((faq) => (
                  <div key={faq.slug} id={faq.slug} className="faq-item">
                    <h2 className="faq-question">{faq.question}</h2>
                    <p><RichText text={faq.answer} /></p>
                  </div>
                ))}
              </div>
            </div>
          )}

          <FcaFinesPathways currentSlug={article.slug} />
          <RelatedArticles currentSlug={article.slug} />

          <div className="blog-article-modal-footer">
            <p className="blog-article-keywords">
              <strong>Related searches:</strong> {article.keywords.join(", ")}
            </p>
            <button
              className="blog-cta-button"
              onClick={() => {
                trackEvent("blog_cta_click", {
                  slug: article.slug,
                  category: article.category,
                  cta: "footer_open_data_hub",
                  location: "footer",
                });
                navigate("/regulators");
              }}
            >
              Explore RegActions Data Hub
              <ExternalLink size={18} />
            </button>
          </div>
        </article>
      </div>
    </div>
  );
}

function YearlyArticlePage({ article }: { article: YearlyArticleMeta }) {
  const navigate = useNavigate();
  const yearlyFaqs = getFaqsForYearlyArticle(article.year);

  useSEO({
    title: article.seoTitle,
    description: article.excerpt,
    keywords: article.keywords.join(", "),
    canonicalPath: `/blog/${article.slug}`,
    ogType: "article",
    ogImage: `https://regactions.com/og/${article.slug}.png`,
    articlePublishedTime: `${article.year}-01-01`,
    articleModifiedTime: clampToToday(`${article.year}-12-31`),
    articleSection: "Annual Analysis",
    articleTags: article.keywords,
  });

  useEffect(() => {
    const cleanup = injectStructuredData(generateArticleSchema(article));
    return cleanup;
  }, [article]);

  // Inject FAQPage JSON-LD for yearly review
  useEffect(() => {
    if (yearlyFaqs.length === 0) return;
    const script = document.createElement("script");
    script.type = "application/ld+json";
    script.setAttribute("data-faq-ld", "true");
    script.textContent = JSON.stringify(generateFaqSchema(yearlyFaqs));
    document.head.appendChild(script);
    return () => {
      script.remove();
    };
  }, [article.year]);

  return (
    <div className="blog-page rj-article">
      <div className="blog-post-container">
        <nav className="blog-post-nav">
          <Link to="/blog" className="blog-post-back">
            <ChevronLeft size={18} />
            Back to Research
          </Link>
        </nav>

        <article
          className="blog-article-modal"
          itemScope
          itemType="https://schema.org/Article"
        >
          <h1 className="blog-post-title" itemProp="headline">
            {article.title}
          </h1>

          <div className="blog-article-modal-header">
            <span className="blog-card-category">
              <BarChart3 size={14} style={{ marginRight: "0.375rem" }} />
              Annual Analysis
            </span>
            <div className="blog-card-meta">
              <span className="blog-card-meta-item">
                <Calendar size={14} />
                <time>{article.year} Review</time>
              </span>
              <span className="blog-card-meta-item">
                <Clock size={14} />
                15 min read
              </span>
            </div>
          </div>

          <ArticleHero article={article} />

          <ArticleActionPanel article={article} />

          <div className="blog-article-content" itemProp="articleBody">
            {/* Stats Summary */}
            {yearlyFCAData[article.year] && (
              <div className="stats-summary-row">
                <div className="stats-summary-item">
                  <div className="stats-summary-value">
                    {formatYearlyCurrency(
                      yearlyFCAData[article.year].totalAmount,
                    )}
                  </div>
                  <div className="stats-summary-label">Total Fines</div>
                </div>
                <div className="stats-summary-item">
                  <div className="stats-summary-value">
                    {yearlyFCAData[article.year].totalFines}
                  </div>
                  <div className="stats-summary-label">Fines</div>
                </div>
                <div className="stats-summary-item">
                  <div className="stats-summary-value">
                    {formatYearlyCurrency(yearlyFCAData[article.year].avgFine)}
                  </div>
                  <div className="stats-summary-label">Average Fine</div>
                </div>
                <div className="stats-summary-item">
                  <div className="stats-summary-value">
                    {formatYearlyCurrency(
                      yearlyFCAData[article.year].largestFine.amount,
                    )}
                  </div>
                  <div className="stats-summary-label">Largest Fine</div>
                </div>
              </div>
            )}

            <h2>Executive Summary</h2>
            {article.executiveSummary.split("\n\n").map((para, i) => (
              <p key={i}>{para}</p>
            ))}

            {/* Monthly Enforcement Chart */}
            {yearlyFCAData[article.year] && (
              <MonthlyFinesChart
                data={yearlyFCAData[article.year].monthlyData}
                year={article.year}
              />
            )}

            <h2>Regulatory Context</h2>
            {article.regulatoryContext.split("\n\n").map((para, i) => (
              <p key={i}>{para}</p>
            ))}

            {/* Key Insights Box */}
            <div className="article-key-insights">
              <h4>Key Enforcement Themes - {article.year}</h4>
              <ul>
                {article.keyEnforcementThemes.map((theme, i) => (
                  <li key={i}>{theme}</li>
                ))}
              </ul>
            </div>

            {/* Breach Category and Top Firms Charts */}
            {yearlyFCAData[article.year] && (
              <div className="yearly-charts-grid">
                <BreachCategoryChart
                  data={yearlyFCAData[article.year].breachData}
                  year={article.year}
                />
                <TopFirmsChart
                  data={yearlyFCAData[article.year].topFirms}
                  year={article.year}
                />
              </div>
            )}

            {/* Professional Insight Box */}
            <div className="professional-analysis">
              <h4>
                <Briefcase size={18} />
                Professional Analysis
              </h4>
              {article.professionalInsight.split("\n\n").map((para, i) => (
                <p key={i}>{para}</p>
              ))}
            </div>

            <h2>Looking Ahead</h2>
            {article.lookingAhead.split("\n\n").map((para, i) => (
              <p key={i}>{para}</p>
            ))}

            {/* Year Comparison Chart */}
            {article.year >= 2015 && (
              <YearOverYearChart
                years={[
                  2013, 2014, 2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022,
                  2023, 2024, 2025,
                ].filter((y) => y <= article.year)}
              />
            )}
          </div>

          {/* FAQ Section — question-based H2s for PAA extraction */}
          {yearlyFaqs.length > 0 && (
            <div className="article-faq-section">
              <div className="article-faq-badge">FAQ</div>
              <div className="article-faq-content">
                {yearlyFaqs.map((faq) => (
                  <div key={faq.slug} id={faq.slug} className="faq-item">
                    <h2 className="faq-question">{faq.question}</h2>
                    <p><RichText text={faq.answer} /></p>
                  </div>
                ))}
              </div>
            </div>
          )}

          <FcaFinesPathways currentSlug={article.slug} annual />
          <RelatedYearlyArticles currentYear={article.year} />

          <div className="blog-article-modal-footer">
            <p className="blog-article-keywords">
              <strong>Related searches:</strong> {article.keywords.join(", ")}
            </p>
            <button
              className="blog-cta-button"
              onClick={() => {
                trackEvent("blog_cta_click", {
                  slug: article.slug,
                  category: "Annual Analysis",
                  cta: "footer_open_data_hub",
                  location: "yearly_footer",
                });
                navigate("/regulators");
              }}
            >
              Explore RegActions Data Hub
              <ExternalLink size={18} />
            </button>
          </div>
        </article>
      </div>
    </div>
  );
}

function NotFoundPage() {
  return (
    <div className="blog-page rj-article">
      <div className="blog-post-container">
        <nav className="blog-post-nav">
          <Link to="/blog" className="blog-post-back">
            <ChevronLeft size={18} />
            Back to Research
          </Link>
        </nav>
        <div style={{ textAlign: "center", padding: "4rem 1rem" }}>
          <h1>Article Not Found</h1>
          <p>The article you're looking for doesn't exist.</p>
          <Link
            to="/blog"
            className="blog-cta-button"
            style={{ display: "inline-flex", marginTop: "1.5rem" }}
          >
            Browse All Articles
          </Link>
        </div>
      </div>
    </div>
  );
}

export function BlogPost() {
  const { slug } = useParams<{ slug: string }>();

  // Look up in both blog articles and yearly articles
  const blogArticle = blogArticles.find((a) => a.slug === slug);
  const yearlyArticle = yearlyArticles.find((a) => a.slug === slug);

  if (blogArticle) {
    if (isStructuredRegulatorArticle(blogArticle)) {
      return <StructuredRegulatorArticlePage article={blogArticle} />;
    }
    return <BlogArticlePage article={blogArticle} />;
  }

  if (yearlyArticle) {
    return <YearlyArticlePage article={yearlyArticle} />;
  }

  return <NotFoundPage />;
}

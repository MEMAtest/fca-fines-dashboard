import { useNavigate, Link } from "react-router-dom";
import { useEffect } from "react";
import { Calendar, Clock, ChevronLeft, ExternalLink } from "lucide-react";
import { useSEO, injectStructuredData } from "../hooks/useSEO.js";
import { trackEvent } from "../utils/analytics.js";
import type { BlogArticleMeta, StructuredRegulatorArticle, StructuredRegulatorFaq, StructuredRegulatorLink, StructuredRegulatorMetric, StructuredRegulatorSection, StructuredRegulatorSignal } from "../data/blogArticles.js";
import { RichText } from "../utils/articleMarkdown.js";
import { plainText } from "../utils/plainText.js";
import { ArticleHero, ArticleRecord, ArticleActionPanel, formatRevisionDate, generateArticleSchema } from "./articleParts.js";

export function isStructuredRegulatorArticle(
  article: BlogArticleMeta,
): article is BlogArticleMeta & {
  structuredArticle: StructuredRegulatorArticle;
} {
  return Boolean(article.structuredArticle);
}

function StructuredMetricCard({
  metric,
}: {
  metric: StructuredRegulatorMetric;
}) {
  return (
    <div className="regulator-metric-card">
      <span className="regulator-metric-card__label">{metric.label}</span>
      <strong className="regulator-metric-card__value">{metric.value}</strong>
      {metric.note && (
        <span className="regulator-metric-card__note">{metric.note}</span>
      )}
    </div>
  );
}

function StructuredSectionBlock({
  section,
}: {
  section: StructuredRegulatorSection;
}) {
  return (
    <section className="regulator-section">
      <h2>{section.heading}</h2>
      {section.intro && <p><RichText text={section.intro} /></p>}
      {(section.paragraphs ?? []).map((paragraph, index) => (
        <p key={`${section.heading}-paragraph-${index}`}><RichText text={paragraph} /></p>
      ))}
      {(section.bullets?.length ?? 0) > 0 && (
        <ul className="regulator-section__bullets">
          {(section.bullets ?? []).map((bullet, index) => (
            <li key={`${section.heading}-${index}`}><RichText text={bullet} /></li>
          ))}
        </ul>
      )}
    </section>
  );
}

function StructuredSignalCard({
  signal,
}: {
  signal: StructuredRegulatorSignal;
}) {
  return (
    <article className="regulator-signal-card">
      <h3>{signal.title}</h3>
      <p><RichText text={signal.detail} /></p>
    </article>
  );
}

function StructuredSourceCard({ link }: { link: StructuredRegulatorLink }) {
  return (
    <a
      className="regulator-source-card"
      href={link.url}
      target="_blank"
      rel="noreferrer"
    >
      <span className="regulator-source-card__label">{link.label}</span>
      <span className="regulator-source-card__description">
        {link.description}
      </span>
      <span className="regulator-source-card__cta">
        Open source
        <ExternalLink size={14} />
      </span>
    </a>
  );
}

function generateStructuredFaqSchema(items: StructuredRegulatorFaq[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: plainText(item.answer),
      },
    })),
  };
}

export function StructuredRegulatorArticlePage({
  article,
}: {
  article: BlogArticleMeta & { structuredArticle: StructuredRegulatorArticle };
}) {
  const navigate = useNavigate();
  const structured = article.structuredArticle;
  const regulatorSlug = article.slug.replace(/-fines-enforcement-guide$/, "");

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

  useEffect(() => {
    if (structured.faqs.length === 0) return;
    const script = document.createElement("script");
    script.type = "application/ld+json";
    script.setAttribute("data-faq-ld", "true");
    script.textContent = JSON.stringify(
      generateStructuredFaqSchema(structured.faqs),
    );
    document.head.appendChild(script);
    return () => {
      script.remove();
    };
  }, [structured.faqs]);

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

          <div
            className="blog-article-content blog-article-content--structured"
            itemProp="articleBody"
          >
            <ArticleRecord article={article} />
            <ArticleActionPanel
              article={article}
              variant="regulator"
              regulatorSlug={regulatorSlug}
            />

            <section className="regulator-article-intro regulator-article-intro--analysis">
              <span className="regulator-article-intro__eyebrow">
                {structured.eyebrow}
              </span>
              <p><RichText text={structured.introduction} /></p>
            </section>

            <section className="regulator-summary-panel">
              <div className="regulator-section-heading">
                <h2>Executive Summary</h2>
                <p>
                  The shortest route to what this regulator feed is actually
                  good for.
                </p>
              </div>
              <div className="regulator-summary-panel__body">
                {structured.executiveSummary.map((paragraph, index) => (
                  <p key={`${article.slug}-summary-${index}`}><RichText text={paragraph} /></p>
                ))}
              </div>
            </section>

            <section
              className="regulator-metrics-grid"
              aria-label="Coverage summary"
            >
              {structured.metrics.map((metric) => (
                <StructuredMetricCard key={metric.label} metric={metric} />
              ))}
            </section>

            {structured.sections.map((section) => (
              <StructuredSectionBlock key={section.heading} section={section} />
            ))}

            <section className="regulator-signals-section">
              <div className="regulator-section-heading">
                <h2>Signals Worth Tracking</h2>
                <p>
                  Themes that should change how a compliance team reads this
                  regulator, not just how it counts actions.
                </p>
              </div>
              <div className="regulator-signals-grid">
                {structured.signals.map((signal) => (
                  <StructuredSignalCard key={signal.title} signal={signal} />
                ))}
              </div>
            </section>

            <section className="regulator-board-questions">
              <div className="regulator-section-heading">
                <h2>Questions For Compliance Leaders</h2>
                <p>
                  Practical prompts for board, executive, and committee
                  discussion.
                </p>
              </div>
              <ul className="regulator-board-questions__list">
                {structured.boardQuestions.map((question, index) => (
                  <li key={`${article.slug}-question-${index}`}><RichText text={question} /></li>
                ))}
              </ul>
            </section>

            <section
              className="regulator-sources-section"
              aria-labelledby="official-sources-heading"
            >
              <div className="regulator-section-heading">
                <h2 id="official-sources-heading">Official Sources</h2>
                <p>
                  Primary public pages used to track enforcement or sanctions
                  data.
                </p>
              </div>
              <div className="regulator-source-grid">
                {structured.sourceLinks.map((link) => (
                  <StructuredSourceCard key={link.url} link={link} />
                ))}
              </div>
            </section>

            <section className="regulator-takeaways">
              <div className="regulator-section-heading">
                <h2>Compliance Takeaways</h2>
                <p>
                  What a UK/EU compliance team should take from this regulator
                  feed.
                </p>
              </div>
              <ul className="regulator-takeaways__list">
                {structured.takeaways.map((item, index) => (
                  <li key={`${article.slug}-takeaway-${index}`}><RichText text={item} /></li>
                ))}
              </ul>
            </section>

            <section className="regulator-related-links">
              <div className="regulator-section-heading">
                <h2>Related Reading</h2>
                <p>
                  Internal links to the matching regulator hub and related
                  enforcement analysis.
                </p>
              </div>
              <div className="regulator-related-links__grid">
                {structured.relatedLinks.map((link) => (
                  <Link
                    key={link.url}
                    to={link.url}
                    className="regulator-related-links__card"
                  >
                    <span className="regulator-related-links__label">
                      {link.label}
                    </span>
                    <span className="regulator-related-links__description">
                      {link.description}
                    </span>
                  </Link>
                ))}
              </div>
            </section>

            {structured.faqs.length > 0 && (
              <div className="article-faq-section">
                <div className="article-faq-badge">FAQ</div>
                <div className="article-faq-content">
                  {structured.faqs.map((faq, index) => (
                    <div
                      key={`${article.slug}-faq-${index}`}
                      className="faq-item"
                    >
                      <h2 className="faq-question">{faq.question}</h2>
                      <p><RichText text={faq.answer} /></p>
                    </div>
                  ))}
                </div>
              </div>
            )}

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
                    cta: "footer_open_regulator_hub",
                    location: "structured_footer",
                  });
                  navigate(`/regulators/${regulatorSlug}`);
                }}
              >
                Open Regulator Hub
                <ExternalLink size={18} />
              </button>
            </div>
          </div>
        </article>
      </div>
    </div>
  );
}

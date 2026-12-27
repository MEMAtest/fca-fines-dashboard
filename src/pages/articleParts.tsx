/** Pieces shared by the article pages: BlogPost.tsx and RegulatorGuidePage.tsx. */
import { Link } from "react-router-dom";
import "../styles/article-journal.css";
import "../styles/research-charts.css";
import { ExternalLink, BarChart3, Bell, FileText, Mail, Search } from "lucide-react";
import { ArtImage } from "../components/research/ArtImage.js";
import { ArticleVisual } from "../components/research/ArticleVisual.js";
import { visualFor } from "../components/research/articleSeries.js";
import { analysisSeries } from "../data/analysisSeries.js";
import { heroArtFor } from "../data/researchArt.js";
import { DigestSubscribeForm } from "../components/DigestSubscribeForm.js";
import { trackEvent } from "../utils/analytics.js";
import type { BlogArticleMeta, YearlyArticleMeta } from "../data/blogArticles.js";

/** A conceptual illustration at the top of the article. It carries no text, so it cannot go out of date. */
export function ArticleHero({ article }: { article: BlogArticleMeta | YearlyArticleMeta }) {
  return (
    <figure className="blog-article-hero">
      <ArtImage art={heroArtFor(article.slug)} lead />
    </figure>
  );
}

/** The article's subject in today's record, kept apart from the drawing and from the article's own figures. */
export function ArticleRecord({ article }: { article: BlogArticleMeta }) {
  const ref = { slug: article.slug, category: article.category, dateISO: article.dateISO };
  if (visualFor(ref).form === "tile") return null;
  return (
    <section className="rj-record" aria-labelledby="rj-record-title">
      <h2 id="rj-record-title">From the record</h2>
      <ArticleVisual article={ref} size="feature" />
      <p>
        Counted from our enforcement record on {formatRevisionDate(analysisSeries.updated)}. It can differ from figures
        in the article, which were counted when it was written. Early
        periods can look smaller where we hold less of the record.
      </p>
    </section>
  );
}

export function shouldShowMemaAdvisory(article: BlogArticleMeta) {
  const haystack = `${article.title} ${article.category} ${article.keywords.join(" ")}`.toLowerCase();
  return [
    "aml",
    "sm&cr",
    "senior manager",
    "consumer duty",
    "payments",
    "insurance",
    "board",
    "governance",
    "controls",
    "accountability",
  ].some((term) => haystack.includes(term));
}

export function ArticleActionPanel({
  article,
  variant = "standard",
  regulatorSlug,
}: {
  article: BlogArticleMeta;
  variant?: "standard" | "regulator";
  regulatorSlug?: string;
}) {
  const searchQuery = encodeURIComponent(
    article.keywords[0] || article.title.replace(/[^\w\s]/g, " "),
  );
  const source = `blog:${article.slug}`;
  const showMema = shouldShowMemaAdvisory(article);

  function trackCta(label: string) {
    trackEvent("blog_cta_click", {
      slug: article.slug,
      category: article.category,
      cta: label,
      location: variant,
    });
  }

  return (
    <aside className="article-action-panel" aria-label="Use this article">
      <div className="article-action-panel__header">
        <span>Use this intelligence</span>
        <strong>{variant === "regulator" ? "Open the live data behind this guide" : "Turn the article into a workflow"}</strong>
      </div>
      <div className="article-action-panel__actions">
        <Link
          to={`/search?q=${searchQuery}`}
          className="article-action-card"
          onClick={() => trackCta("search_data")}
        >
          <Search size={18} />
          <span>
            <strong>Search this data</strong>
            <small>Find firms, themes, and related actions.</small>
          </span>
        </Link>
        <Link
          to={regulatorSlug ? `/regulators/${regulatorSlug}` : "/regulators"}
          className="article-action-card"
          onClick={() => trackCta("open_regulator_hub")}
        >
          <BarChart3 size={18} />
          <span>
            <strong>Open regulator hub</strong>
            <small>Compare activity and drill into records.</small>
          </span>
        </Link>
        <Link
          to="/board-pack"
          className="article-action-card"
          onClick={() => trackCta("create_board_pack")}
        >
          <FileText size={18} />
          <span>
            <strong>Create board pack</strong>
            <small>Convert evidence into board questions.</small>
          </span>
        </Link>
      </div>
      <div className="article-digest-card">
        <div className="article-digest-card__copy">
          <Mail size={18} />
          <span>
            <strong>Get the weekly enforcement digest</strong>
            <small>New regulator actions and high-signal themes.</small>
          </span>
        </div>
        <DigestSubscribeForm compact source={source} />
      </div>
      {showMema && (
        <div className="article-mema-card">
          <div>
            <Bell size={18} />
            <span>
              <strong>When this becomes an advisory issue</strong>
              <small>
                MEMA Consultants can help interpret enforcement signals and
                convert them into remediation or committee materials.
              </small>
            </span>
          </div>
          <a
            href="https://memaconsultants.com"
            target="_blank"
            rel="noreferrer"
            onClick={() => trackCta("mema_advisory_click")}
          >
            Speak to MEMA
            <ExternalLink size={14} />
          </a>
        </div>
      )}
    </aside>
  );
}

export function clampToToday(dateISO: string): string {
  const today = new Date().toISOString().slice(0, 10);
  return dateISO > today ? today : dateISO;
}

export function formatRevisionDate(dateISO: string): string {
  const day = dateISO.slice(0, 10);
  const parsed = new Date(`${day}T12:00:00.000Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(parsed.getTime())) return dateISO;
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(parsed);
}

export function generateArticleSchema(article: BlogArticleMeta | YearlyArticleMeta) {
  const isYearly = "year" in article;
  const slug = article.slug;
  const dateModified = isYearly
    ? clampToToday(`${article.year}-12-31`)
    : article.dateModified || article.dateISO;
  return {
    "@context": "https://schema.org",
    "@type": isYearly ? "AnalysisNewsArticle" : "BlogPosting",
    headline: article.seoTitle,
    description: article.excerpt,
    datePublished: isYearly ? `${article.year}-01-01` : article.dateISO,
    dateModified: dateModified,
    author: {
      "@type": "Organization",
      name: "RegActions",
      url: "https://regactions.com",
      description:
        "Regulatory enforcement intelligence platform",
    },
    publisher: {
      "@type": "Organization",
      name: "RegActions",
      logo: {
        "@type": "ImageObject",
        url: "https://regactions.com/regactions-mark.png",
      },
    },
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": `https://regactions.com/blog/${slug}`,
    },
    keywords: article.keywords.join(", "),
    image: {
      "@type": "ImageObject",
      url: article.revisionManifest
        ? "https://regactions.com/og-image.png"
        : `https://regactions.com/og/${slug}.png`,
      width: 1200,
      height: 630,
      caption: article.title,
    },
  };
}

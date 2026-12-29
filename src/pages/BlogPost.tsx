import { useEffect, useMemo, useState } from "react";
import { Bookmark, BookmarkCheck, Share2 } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { ArticleDocument } from "../components/article/ArticleDocument.js";
import { DigestSubscribeForm } from "../components/DigestSubscribeForm.js";
import { articleSchema, buildArticleModel, type AnyArticle, type ArticleModel } from "../data/articleProduct/model.js";
import { databaseHowToSchema } from "../data/articleProduct/howTo.js";
import { getPublicBlogArticles, getPublicYearlyArticles } from "../data/blogArticles.js";
import { generateFaqSchema } from "../data/faqData.js";
import { useLocalStorage } from "../hooks/useLocalStorage.js";
import { injectStructuredData, useSEO } from "../hooks/useSEO.js";
import { trackEvent } from "../utils/analytics.js";
import "../styles/research-charts.css";
import "../styles/article-product.css";
import "../styles/research-papers.css";

const articles: AnyArticle[] = [...getPublicBlogArticles(), ...getPublicYearlyArticles()];

/** Extra structured data beside the main Article record. */
function useJsonLd(name: string, data: object | null) {
  const text = data ? JSON.stringify(data) : "";
  useEffect(() => {
    if (!text) return;
    const script = document.createElement("script");
    script.type = "application/ld+json";
    script.setAttribute(name, "true");
    script.textContent = text;
    document.head.appendChild(script);
    return () => script.remove();
  }, [name, text]);
}

function Actions({ model }: { model: ArticleModel }) {
  const [saved, setSaved] = useLocalStorage<string[]>("regactions-saved-analysis", []);
  const [shared, setShared] = useState(false);
  const isSaved = saved.includes(model.slug);
  const Icon = isSaved ? BookmarkCheck : Bookmark;
  const save = () => setSaved((current) => (current.includes(model.slug) ? current.filter((slug) => slug !== model.slug) : [...current, model.slug]));
  const share = async () => {
    const url = `https://regactions.com/blog/${model.slug}`;
    trackEvent("blog_share", { slug: model.slug });
    try {
      if (navigator.share && window.matchMedia("(pointer: coarse)").matches) await navigator.share({ title: model.title, url });
      else {
        await navigator.clipboard.writeText(url);
        setShared(true);
        window.setTimeout(() => setShared(false), 2500);
      }
    } catch { /* closed the share sheet */ }
  };
  return (
    <div className="ap-actions">
      <button type="button" className="ap-button" aria-pressed={isSaved} onClick={save}><Icon size={17} aria-hidden="true" />{isSaved ? "Saved" : "Save"}</button>
      <button type="button" className="ap-button" onClick={share}><Share2 size={17} aria-hidden="true" /><span aria-live="polite">{shared ? "Link copied" : "Share"}</span></button>
    </div>
  );
}

function After({ model }: { model: ArticleModel }) {
  return (
    <aside className="ap-after" aria-label="Stay up to date">
      <div>
        <h2>Get new research by email</h2>
        <p>New enforcement actions and what they mean, once a week.</p>
      </div>
      <DigestSubscribeForm compact source={`blog:${model.slug}`} />
      <p className="ap-advice">
        Need help putting this into practice? <a href="https://memaconsultants.com" target="_blank" rel="noopener noreferrer" onClick={() => trackEvent("blog_cta_click", { slug: model.slug, cta: "mema_advisory_click" })}>Speak to MEMA Consultants</a>
      </p>
    </aside>
  );
}

function ArticlePage({ article }: { article: AnyArticle }) {
  const model = useMemo(() => buildArticleModel(article), [article]);
  const image = article.revisionManifest ? "https://regactions.com/og-image.png" : `https://regactions.com/og/${article.slug}.png`;
  useSEO({
    title: article.seoTitle, description: article.excerpt, keywords: article.keywords.join(", "),
    canonicalPath: `/blog/${article.slug}`, ogType: "article", ogImage: image,
    articlePublishedTime: model.published, articleModifiedTime: model.updated, articleSection: model.pill, articleTags: article.keywords,
  });
  useEffect(() => injectStructuredData(articleSchema(model, image)), [model, image]);
  useJsonLd("data-faq-ld", model.faqs.length ? generateFaqSchema(model.faqs) : null);
  useJsonLd("data-howto-ld", article.id === "fca-fines-database-guide" ? databaseHowToSchema() : null);
  return <div className="ap-page"><ArticleDocument model={model} actions={<Actions model={model} />} after={<After model={model} />} /></div>;
}

function NotFoundPage() {
  return (
    <div className="ap-page">
      <div className="ap">
        <nav className="ap-crumbs" aria-label="Breadcrumb"><Link to="/blog">Research</Link></nav>
        <h1 className="ap-title">Article not found</h1>
        <p className="ap-dek">This article does not exist, or its address has changed.</p>
        <p className="ap-dek"><Link to="/blog">Browse all research</Link></p>
      </div>
    </div>
  );
}

export function BlogPost() {
  const { slug } = useParams<{ slug: string }>();
  const article = articles.find((item) => item.slug === slug);
  return article ? <ArticlePage key={article.slug} article={article} /> : <NotFoundPage />;
}

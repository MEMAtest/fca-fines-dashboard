import { ArrowRight, Bookmark, BookmarkCheck, ChevronRight, Clock, FileText } from "lucide-react";
import { Link } from "react-router-dom";
import { articleType, TYPE_LABELS, type BlogArticle } from "../../pages/blogListing.js";
import { ArticleVisual } from "./ArticleVisual.js";

export interface SaveProps {
  saved: string[];
  onToggle: (slug: string) => void;
}

function Meta({ article, date }: { article: BlogArticle; date?: boolean }) {
  return (
    <p className="an-meta">
      <span><FileText size={14} aria-hidden="true" />{TYPE_LABELS[articleType(article)]}</span>
      <span><Clock size={14} aria-hidden="true" />{article.readTime}</span>
      {date && <time dateTime={article.dateISO}>{article.date}</time>}
    </p>
  );
}

export function Featured({ article, saved, onToggle }: { article: BlogArticle } & SaveProps) {
  const isSaved = saved.includes(article.slug);
  return (
    <article className="an-featured" aria-labelledby="an-featured-title">
      <div className="an-featured__text">
        <span className="px-pill"><FileText size={14} aria-hidden="true" />Latest analysis</span>
        <h2 id="an-featured-title"><Link to={`/blog/${article.slug}`}>{article.title}</Link></h2>
        <p className="an-featured__summary">{article.excerpt}</p>
        <Meta article={article} date />
        <div className="an-featured__actions">
          <Link className="px-button px-button--primary" to={`/blog/${article.slug}`}>Read the analysis<ArrowRight size={16} aria-hidden="true" /></Link>
          <button type="button" className="px-button" aria-pressed={isSaved} onClick={() => onToggle(article.slug)}>
            {isSaved ? <BookmarkCheck size={16} aria-hidden="true" /> : <Bookmark size={16} aria-hidden="true" />}
            {isSaved ? "Saved" : "Save for later"}
          </button>
        </div>
      </div>
      <ArticleVisual article={article} size="feature" />
    </article>
  );
}

export function NextArticle({ article }: { article: BlogArticle }) {
  return (
    <Link className="an-next" to={`/blog/${article.slug}`}>
      <ArticleVisual article={article} size="thumb" />
      <span className="an-next__text">
        <h3>{article.title}</h3>
        <Meta article={article} />
      </span>
      <ChevronRight size={18} aria-hidden="true" />
    </Link>
  );
}

export function ArticleCard({ article, saved, onToggle }: { article: BlogArticle } & SaveProps) {
  const isSaved = saved.includes(article.slug);
  return (
    <article className="an-card">
      <ArticleVisual article={article} />
      <h3><Link to={`/blog/${article.slug}`}>{article.title}</Link></h3>
      <p className="an-card__summary">{article.excerpt}</p>
      <div className="an-card__foot">
        <Meta article={article} date />
        <button type="button" className="an-save" aria-pressed={isSaved} aria-label={`${isSaved ? "Remove from saved" : "Save for later"}: ${article.title}`} title={isSaved ? "Remove from saved" : "Save for later"} onClick={() => onToggle(article.slug)}>
          {isSaved ? <BookmarkCheck size={18} aria-hidden="true" /> : <Bookmark size={18} aria-hidden="true" />}
        </button>
      </div>
    </article>
  );
}

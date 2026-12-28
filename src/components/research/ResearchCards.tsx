import { ArrowRight, Bookmark, BookmarkCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { RESEARCH_ART, type ResearchArt } from "../../data/researchArt.js";
import { kickerFor, type BlogArticle } from "../../pages/blogListing.js";
import { BLOG_ARTICLE_INDEX } from "../../data/blogArticleIndex.js";
import { ArtImage } from "./ArtImage.js";

/** The date and reading time each article shows on its own page. */
const CARDS = new Map(BLOG_ARTICLE_INDEX.map((card) => [card.slug, card]));

export interface SaveProps {
  saved: string[];
  onToggle: (slug: string) => void;
}

function Byline({ article }: { article: BlogArticle }) {
  const card = CARDS.get(article.slug);
  return <p className="rj-byline"><time dateTime={article.dateISO}>{card?.date ?? article.date}</time><span>{card?.readTime ?? article.readTime}</span></p>;
}

function SaveButton({ article, saved, onToggle, words = false }: { article: BlogArticle; words?: boolean } & SaveProps) {
  const isSaved = saved.includes(article.slug);
  const Icon = isSaved ? BookmarkCheck : Bookmark;
  return (
    <button
      type="button"
      className={words ? "rj-textbutton" : "rj-save"}
      aria-pressed={isSaved}
      aria-label={words ? undefined : `${isSaved ? "Remove from saved" : "Save for later"}: ${article.title}`}
      title={words ? undefined : isSaved ? "Remove from saved" : "Save for later"}
      onClick={() => onToggle(article.slug)}
    >
      <Icon size={18} aria-hidden="true" />
      {words && (isSaved ? "Saved" : "Save for later")}
    </button>
  );
}

export function LeadStory({ article, saved, onToggle }: { article: BlogArticle } & SaveProps) {
  return (
    <article className="rj-lead" aria-labelledby="rj-lead-title">
      <div className="rj-lead__text">
        <p className="rj-kicker rj-kicker--lead">{kickerFor(article)}</p>
        <h2 id="rj-lead-title"><Link to={`/blog/${article.slug}`}>{article.title}</Link></h2>
        <p className="rj-lead__summary">{article.excerpt}</p>
        <Byline article={article} />
        <div className="rj-lead__actions">
          <Link className="rj-readmore" to={`/blog/${article.slug}`}>Read the research<ArrowRight size={17} aria-hidden="true" /></Link>
          <SaveButton article={article} saved={saved} onToggle={onToggle} words />
        </div>
      </div>
      <div className="rj-lead__art"><ArtImage art={RESEARCH_ART.anatomy} lead quiet /></div>
    </article>
  );
}

export function StoryCard({ article, art, saved, onToggle, summary = false, level: Heading = "h3" }: {
  article: BlogArticle;
  art: ResearchArt;
  summary?: boolean;
  level?: "h3" | "h4";
} & SaveProps) {
  return (
    <article className="rj-card">
      <ArtImage art={art} quiet />
      <p className="rj-kicker">{kickerFor(article)}</p>
      <Heading><Link to={`/blog/${article.slug}`}>{article.title}</Link></Heading>
      {summary && <p className="rj-card__summary">{article.excerpt}</p>}
      <div className="rj-card__foot">
        <Byline article={article} />
        <SaveButton article={article} saved={saved} onToggle={onToggle} />
      </div>
    </article>
  );
}

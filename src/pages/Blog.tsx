import { BookOpenText, Bookmark, Grid2X2, List, Search, X } from "lucide-react";
import { useEffect, useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { NextSteps, TopicPathways, YearlyReviews } from "../components/research/LibraryFooter.js";
import { PageHead } from "../components/premium/Layout.js";
import { SectionTabs } from "../components/SectionTabs.js";
import { MovingNow } from "../components/research/MovingNow.js";
import { LeadStory, StoryCard } from "../components/research/ResearchCards.js";
import { monthLabel } from "../components/research/articleSeries.js";
import { artForList } from "../data/researchArt.js";
import { injectStructuredData, useSEO } from "../hooks/useSEO.js";
import { useLocalStorage } from "../hooks/useLocalStorage.js";
import {
  ALL_VALUE,
  ITEMS_PER_PAGE,
  TOPICS,
  blogArticles,
  byNewestArticle,
  filterArticles,
  regulatorOptions,
  typeOptions,
  yearlyArticlesMeta,
  type SortMode,
  type ViewMode,
} from "./blogListing.js";
import { useMediaQuery } from "../components/explorer/useMediaQuery.js";
import "../styles/journal.css";
import "../styles/research.css";
import "../styles/research-charts.css";
import "../styles/research-compact.css";

const NEWEST = [...blogArticles].sort(byNewestArticle);

function generateItemListSchema() {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    itemListElement: [...NEWEST, ...yearlyArticlesMeta].map((article, index) => ({
      "@type": "ListItem",
      position: index + 1,
      url: `https://regactions.com/blog/${article.slug}`,
    })),
  };
}

function generateBlogListSchema() {
  return {
    "@context": "https://schema.org",
    "@type": "Blog",
    name: "RegActions Research",
    description: "Analysis of regulatory fines and enforcement actions from the FCA and other financial regulators",
    url: "https://regactions.com/blog",
    publisher: { "@type": "Organization", name: "RegActions" },
    blogPost: NEWEST.map((article) => ({
      "@type": "BlogPosting",
      headline: article.title,
      description: article.excerpt,
      datePublished: article.dateISO,
      url: `https://regactions.com/blog/${article.slug}`,
      author: { "@type": "Organization", name: "RegActions" },
    })),
  };
}

export function Blog() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [saved, setSaved] = useLocalStorage<string[]>("regactions-saved-analysis", []);
  const value = (key: string) => searchParams.get(key) || ALL_VALUE;
  const query = searchParams.get("q") || "";
  const sort: SortMode = searchParams.get("sort") === "oldest" ? "oldest" : "latest";
  const view: ViewMode = searchParams.get("view") === "list" ? "list" : "grid";
  const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
  const savedOnly = searchParams.get("saved") === "1" && saved.length > 0;
  const month = value("month");
  const year = value("year");
  const category = value("category");
  const regulator = value("regulator");
  const type = value("type");
  const topic = value("topic");

  const regulators = useMemo(() => regulatorOptions(blogArticles), []);
  const types = useMemo(() => typeOptions(blogArticles), []);
  const { list, kinds } = useMemo(
    () => filterArticles(blogArticles, { q: query, month, year, category, regulator, type, topic, sort, saved: savedOnly ? saved : null }),
    [query, month, year, category, regulator, type, topic, sort, savedOnly, saved],
  );

  // Choices that were set by a link, and have no control of their own on the page.
  const chips = [
    month !== ALL_VALUE && { key: "month", label: /^\d{4}-\d{2}/.test(month) ? monthLabel(month) : month },
    year !== ALL_VALUE && { key: "year", label: year },
    category !== ALL_VALUE && { key: "category", label: category },
  ].filter((chip): chip is { key: string; label: string } => Boolean(chip));
  const filtered = Boolean(query || chips.length || savedOnly || regulator !== ALL_VALUE || type !== ALL_VALUE || topic !== ALL_VALUE);

  const browsing = !filtered && sort === "latest";
  const [lead, ...rest] = browsing ? list : [];
  const library = browsing ? rest : list;
  const perPage = useMediaQuery("(max-width: 640px)") ? 5 : ITEMS_PER_PAGE;
  const visible = library.slice(0, page * perPage);
  const totalPages = Math.max(1, Math.ceil(library.length / perPage));
  // One run of pictures down the page, so neighbours never match.
  const art = artForList(visible.map((article) => article.slug));
  const focused = list.filter((article) => kinds.get(article.id) === "focused").length;

  useSEO({
    title: "Research: FCA Fines, AML and Enforcement Analysis",
    description: "Analysis of FCA fines, AML fines and enforcement actions from global financial regulators, with charts drawn from the official record.",
    keywords: "FCA fines 2026, AML fines, regulatory fines, enforcement actions, FCA enforcement, sanctions enforcement, regulatory enforcement analysis",
    canonicalPath: "/blog",
    ogType: "website",
    relNext: page < totalPages ? `https://regactions.com/blog?page=${page + 1}` : undefined,
    relPrev: page > 1 ? `https://regactions.com/blog?page=${page - 1}` : undefined,
  });

  useEffect(() => injectStructuredData(generateBlogListSchema()), []);
  useEffect(() => injectStructuredData(generateItemListSchema()), []);

  function updateParams(updates: Record<string, string | null>, keepPage = false) {
    const params = new URLSearchParams(searchParams);
    for (const [key, next] of Object.entries(updates)) {
      if (!next || next === ALL_VALUE) params.delete(key);
      else params.set(key, next);
    }
    if (!keepPage) params.delete("page");
    setSearchParams(params, { preventScrollReset: true, replace: "q" in updates });
  }

  function clearFilters() {
    updateParams({ q: null, month: null, year: null, category: null, regulator: null, type: null, topic: null, saved: null });
  }

  const toggleSaved = (slug: string) => setSaved((current) => (current.includes(slug) ? current.filter((item) => item !== slug) : [...current, slug]));

  return (
    <div className="rj">
      <div className="rj-wrap">
        <PageHead icon={BookOpenText} title="Research" lead="What regulators did, why it matters and what firms should check, with links to the official notices.">
          <div className="rj-search">
            <Search size={20} aria-hidden="true" />
            <input type="search" aria-label="Search research" placeholder="Search research" value={query} onChange={(event) => updateParams({ q: event.target.value })} />
            {query && <button type="button" onClick={() => updateParams({ q: null })} aria-label="Clear search"><X size={16} aria-hidden="true" /></button>}
          </div>
        </PageHead>

        <nav className="rj-topics" aria-label="Research topics">
          <button type="button" aria-pressed={topic === ALL_VALUE} onClick={() => updateParams({ topic: null })}>All research</button>
          {TOPICS.map((item) => (
            <button key={item.key} type="button" aria-pressed={topic === item.key} onClick={() => updateParams({ topic: item.key })}>{item.label}</button>
          ))}
        </nav>

        {topic === "country" && (
          <p className="rj-note rj-topicnote">Regulator guides, country by country. For country risk ratings see <Link to="/countries">Countries</Link>.</p>
        )}

        {lead && <LeadStory article={lead} saved={saved} onToggle={toggleSaved} />}
        <section className="rj-section rj-library" id="rj-library" aria-labelledby="rj-library-title">
          <div className="rj-section__head">
            <h2 id="rj-library-title">{filtered ? "Matching research" : "The library"}</h2>
            <p aria-live="polite" className="rj-count">
              <b>{list.length}</b> {list.length === 1 ? "article" : "articles"}{browsing ? " in total, with " : " found"}
              {browsing ? `${yearlyArticlesMeta.length} yearly FCA reviews below` : ""}
              {query ? `. Focused analysis: ${focused}. Related mentions: ${list.length - focused}.` : ""}
            </p>
          </div>
          <div className="rj-controls">
            <label>
              <span>Regulator</span>
              <select value={regulator} onChange={(event) => updateParams({ regulator: event.target.value })}>
                <option value={ALL_VALUE}>All</option>
                {regulators.map((item) => <option key={item.value} value={item.value}>{item.label} ({item.count})</option>)}
              </select>
            </label>
            <label>
              <span>Type</span>
              <select value={type} onChange={(event) => updateParams({ type: event.target.value })}>
                <option value={ALL_VALUE}>All</option>
                {types.map((item) => <option key={item.value} value={item.value}>{item.label} ({item.count})</option>)}
              </select>
            </label>
            <label>
              <span>Order</span>
              <select value={sort} onChange={(event) => updateParams({ sort: event.target.value === "latest" ? null : event.target.value })}>
                <option value="latest">Newest first</option>
                <option value="oldest">Oldest first</option>
              </select>
            </label>
            {saved.length > 0 && (
              <button type="button" className="rj-textbutton" aria-pressed={savedOnly} onClick={() => updateParams({ saved: savedOnly ? null : "1" })}>
                <Bookmark size={16} aria-hidden="true" />Saved ({saved.length})
              </button>
            )}
            {chips.map((chip) => (
              <button key={chip.key} type="button" className="rj-chip" onClick={() => updateParams({ [chip.key]: null })} aria-label={`Remove filter ${chip.label}`}>
                {chip.label}<X size={14} aria-hidden="true" />
              </button>
            ))}
            {filtered && <button type="button" className="rj-textbutton" onClick={clearFilters}>Clear all filters</button>}
            <div className="rj-view" role="group" aria-label="View">
              <button type="button" aria-pressed={view === "grid"} aria-label="Grid view" onClick={() => updateParams({ view: null }, true)}><Grid2X2 size={16} aria-hidden="true" /></button>
              <button type="button" aria-pressed={view === "list"} aria-label="List view" onClick={() => updateParams({ view: "list" }, true)}><List size={16} aria-hidden="true" /></button>
            </div>
          </div>

          {visible.length === 0 ? (
            <div className="rj-empty">
              <p>No research matches these choices.</p>
              <button type="button" className="rj-button" onClick={clearFilters}>Clear all filters</button>
            </div>
          ) : (
            <div className={`rj-grid rj-grid--${view}`}>
              {visible.map((article, index) => {
                const kind = query ? kinds.get(article.id) : undefined;
                const heading = kind && (index === 0 || kinds.get(visible[index - 1].id) !== kind);
                return [
                  heading && <h3 key={`${kind}-heading`} className="rj-grid__group">{kind === "focused" ? "Focused analysis" : "Related mentions"}</h3>,
                  <StoryCard key={article.id} article={article} art={art[index]} level={query ? "h4" : "h3"} saved={saved} onToggle={toggleSaved} summary />,
                ];
              })}
            </div>
          )}

          {visible.length < library.length && (
            <div className="rj-more">
              <button type="button" className="rj-button" onClick={() => updateParams({ page: String(page + 1) }, true)}>
                Show more ({library.length - visible.length} left)
              </button>
            </div>
          )}
        </section>

        <SectionTabs
          name="rj-more"
          label="More research"
          tabs={[
            ...(browsing ? [{ id: "moving", label: "Moving now", content: <MovingNow /> }] : []),
            { id: "years", label: "FCA fines by year", content: <YearlyReviews /> },
            { id: "themes", label: "Browse by theme", content: <TopicPathways /> },
            { id: "next", label: "Data and email updates", content: <NextSteps /> },
          ]}
        />
      </div>
    </div>
  );
}

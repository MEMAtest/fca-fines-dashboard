import { Layers, MapPin, Search, FileText, X, Grid2X2, List, Bookmark } from "lucide-react";
import { useEffect, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { PageHead, Segmented, SelectField } from "../components/premium/Layout.js";
import { ArticleCard, Featured, NextArticle } from "../components/analysis/ArticleCards.js";
import { NextSteps, TopicPathways, YearlyReviews } from "../components/analysis/LibraryFooter.js";
import { MovingNow } from "../components/analysis/MovingNow.js";
import { TopicStrip } from "../components/analysis/TopicStrip.js";
import { monthLabel } from "../components/analysis/articleSeries.js";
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
import "../styles/premium.css";
import "../styles/analysis.css";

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
    name: "Regulatory enforcement analysis",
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
  const next = rest.slice(0, 3);
  const library = browsing ? rest.slice(3) : list;
  const visible = library.slice(0, page * ITEMS_PER_PAGE);
  const totalPages = Math.max(1, Math.ceil(library.length / ITEMS_PER_PAGE));
  const focused = list.filter((article) => kinds.get(article.id) === "focused").length;

  useSEO({
    title: "Regulatory Fines Analysis: FCA, AML and Global Enforcement",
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
    <div className="px-page an-page">
      <PageHead
        icon={Layers}
        title="Regulatory enforcement analysis"
        lead={`${blogArticles.length} articles and ${yearlyArticlesMeta.length} yearly FCA reviews, written from the enforcement record.`}
      />

      <div className="px-filters an-filters" role="group" aria-label="Filter the analysis">
        <SelectField icon={Layers} label="Topic" value={topic} onChange={(next) => updateParams({ topic: next })}>
          <option value={ALL_VALUE}>All</option>
          {TOPICS.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
        </SelectField>
        <SelectField icon={MapPin} label="Regulator" value={regulator} onChange={(next) => updateParams({ regulator: next })}>
          <option value={ALL_VALUE}>All</option>
          {regulators.map((item) => <option key={item.value} value={item.value}>{item.label} ({item.count})</option>)}
        </SelectField>
        <SelectField icon={FileText} label="Type" value={type} onChange={(next) => updateParams({ type: next })}>
          <option value={ALL_VALUE}>All</option>
          {types.map((item) => <option key={item.value} value={item.value}>{item.label} ({item.count})</option>)}
        </SelectField>
        <div className="px-search an-search">
          <Search size={18} aria-hidden="true" />
          <input type="search" aria-label="Search the analysis" placeholder="Search fines, firms or topics" value={query} onChange={(event) => updateParams({ q: event.target.value })} />
          {query && <button type="button" onClick={() => updateParams({ q: null })} aria-label="Clear search"><X size={16} aria-hidden="true" /></button>}
        </div>
        {saved.length > 0 && (
          <button type="button" className="px-button" aria-pressed={savedOnly} onClick={() => updateParams({ saved: savedOnly ? null : "1" })}>
            <Bookmark size={16} aria-hidden="true" />Saved ({saved.length})
          </button>
        )}
      </div>

      {lead && (
        <div className="an-top">
          <Featured article={lead} saved={saved} onToggle={toggleSaved} />
          <div className="an-top__next">{next.map((article) => <NextArticle key={article.id} article={article} />)}</div>
        </div>
      )}
      {browsing && <MovingNow />}
      {browsing && <TopicStrip articles={blogArticles} onPick={(key) => { updateParams({ topic: key }); document.getElementById("an-library")?.scrollIntoView?.(); }} />}

      <section className="an-library" id="an-library" aria-labelledby="an-library-title">
        <div className="an-library__head">
          <div>
            <h2 id="an-library-title">{filtered ? "Matching analysis" : "More analysis"}</h2>
            <p aria-live="polite" className="an-count">
              <b>{list.length}</b> {list.length === 1 ? "article" : "articles"}{browsing ? " in total" : " found"}
              {query ? `. Focused analysis: ${focused}. Related mentions: ${list.length - focused}.` : ""}
            </p>
          </div>
          <div className="an-library__controls">
            {chips.map((chip) => (
              <button key={chip.key} type="button" className="px-tag an-chip" onClick={() => updateParams({ [chip.key]: null })} aria-label={`Remove filter ${chip.label}`}>
                {chip.label}<X size={14} aria-hidden="true" />
              </button>
            ))}
            {filtered && <button type="button" className="px-link" onClick={clearFilters}>Clear all filters</button>}
            <Segmented label="Sort by date" value={sort} onChange={(next) => updateParams({ sort: next === "latest" ? null : next })} options={[{ value: "latest", label: "Newest" }, { value: "oldest", label: "Oldest" }]} />
            <div className="px-segmented an-view" role="group" aria-label="View">
              <button type="button" aria-pressed={view === "grid"} aria-label="Grid view" onClick={() => updateParams({ view: null }, true)}><Grid2X2 size={16} aria-hidden="true" /></button>
              <button type="button" aria-pressed={view === "list"} aria-label="List view" onClick={() => updateParams({ view: "list" }, true)}><List size={16} aria-hidden="true" /></button>
            </div>
          </div>
        </div>

        {visible.length === 0 ? (
          <div className="px-empty">
            <p>No analysis matches these choices.</p>
            <button type="button" className="px-button" onClick={clearFilters}>Clear all filters</button>
          </div>
        ) : (
          <div className={`an-grid an-grid--${view}`}>
            {visible.map((article, index) => {
              const kind = query ? kinds.get(article.id) : undefined;
              const heading = kind && (index === 0 || kinds.get(visible[index - 1].id) !== kind);
              return [
                heading && <h3 key={`${kind}-heading`} className="an-grid__group">{kind === "focused" ? "Focused analysis" : "Related mentions"}</h3>,
                <ArticleCard key={article.id} article={article} saved={saved} onToggle={toggleSaved} />,
              ];
            })}
          </div>
        )}

        {visible.length < library.length && (
          <div className="an-more">
            <button type="button" className="px-button" onClick={() => updateParams({ page: String(page + 1) }, true)}>
              Show more ({library.length - visible.length} left)
            </button>
          </div>
        )}
      </section>

      <YearlyReviews />
      <TopicPathways />
      <NextSteps />
    </div>
  );
}

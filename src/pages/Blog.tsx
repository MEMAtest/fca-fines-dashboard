import { motion } from "framer-motion";
import { useEffect, useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Activity,
  BookOpen,
  Bookmark,
  Calendar,
  ChevronRight,
  Clock,
  ExternalLink,
  Filter,
  Grid2X2,
  List,
  Mail,
  Search,
  TrendingUp,
  X,
} from "lucide-react";
import { DigestSubscribeForm } from "../components/DigestSubscribeForm.js";
import { yearlyFCAData } from "../components/YearlyArticleCharts.js";
import { searchResearchArticles } from "../data/researchSearch.js";
import { injectStructuredData, useSEO } from "../hooks/useSEO.js";
import { REGULATOR_COUNT } from "../constants/site.js";
import {
  ALL_VALUE,
  ITEMS_PER_PAGE,
  LIVE_REGULATOR_COUNT,
  QUICK_FILTERS,
  RECENT_MONTHS,
  TOPIC_PATHWAYS,
  articleCorpus,
  blogArticles,
  byNewestArticle,
  byOldestArticle,
  countMatches,
  detectRegulators,
  formatYearlyCurrency,
  getCategoryOptions,
  getRegulatorOptions,
  getTopicCounts,
  getTypeOptions,
  getYearOptions,
  inferContentType,
  yearlyArticlesMeta,
  type BlogArticle,
  type FilterOption,
  type SortMode,
  type ViewMode,
  blogArticlesMeta,
  byNewestMeta,
} from "./blogListing.js";
import "../styles/blog.css";

const MotionLink = motion.create(Link);
function generateItemListSchema() {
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

function generateBlogListSchema() {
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

function FilterButton({
  option,
  active,
  onClick,
}: {
  option: FilterOption;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={`insights-filter-option${active ? " insights-filter-option--active" : ""}`}
      onClick={onClick}
    >
      <span>{option.label}</span>
      <span>{option.count}</span>
    </button>
  );
}

function ArticleCard({
  article,
  index,
  viewMode,
}: {
  article: BlogArticle;
  index: number;
  viewMode: ViewMode;
}) {
  return (
    <MotionLink
      key={article.id}
      to={`/blog/${article.slug}`}
      className={`blog-card insights-article-card${viewMode === "list" ? " insights-article-card--list" : ""}`}
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: Math.min(index * 0.04, 0.2) }}
      itemScope
      itemType="https://schema.org/Article"
    >
      <div className="blog-card-header">
        <span className="blog-card-category" itemProp="articleSection">
          {article.category}
        </span>
        {article.featured && <span className="blog-card-featured-badge">Featured</span>}
      </div>
      <div className="blog-card-icon-wrapper">{article.icon}</div>
      <h3 className="blog-card-title" itemProp="headline">
        {article.title}
      </h3>
      <p className="blog-card-excerpt" itemProp="description">
        {article.excerpt}
      </p>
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
      </div>
      <span className="blog-card-cta" aria-label={`Read article: ${article.title}`}>
        Read article
        <ChevronRight size={16} />
      </span>
    </MotionLink>
  );
}

export function Blog() {
  const [searchParams, setSearchParams] = useSearchParams();
  const query = searchParams.get("q") || "";
  const selectedMonth = searchParams.get("month") || ALL_VALUE;
  const selectedCategory = searchParams.get("category") || ALL_VALUE;
  const selectedRegulator = searchParams.get("regulator") || ALL_VALUE;
  const selectedType = searchParams.get("type") || ALL_VALUE;
  const selectedYear = searchParams.get("year") || ALL_VALUE;
  const sortMode: SortMode = searchParams.get("sort") === "oldest" ? "oldest" : "latest";
  const viewMode: ViewMode = searchParams.get("view") === "list" ? "list" : "grid";
  const currentPage = Math.max(1, parseInt(searchParams.get("page") || "1", 10));

  const categoryOptions = useMemo(() => getCategoryOptions(blogArticles), []);
  const regulatorOptions = useMemo(() => getRegulatorOptions(blogArticles), []);
  const yearOptions = useMemo(() => getYearOptions(blogArticles), []);
  const typeOptions = useMemo(() => getTypeOptions(blogArticles), []);
  const topicCounts = useMemo(() => getTopicCounts(blogArticles), []);
  const featuredCount = countMatches(blogArticles, (article) => Boolean(article.featured));

  const filteredArticles = useMemo(() => {
    const searchHits = query ? searchResearchArticles(blogArticles, query) : [];
    const searchIds = new Set(searchHits.map((hit) => hit.article.id));
    const searchHitById = new Map(searchHits.map((hit) => [hit.article.id, hit]));
    const filtered = blogArticles.filter((article) => {
      if (query && !searchIds.has(article.id)) return false;
      const corpus = articleCorpus(article);
      if (selectedMonth !== ALL_VALUE && !article.dateISO.startsWith(selectedMonth)) return false;
      if (selectedYear !== ALL_VALUE && !article.dateISO.startsWith(selectedYear)) return false;
      if (selectedCategory !== ALL_VALUE && article.category !== selectedCategory) return false;
      if (selectedRegulator !== ALL_VALUE && !detectRegulators(article).includes(selectedRegulator)) {
        return false;
      }
      if (selectedType !== ALL_VALUE && inferContentType(article) !== selectedType) return false;
      return true;
    });
    return filtered.sort((left, right) => {
      if (query) {
        const leftHit = searchHitById.get(left.id);
        const rightHit = searchHitById.get(right.id);
        if (leftHit?.kind !== rightHit?.kind) return leftHit?.kind === "focused" ? -1 : 1;
        if ((leftHit?.score ?? 0) !== (rightHit?.score ?? 0)) {
          return (rightHit?.score ?? 0) - (leftHit?.score ?? 0);
        }
      }
      return sortMode === "oldest" ? byOldestArticle(left, right) : byNewestArticle(left, right);
    });
  }, [query, selectedMonth, selectedYear, selectedCategory, selectedRegulator, selectedType, sortMode]);

  const researchSearchHits = useMemo(
    () => (query ? searchResearchArticles(blogArticles, query) : []),
    [query],
  );
  const researchKindById = useMemo(
    () => new Map(researchSearchHits.map((hit) => [hit.article.id, hit.kind])),
    [researchSearchHits],
  );
  const focusedResearchCount = filteredArticles.filter(
    (article) => researchKindById.get(article.id) === "focused",
  ).length;
  const relatedResearchCount = filteredArticles.filter(
    (article) => researchKindById.get(article.id) === "related",
  ).length;

  // Search results are an evidence list rather than a promotional feed. Keep
  // every result in the labelled groups; the featured treatment is reserved
  // for the normal browse view.
  const leadArticle = query ? undefined : filteredArticles[0];
  const gridArticles = query ? filteredArticles : filteredArticles.slice(1);
  const totalPages = Math.max(1, Math.ceil(gridArticles.length / ITEMS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedArticles = gridArticles.slice(
    (safePage - 1) * ITEMS_PER_PAGE,
    safePage * ITEMS_PER_PAGE,
  );
  const hasActiveFilters = [
    query,
    selectedMonth !== ALL_VALUE ? selectedMonth : "",
    selectedCategory !== ALL_VALUE ? selectedCategory : "",
    selectedRegulator !== ALL_VALUE ? selectedRegulator : "",
    selectedType !== ALL_VALUE ? selectedType : "",
    selectedYear !== ALL_VALUE ? selectedYear : "",
  ].some(Boolean);

  const baseUrl = "https://regactions.com";
  const relNext =
    safePage < totalPages ? `${baseUrl}/blog?page=${safePage + 1}` : undefined;
  const relPrev =
    safePage > 1 ? `${baseUrl}/blog?page=${safePage - 1}` : undefined;

  useSEO({
    title: "RegActions Blog | Regulatory Enforcement Analysis & Insights",
    description:
      "Expert analysis of regulator fines, biggest penalties, enforcement trends, and compliance guidance across global financial regulators.",
    keywords:
      "regulatory insights, enforcement intelligence, FCA fines 2026, Consumer Duty enforcement, AML fines, sanctions enforcement, regulator analysis",
    canonicalPath: "/blog",
    ogType: "website",
    relNext,
    relPrev,
  });

  useEffect(() => {
    const cleanup = injectStructuredData(generateBlogListSchema());
    return cleanup;
  }, []);

  useEffect(() => {
    const cleanup = injectStructuredData(generateItemListSchema());
    return cleanup;
  }, []);

  function updateParams(updates: Record<string, string | null>) {
    const next = new URLSearchParams(searchParams);
    Object.entries(updates).forEach(([key, value]) => {
      if (!value || value === ALL_VALUE) next.delete(key);
      else next.set(key, value);
    });
    next.delete("page");
    setSearchParams(next);
  }

  function goToPage(page: number) {
    const next = new URLSearchParams(searchParams);
    if (page <= 1) next.delete("page");
    else next.set("page", String(page));
    setSearchParams(next);
  }

  function clearFilters() {
    const next = new URLSearchParams();
    if (sortMode !== "latest") next.set("sort", sortMode);
    if (viewMode !== "grid") next.set("view", viewMode);
    setSearchParams(next);
  }

  return (
    <div className="blog-page insights-page">
      <section className="insights-header" aria-labelledby="insights-heading">
        <div>
          <p className="insights-eyebrow">Research</p>
          <h1 id="insights-heading">Regulatory Insights</h1>
          <p className="blog-hero-subtitle">
            Expert analysis and intelligence on regulatory enforcement, fines,
            supervisory action, and compliance trends across{" "}
            <strong>{REGULATOR_COUNT}</strong> global regulators.
          </p>
        </div>
        <div className="insights-header__metrics" aria-label="Insights coverage">
          <span>{blogArticles.length} insights</span>
          <span>{LIVE_REGULATOR_COUNT} live regulators</span>
          <span>{RECENT_MONTHS[0].count} in {RECENT_MONTHS[0].label}</span>
        </div>
      </section>

      <section className="insights-toolbar" aria-label="Insights search and shortcuts">
        <label className="insights-search">
          <Search size={18} aria-hidden="true" />
          <span className="sr-only">Search insights</span>
          <input
            value={query}
            onChange={(event) => updateParams({ q: event.target.value })}
            placeholder="Search insights, topics or regulators..."
            type="search"
          />
          {query && (
            <button
              type="button"
              className="insights-search__clear"
              onClick={() => updateParams({ q: null })}
              aria-label="Clear search"
            >
              <X size={16} />
            </button>
          )}
        </label>
        <div className="insights-quick-filters" aria-label="Quick filters">
          {QUICK_FILTERS.map((filter) => (
            <button
              key={filter.label}
              type="button"
              className="insights-chip"
              onClick={() => updateParams(filter.updates)}
            >
              {filter.label}
            </button>
          ))}
        </div>
      </section>

      <div className="insights-shell">
        <aside className="insights-sidebar" aria-label="Insights filters">
          <div className="insights-sidebar__inner">
          <div className="insights-panel insights-panel--filters">
            <div className="insights-panel__header">
              <h2>
                <Filter size={16} />
                Filters
              </h2>
              {hasActiveFilters && (
                <button type="button" onClick={clearFilters}>
                  Clear all
                </button>
              )}
            </div>

            <div className="insights-filter-group">
              <h3>Category</h3>
              <FilterButton
                option={{ label: "All categories", value: ALL_VALUE, count: blogArticles.length }}
                active={selectedCategory === ALL_VALUE}
                onClick={() => updateParams({ category: null })}
              />
              {categoryOptions.map((option) => (
                <FilterButton
                  key={option.value}
                  option={option}
                  active={selectedCategory === option.value}
                  onClick={() => updateParams({ category: option.value })}
                />
              ))}
            </div>

            <div className="insights-filter-group">
              <h3>Regulator</h3>
              <FilterButton
                option={{ label: "All regulators", value: ALL_VALUE, count: blogArticles.length }}
                active={selectedRegulator === ALL_VALUE}
                onClick={() => updateParams({ regulator: null })}
              />
              {regulatorOptions.slice(0, 8).map((option) => (
                <FilterButton
                  key={option.value}
                  option={option}
                  active={selectedRegulator === option.value}
                  onClick={() => updateParams({ regulator: option.value })}
                />
              ))}
            </div>

            <div className="insights-filter-group">
              <h3>Year</h3>
              <FilterButton
                option={{ label: "All years", value: ALL_VALUE, count: blogArticles.length }}
                active={selectedYear === ALL_VALUE}
                onClick={() => updateParams({ year: null })}
              />
              {yearOptions.map((option) => (
                <FilterButton
                  key={option.value}
                  option={option}
                  active={selectedYear === option.value}
                  onClick={() => updateParams({ year: option.value, month: null })}
                />
              ))}
            </div>

            <div className="insights-filter-group">
              <h3>Content type</h3>
              <FilterButton
                option={{ label: "All content", value: ALL_VALUE, count: blogArticles.length }}
                active={selectedType === ALL_VALUE}
                onClick={() => updateParams({ type: null })}
              />
              {typeOptions.map((option) => (
                <FilterButton
                  key={option.value}
                  option={option}
                  active={selectedType === option.value}
                  onClick={() => updateParams({ type: option.value })}
                />
              ))}
            </div>
          </div>
          </div>
        </aside>

        <section className="insights-main" aria-labelledby="latest-heading">
          {leadArticle ? (
            <MotionLink
              to={`/blog/${leadArticle.slug}`}
              className="blog-card blog-card--featured insights-lead-card"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
              itemScope
              itemType="https://schema.org/Article"
            >
              <div className="insights-lead-card__content">
                <span className="blog-card-featured-badge">
                  <Bookmark size={14} />
                  Featured
                </span>
                <span className="blog-card-category" itemProp="articleSection">
                  {leadArticle.category}
                </span>
                <h2 id="latest-heading" itemProp="headline">
                  {leadArticle.title}
                </h2>
                <p itemProp="description">{leadArticle.excerpt}</p>
                <div className="blog-card-meta">
                  <span className="blog-card-meta-item">
                    <Calendar size={14} />
                    <time dateTime={leadArticle.dateISO} itemProp="datePublished">
                      {leadArticle.date}
                    </time>
                  </span>
                  <span className="blog-card-meta-item">
                    <Clock size={14} />
                    {leadArticle.readTime}
                  </span>
                  <span className="blog-card-meta-item">{inferContentType(leadArticle)}</span>
                </div>
                <span className="blog-card-cta">
                  Read article
                  <ChevronRight size={16} />
                </span>
              </div>
              <div className="insights-lead-card__visual" aria-hidden="true">
                {leadArticle.icon}
                <span>{leadArticle.dateISO.slice(0, 7)}</span>
              </div>
            </MotionLink>
          ) : (
            <div className="insights-empty-state">
              <h2>No insights match these filters</h2>
              <p>Clear filters or search for a broader enforcement topic.</p>
              <button type="button" onClick={clearFilters}>
                Clear all filters
              </button>
            </div>
          )}

          <div className="insights-results-heading">
            <h2>All Enforcement Intelligence</h2>
            <p>
              Browse source-led analysis across regulators, sectors, themes,
              jurisdictions and enforcement outcomes.
            </p>
            {query && (
              <p aria-live="polite">
                <strong>Focused analysis:</strong> {focusedResearchCount} · <strong>Related mentions:</strong> {relatedResearchCount}
              </p>
            )}
          </div>

          <div className="insights-results-bar">
            <p>
              <strong>{filteredArticles.length}</strong> insights found
            </p>
            <div className="insights-results-controls">
              <label>
                Sort by
                <select
                  value={sortMode}
                  onChange={(event) => updateParams({ sort: event.target.value })}
                >
                  <option value="latest">Latest</option>
                  <option value="oldest">Oldest</option>
                </select>
              </label>
              <div className="insights-view-toggle" aria-label="View mode">
                <button
                  type="button"
                  className={viewMode === "grid" ? "active" : ""}
                  onClick={() => updateParams({ view: "grid" })}
                  aria-label="Grid view"
                >
                  <Grid2X2 size={16} />
                </button>
                <button
                  type="button"
                  className={viewMode === "list" ? "active" : ""}
                  onClick={() => updateParams({ view: "list" })}
                  aria-label="List view"
                >
                  <List size={16} />
                </button>
              </div>
            </div>
          </div>

          <div className={`blog-grid insights-grid insights-grid--${viewMode}`}>
            {paginatedArticles.map((article, index) => {
              const kind = query ? researchKindById.get(article.id) : undefined;
              const previous = index > 0 && query
                ? researchKindById.get(paginatedArticles[index - 1].id)
                : undefined;
              return (
                <div className="insights-search-result" key={article.id}>
                  {kind && kind !== previous && (
                    <div className="insights-search-group-heading">
                      <h3>{kind === "focused" ? "Focused analysis" : "Related mentions"}</h3>
                      <p>
                        {kind === "focused"
                          ? "Direct title, topic or keyword matches."
                          : "Useful context where the topic appears in the analysis."}
                      </p>
                    </div>
                  )}
                  <ArticleCard
                    article={article}
                    index={index}
                    viewMode={viewMode}
                  />
                </div>
              );
            })}
          </div>

          {totalPages > 1 && (
            <nav className="blog-pagination" aria-label="Blog articles pagination">
              <button
                className="blog-pagination__btn"
                disabled={safePage <= 1}
                onClick={() => goToPage(safePage - 1)}
              >
                Previous
              </button>
              {Array.from({ length: totalPages }, (_, index) => index + 1).map((page) => (
                <button
                  key={page}
                  className={`blog-pagination__btn${page === safePage ? " blog-pagination__btn--active" : ""}`}
                  onClick={() => goToPage(page)}
                  aria-current={page === safePage ? "page" : undefined}
                >
                  {page}
                </button>
              ))}
              <button
                className="blog-pagination__btn"
                disabled={safePage >= totalPages}
                onClick={() => goToPage(safePage + 1)}
              >
                Next
              </button>
            </nav>
          )}
        </section>

        <aside className="insights-right-rail" aria-label="Insights intelligence modules">
          <div className="insights-panel">
            <h2>
              <TrendingUp size={18} />
              Trending topics
            </h2>
            <div className="insights-topic-list">
              {topicCounts.map((topic) => (
                <button
                  key={topic.label}
                  type="button"
                  onClick={() => updateParams({ q: topic.terms[0], month: null })}
                >
                  <span>{topic.label}</span>
                  <strong>{topic.count}</strong>
                </button>
              ))}
            </div>
          </div>

          <div className="insights-panel">
            <h2>
              <Activity size={18} />
              Regulatory pulse
            </h2>
            <div className="insights-pulse-list">
              {RECENT_MONTHS.map((month) => (
                <div key={month.value}>
                  <strong>{month.count}</strong>
                  <span>published in {month.label}</span>
                </div>
              ))}
              <div>
                <strong>{featuredCount}</strong>
                <span>Featured analyses</span>
              </div>
            </div>
            <Link className="insights-panel-link" to="/regulators">
              See all regulators
              <ExternalLink size={14} />
            </Link>
          </div>

          <div className="insights-panel">
            <h2>
              <BookOpen size={18} />
              Board pack
            </h2>
            <p>
              Convert enforcement themes into board-ready context, risk prompts,
              and source-backed review packs.
            </p>
            <Link className="insights-panel-link" to="/board-pack">
              Build a board pack
              <ChevronRight size={14} />
            </Link>
          </div>

          <div className="insights-panel insights-panel--newsletter">
            <h2>
              <Mail size={18} />
              Stay ahead
            </h2>
            <DigestSubscribeForm
              compact
              defaultFrequency="weekly"
              source="insights_page_right_rail"
            />
          </div>
        </aside>
      </div>

      <section className="yearly-analysis-section" aria-labelledby="yearly-heading">
        <div className="blog-section-header">
          <h2 id="yearly-heading">
            FCA Fines by Year: Professional Analysis 2013-2025
          </h2>
          <p>
            In-depth regulatory analysis with data visualisations for each
            enforcement year
          </p>
        </div>

        <div className="yearly-analysis-grid">
          {yearlyArticlesMeta.map((article, index) => {
            const yearData = yearlyFCAData[article.year];
            return (
              <MotionLink
                key={article.year}
                to={`/blog/${article.slug}`}
                className="yearly-card"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: index * 0.05 }}
              >
                <h3 className="yearly-card-year">{article.year}</h3>
                <div className="yearly-card-stats">
                  <div className="yearly-card-stat">
                    <div className="yearly-card-stat-value">
                      {formatYearlyCurrency(yearData?.totalAmount || 0)}
                    </div>
                    <div className="yearly-card-stat-label">Total Fines</div>
                  </div>
                  <div className="yearly-card-stat">
                    <div className="yearly-card-stat-value">
                      {yearData?.totalFines || 0}
                    </div>
                    <div className="yearly-card-stat-label">Fines</div>
                  </div>
                </div>
                <p className="yearly-card-highlight">
                  Largest:{" "}
                  {yearData?.largestFine.firm.split(/[\s,]+/).slice(0, 3).join(" ")}{" "}
                  - {formatYearlyCurrency(yearData?.largestFine.amount || 0)}
                </p>
              </MotionLink>
            );
          })}
        </div>
      </section>

      <section className="blog-seo-section">
        <div className="blog-seo-content">
          <h2>About RegActions Enforcement Intelligence</h2>
          <p>
            <strong>RegActions</strong> tracks enforcement intelligence across{" "}
            <strong>{REGULATOR_COUNT}</strong> global financial regulators,
            including FCA, BaFin, SEC, AMF, SFC, MAS, and more.
          </p>
          <p>
            Use the <Link to="/regulators">interactive dashboard</Link> to search
            enforcement actions across regulators, filter by year, firm, breach
            category, and export data for compliance reporting.
          </p>
        </div>
      </section>

      <section className="insights-pathways" aria-labelledby="topic-pathways-heading">
        <div className="insights-pathways__header">
          <p className="insights-eyebrow">Topic pathways</p>
          <h2 id="topic-pathways-heading">Explore enforcement themes by use case</h2>
          <p>
            Start with the latest insight, then move into the underlying data,
            regulator hubs, board reporting, or advisory support.
          </p>
        </div>
        <div className="insights-pathways__grid">
          {TOPIC_PATHWAYS.map((pathway) => (
            <article className="insights-pathway-card" key={pathway.title}>
              <div className="insights-pathway-card__head">
                <span className="insights-pathway-card__icon" aria-hidden="true">
                  {pathway.icon}
                </span>
                <div>
                  <h3>{pathway.title}</h3>
                  <p>{pathway.description}</p>
                </div>
              </div>
              <ul className="insights-pathway-links">
                {pathway.links.map((link) => (
                  <li key={link.label}>
                    {link.to ? (
                      <Link to={link.to}>
                        <span>
                          <strong>{link.label}</strong>
                          <small>{link.description}</small>
                        </span>
                        <ChevronRight size={16} aria-hidden="true" />
                      </Link>
                    ) : (
                      <a
                        href={link.href}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <span>
                          <strong>{link.label}</strong>
                          <small>{link.description}</small>
                        </span>
                        <ExternalLink size={16} aria-hidden="true" />
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </section>

      <section className="blog-cta-section">
        <div className="blog-cta-content">
          <h2>Search the Complete Enforcement Database</h2>
          <p>
            Access regulator hubs and enforcement data across{" "}
            <strong>{REGULATOR_COUNT}</strong> global regulators from 2013-2026.
          </p>
          <Link className="blog-cta-button" to="/regulators">
            Explore All Regulators
            <ExternalLink size={18} />
          </Link>
        </div>
      </section>

    </div>
  );
}

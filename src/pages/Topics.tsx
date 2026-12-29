import { Link } from "react-router-dom";
import { plural } from "../utils/plural.js";
import { topicClusters } from "../data/topicClusters.js";
import { useSEO } from "../hooks/useSEO.js";
import "../styles/topics-flat.css";

const DATA_HUBS = [
  {
    tag: "Breach types",
    title: "Breach types",
    body: "See which breaches lead to the most fines and the largest totals.",
    meta: "Market abuse, AML, principles",
    to: "/breaches",
  },
  {
    tag: "Cyber and resilience",
    title: "Cyber enforcement",
    body: "Cyber, data-breach, IT-risk and operational-resilience cases, each with its official source.",
    meta: "Cases from all regulators",
    to: "/breaches/cyber-operational-resilience",
  },
  {
    tag: "Yearly view",
    title: "Fines by year",
    body: "Compare the number and value of FCA fines across years.",
    meta: "2013–2026",
    to: "/years",
  },
  {
    tag: "Industries",
    title: "Fines by industry",
    body: "See which industries get fined, where, and what for.",
    meta: "Every regulator we cover",
    to: "/sectors",
  },
  {
    tag: "Firm pages",
    title: "Top firms and individuals",
    body: "See who has been fined the most, and what for.",
    meta: "Totals + history",
    to: "/firms",
  },
];

export function Topics() {
  useSEO({
    title: "RegActions Topics | Breaches, Years, Sectors & Firm Pages",
    description:
      "Browse enforcement actions by breach type, year, sector, or firm. Explore hub pages and jump into the interactive dashboard for deeper analysis.",
    keywords:
      "RegActions topics, regulatory fines by breach, regulatory fines by year, enforcement actions by firm, regulatory fines by sector",
    canonicalPath: "/topics",
    ogType: "website",
  });

  return (
    <div className="hub-two-col">
      <aside className="hub-rail">
        <div className="hub-rail__inner">
          <div className="hub-rail__label">Topics</div>
          <nav className="hub-rail__nav" aria-label="Topic guides">
            {topicClusters.map((cluster) => (
              <Link key={cluster.slug} to={`/topics/${cluster.slug}`} className="hub-rail__item">
                {cluster.eyebrow}
              </Link>
            ))}
          </nav>
          <div className="hub-rail__divider" />
          <div className="hub-rail__actions">
            <Link to="/regulators" className="hub-rail__action">
              All regulators
            </Link>
            <Link to="/blog" className="hub-rail__action">
              Read research
            </Link>
          </div>
        </div>
      </aside>

      <div className="hub-main">
        <h1 className="hub-main__title">Explore enforcement topics</h1>
        <p className="hub-main__lede">
          Guides to the subjects regulators act on most, and lists of fines by breach, year, sector and
          firm.
        </p>

        <div className="hub-section-head">
          <span className="hub-section-head__num">01</span>
          <h2 id="topic-clusters-heading">Topic guides</h2>
          <span className="hub-section-head__rule" />
        </div>
        <div className="topic-cluster-cards" aria-labelledby="topic-clusters-heading">
          {topicClusters.map((cluster) => (
            <Link key={cluster.slug} to={`/topics/${cluster.slug}`} className="topic-cluster-card">
              <div className="topic-cluster-card__top">
                <span className="topic-cluster-card__eyebrow">{cluster.eyebrow}</span>
                <span className="topic-cluster-card__meta">
                  {plural(cluster.primaryArticles.length, "article")}
                </span>
              </div>
              <div className="topic-cluster-card__title">{cluster.title}</div>
              <p className="topic-cluster-card__body">{cluster.description}</p>
              <span className="topic-cluster-card__cta">Open guide &rarr;</span>
            </Link>
          ))}
        </div>

        <div className="hub-section-head">
          <span className="hub-section-head__num">02</span>
          <h2 id="data-hubs-heading">Browse the fines</h2>
          <span className="hub-section-head__rule" />
        </div>
        <div className="data-hub-row" aria-labelledby="data-hubs-heading">
          {DATA_HUBS.map((hub) => (
            <Link key={hub.to} to={hub.to} className="data-hub-cell">
              <span className="data-hub-cell__tag">{hub.tag}</span>
              <span className="data-hub-cell__title">{hub.title}</span>
              <span className="data-hub-cell__body">{hub.body}</span>
              <span className="data-hub-cell__meta">{hub.meta}</span>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}

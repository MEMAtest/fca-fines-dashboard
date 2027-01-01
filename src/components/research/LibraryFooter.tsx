/** Below the library: yearly reviews, ways into the topics, and the next things to do. */
import { ChevronRight, ExternalLink } from "lucide-react";
import { Link } from "react-router-dom";
import { DigestSubscribeForm } from "../DigestSubscribeForm.js";
import { REGULATOR_COUNT } from "../../constants/site.js";
import { analysisSeries } from "../../data/analysisSeries.js";
import { TOPIC_PATHWAYS, yearlyArticlesMeta } from "../../pages/blogListing.js";
import { ArticleVisual } from "./ArticleVisual.js";
import { formatValue } from "./articleSeries.js";

export function YearlyReviews() {
  const { fcaFines } = analysisSeries;
  return (
    <section className="rj-section yearly-analysis-section" aria-labelledby="yearly-heading">
      <div className="rj-section__head">
        <h2 id="yearly-heading">FCA fines by year, 2013 to {yearlyArticlesMeta[0].year}</h2>
        <p>One review for each year. The small charts show the number of fines month by month.</p>
      </div>
      <div className="rj-years">
        {yearlyArticlesMeta.map((article) => {
          const index = fcaFines.years.indexOf(article.year);
          return (
            <Link key={article.year} to={`/blog/${article.slug}`} className="yearly-card">
              <h3 className="yearly-card-year">{article.year}</h3>
              {index >= 0 && (
                <p className="yearly-card-stats">
                  <b>{formatValue(fcaFines.amounts[index], "pounds")}</b> from {fcaFines.counts[index]} fines
                </p>
              )}
              <ArticleVisual article={{ slug: article.slug, category: "Yearly review", dateISO: article.dateISO }} size="thumb" />
            </Link>
          );
        })}
      </div>
    </section>
  );
}

export function TopicPathways() {
  return (
    <section className="rj-section insights-pathways rj-pathways" aria-labelledby="topic-pathways-heading">
      <div className="rj-section__head">
        <h2 id="topic-pathways-heading">Browse by topic</h2>
        <p>Start with the research, then move into the data, regulator pages or a board pack. <Link to="/topics">View all topics</Link></p>
      </div>
      <div className="rj-pathways__grid">
        {TOPIC_PATHWAYS.map((pathway) => (
          <article className="insights-pathway-card" key={pathway.title}>
            <h3>{pathway.title}</h3>
            <p>{pathway.description}</p>
            <ul>
              {pathway.links.map((link) => (
                <li key={link.label}>
                  {link.to
                    ? <Link to={link.to}>{link.label}<ChevronRight size={15} aria-hidden="true" /></Link>
                    : <a href={link.href} target="_blank" rel="noopener noreferrer">{link.label}<ExternalLink size={15} aria-hidden="true" /></a>}
                </li>
              ))}
            </ul>
          </article>
        ))}
      </div>
    </section>
  );
}

export function NextSteps() {
  return (
    <div className="rj-section rj-next">
      <section aria-labelledby="rj-data-title">
        <h2 id="rj-data-title">Check the record yourself</h2>
        <p>
          Every chart here comes from our enforcement record of {REGULATOR_COUNT} regulators. Search the cases,
          filter by year, firm or subject, and export what you need with a free sign-up.
        </p>
        <p className="rj-next__actions">
          <Link className="rj-button rj-button--solid" to="/regulators">Explore all regulators</Link>
          <Link className="rj-button" to="/board-pack">Build a board pack</Link>
        </p>
      </section>
      <section aria-labelledby="rj-digest-title">
        <h2 id="rj-digest-title">Get new research by email</h2>
        <DigestSubscribeForm compact defaultFrequency="weekly" source="insights_page_right_rail" />
      </section>
    </div>
  );
}

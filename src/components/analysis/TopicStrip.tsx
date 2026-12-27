import { ChevronRight, Globe2, Landmark, Layers, LineChart, ShieldAlert, Users, type LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";
import { IconTile } from "../premium/Layout.js";
import { analysisSeries as data } from "../../data/analysisSeries.js";
import { TOPICS, topicOf, type BlogArticle, type TopicKey } from "../../pages/blogListing.js";

const sumByYear = (rows: number[][]) => data.years.map((_, index) => rows.reduce((total, row) => total + (row[index] ?? 0), 0));

const DRAWINGS: Record<TopicKey, { icon: LucideIcon; values: () => number[]; shows: string }> = {
  fca: { icon: Landmark, values: () => data.regulatorYears.FCA ?? [], shows: "FCA actions by year" },
  crime: { icon: ShieldAlert, values: () => data.subjectYears.AML ?? [], shows: "Money laundering actions by year" },
  conduct: { icon: Users, values: () => data.subjectYears.CUSTOMERS ?? [], shows: "Customer and conduct actions by year" },
  markets: { icon: LineChart, values: () => data.subjectYears.MARKET_ABUSE ?? [], shows: "Market abuse actions by year" },
  guides: { icon: Globe2, values: () => sumByYear(Object.values(data.regulatorYears)), shows: "Actions by the guide regulators, by year" },
  roundups: { icon: Layers, values: () => Object.values(data.allMonths).flat().slice(0, 12 + Number(data.updated.slice(5, 7)) - 1), shows: "All actions by month, last two years" },
};

function Bars({ values }: { values: number[] }) {
  const peak = Math.max(...values, 1);
  return (
    <span className="an-minibars" aria-hidden="true">
      {values.map((value, index) => <i key={index} style={{ height: `${(value / peak) * 100}%` }} />)}
    </span>
  );
}

export function TopicStrip({ articles, onPick }: { articles: BlogArticle[]; onPick: (topic: TopicKey) => void }) {
  return (
    <section className="px-panel an-topics" aria-labelledby="an-topics-title">
      <div className="an-section-head">
        <div>
          <h2 id="an-topics-title">Explore by topic</h2>
          <p>Small charts run from 2019, with {data.thisYear} so far.</p>
        </div>
        <Link className="px-button px-button--small" to="/topics">View all topics<ChevronRight size={15} aria-hidden="true" /></Link>
      </div>
      <ul>
        {TOPICS.map((topic) => {
          const drawing = DRAWINGS[topic.key];
          const count = articles.filter((article) => topicOf(article) === topic.key).length;
          return (
            <li key={topic.key}>
              <button type="button" onClick={() => onPick(topic.key)}>
                <span className="an-topic__head">
                  <IconTile icon={drawing.icon} size="sm" />
                  <span><strong>{topic.label}</strong><small>{count} {count === 1 ? "article" : "articles"}</small></span>
                </span>
                <Bars values={drawing.values()} />
                <small>{drawing.shows}</small>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

import { ArrowRight, BellRing, BookOpenText, Braces, Database, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import RegulatorMark from "../components/RegulatorMark.js";
import { COVERAGE_EXTENSIONS, UPCOMING_COVERAGE } from "../data/regionalCoverage.js";
import { LIVE_REGULATOR_NAV_ITEMS } from "../data/regulatorCoverage.js";
import { useSEO } from "../hooks/useSEO.js";
import "../styles/Roadmap.css";

/**
 * What is live, what is next and what we have finished. Regulator lists are
 * read from the coverage data, so a regulator leaves "Coming next" as soon as
 * it goes live. This page used to show live regulators as "Planned".
 */
const IN_PROGRESS = [
  {
    icon: BellRing,
    title: "Better search results and alerts",
    body: "Closer matches when you search by topic, and fewer irrelevant email alerts.",
  },
];

const DELIVERED = [
  {
    icon: Braces,
    title: "Data API",
    body: "Approved organisations can use our enforcement and country-risk data in their own systems.",
    to: "/developers",
    cta: "Read the API guide",
  },
  {
    icon: BookOpenText,
    title: "Saved and shared board packs",
    body: "Save a draft without an account, or share a read-only copy that expires.",
    to: "/board-pack",
    cta: "Build a board pack",
  },
  {
    icon: Database,
    title: "Printable pages and downloads",
    body: "Print or save regulator and country pages as PDF, and download records as a spreadsheet with a free email sign-up.",
    to: "/regulators",
    cta: "Choose a regulator",
  },
  {
    icon: Sparkles,
    title: "Articles and case pages",
    body: "Read what happened in a case, with a link to the official source and a note when a figure is still being checked.",
    to: "/blog",
    cta: "Read our research",
  },
];

const LIVE = [...LIVE_REGULATOR_NAV_ITEMS].sort((a, b) => a.code.localeCompare(b.code));

export function Roadmap() {
  useSEO({
    title: "Platform Roadmap | Regulator Coverage and Product Delivery",
    description:
      "See which financial regulators RegActions covers today, which ones are coming next and what we have finished recently.",
    canonicalPath: "/roadmap",
  });

  return (
    <div className="roadmap-page">
      <header className="roadmap-hero">
        <h1>Roadmap</h1>
        <p>
          <strong>{LIVE.length}</strong> regulators are live. <strong>{UPCOMING_COVERAGE.length}</strong> more are planned.
        </p>
      </header>

      <div className="roadmap-body">
        <section aria-labelledby="roadmap-next">
          <h2 id="roadmap-next">Coming next</h2>
          <p>We add a regulator once we can read its official records reliably, so we do not promise dates.</p>
          <div className="roadmap-cards">
            {IN_PROGRESS.map(({ icon: Icon, title, body }) => (
              <article className="roadmap-card" key={title}>
                <Icon size={20} aria-hidden="true" />
                <h3>{title}</h3>
                <p>{body}</p>
              </article>
            ))}
          </div>
          <h3>New regulators</h3>
          <ul className="roadmap-list" data-testid="roadmap-upcoming">
            {UPCOMING_COVERAGE.map((item) => (
              <li key={`${item.country}-${item.regulator}`}><strong>{item.country}</strong><span>{item.regulator}</span></li>
            ))}
          </ul>
          <p>
            We also plan to add further records from{" "}
            {COVERAGE_EXTENSIONS.map((item) => `${item.regulator} (${item.country})`).join(" and ")}, which are already live.
          </p>
        </section>

        <section aria-labelledby="roadmap-done">
          <h2 id="roadmap-done">Finished in 2026</h2>
          <div className="roadmap-cards">
            {DELIVERED.map(({ icon: Icon, title, body, to, cta }) => (
              <article className="roadmap-card" key={title}>
                <Icon size={20} aria-hidden="true" />
                <h3>{title}</h3>
                <p>{body}</p>
                <Link to={to}>{cta} <ArrowRight size={14} aria-hidden="true" /></Link>
              </article>
            ))}
          </div>
        </section>

        <section aria-labelledby="roadmap-live">
          <h2 id="roadmap-live">Live now</h2>
          <div className="roadmap-live" data-testid="roadmap-live">
            {LIVE.map((item) => (
              <Link key={item.code} to={item.overviewPath} aria-label={`${item.fullName}, ${item.country}`}>
                <RegulatorMark regulator={item.code} label={item.fullName} country={item.country} size="small" showCode decorative />
              </Link>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

export default Roadmap;

/**
 * Features page. Every claim here must describe something a visitor can use
 * today: this page once advertised an embeddable widget script that did not
 * exist. Features.test.tsx guards the wording.
 */
import { Link } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  Code,
  Download,
  FileText,
  Globe,
  Search,
  Shield,
  TrendingUp,
} from 'lucide-react';
import { REGULATOR_COUNT } from '../constants/site.js';
import { useSEO } from '../hooks/useSEO.js';
import '../styles/features.css';

const FEATURES = [
  {
    icon: Search,
    title: 'Search and filters',
    description: `Search enforcement actions from ${REGULATOR_COUNT} regulators across the Americas, APAC, EMEA and offshore centres, then narrow by country, theme, sector, amount or year.`,
    highlights: [
      'Search case text, firms and people',
      'Use quotes, OR and minus to refine',
      'Each search has its own link to save or share',
    ],
    to: '/search',
    cta: 'Search actions',
  },
  {
    icon: BarChart3,
    title: 'Charts and comparisons',
    description: 'See how fines and actions change over time, and compare countries, regulators and years.',
    highlights: ['Compare up to five countries', 'Yearly and monthly trends', 'Open the cases behind each figure'],
    to: '/compare-jurisdictions',
    cta: 'Compare countries',
  },
  {
    icon: Bell,
    title: 'Email updates',
    description: 'Watch a firm, a regulator or a country and get an email when something new is recorded.',
    highlights: ['Daily, weekly or monthly for regulator pages', 'Pause or unsubscribe at any time', 'No account needed'],
    to: '/regulators',
    cta: 'Choose a regulator to watch',
  },
  {
    icon: Download,
    title: 'Downloads',
    description: 'Take the records with you, with a link back to the official source.',
    highlights: ['Download search results as a spreadsheet (CSV)', 'Print or save regulator pages as PDF', 'Board packs as PDF', 'Free with a quick email sign-up'],
    to: '/fines',
    cta: 'Open the fines database',
  },
  {
    icon: Globe,
    title: 'Country risk',
    description: 'Financial-crime risk ratings for 218 countries and territories, with the sources behind each score.',
    highlights: ['FATF, sanctions and EU tax list status', 'A dated record of what changed', 'Suggested checks for each country'],
    to: '/countries',
    cta: 'Browse countries',
  },
  {
    icon: Code,
    title: 'Data API and country badge',
    description: 'Approved organisations can use the data in their own systems, or show a country risk badge on a page.',
    highlights: ['One month free once approved', 'Source links in every response', 'Country risk badge to embed'],
    to: '/developers',
    cta: 'Read the API guide',
  },
];

export function Features() {
  useSEO({
    title: 'RegActions Features | Search, Alerts, Exports and Board Packs',
    description:
      'What you can do with RegActions: search enforcement actions, compare countries, get email updates, download records and build a board pack.',
    keywords:
      'RegActions features, enforcement alerts, regulatory fines export, board pack intelligence, compliance monitoring tools',
    canonicalPath: '/features',
    ogType: 'website',
  });

  return (
    <div className="features-page">
      <section className="features-hero">
        <div className="features-hero__container">
          <h1 className="features-hero__title">What you can do with RegActions</h1>
          <p className="features-hero__description">
            Find enforcement actions, see what is changing and take the evidence to your board.
          </p>
        </div>
      </section>

      <section className="features-grid-section">
        <div className="features-grid-section__container">
          <div className="features-grid">
            {FEATURES.map(({ icon: Icon, ...feature }) => (
              <article className="feature-card" key={feature.title}>
                <div className="feature-card__icon"><Icon size={26} aria-hidden="true" /></div>
                <h2 className="feature-card__title">{feature.title}</h2>
                <p className="feature-card__description">{feature.description}</p>
                <ul className="feature-card__highlights">
                  {feature.highlights.map((highlight) => <li key={highlight}>{highlight}</li>)}
                </ul>
                <Link className="feature-card__cta" to={feature.to}>{feature.cta} →</Link>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="board-pack-section">
        <div className="board-pack-section__container">
          <div className="board-pack-section__header">
            <h2>Board packs</h2>
            <p>Choose your firm type and priorities, then download a PDF your committee can read. It takes about two minutes.</p>
          </div>
          <div className="board-pack-features">
            <div className="board-pack-feature">
              <FileText size={28} aria-hidden="true" />
              <h3>Summary</h3>
              <p>The enforcement themes and cases that matter most to your type of firm.</p>
            </div>
            <div className="board-pack-feature">
              <TrendingUp size={28} aria-hidden="true" />
              <h3>What is changing</h3>
              <p>Where regulators are acting, and how that compares with earlier periods.</p>
            </div>
            <div className="board-pack-feature">
              <Shield size={28} aria-hidden="true" />
              <h3>Questions to ask</h3>
              <p>Questions and suggested actions for your committee, with links to the official sources.</p>
            </div>
          </div>
          <div className="board-pack-cta">
            <Link to="/board-pack" className="btn btn--primary">Build a board pack</Link>
          </div>
        </div>
      </section>
    </div>
  );
}

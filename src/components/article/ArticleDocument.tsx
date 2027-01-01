/**
 * The one layout for every Research article: takeaway, evidence, why it matters, what to consider, explore further.
 * No stylesheet import and no chart library, so the build can print the same page for search engines.
 */
import { CASE_COUNTS } from "../../data/articleProduct/caseCounts.js";
import { Fragment, type ReactNode } from "react";
import { ArrowRight, ArrowUpRight, Check, Clock, FileText, Landmark, Presentation, ShieldCheck, Users } from "lucide-react";
import { Link } from "react-router-dom";
import { formatDay, shortDay, type ArticleModel, type CaseTable, type PageLink } from "../../data/articleProduct/model.js";
import type { TextSection } from "../../data/articleProduct/sections.js";
import type { CaseStudy, StepStatus } from "../../data/articleProduct/types.js";
import { cardArtFor, RESEARCH_ART } from "../../data/researchArt.js";
import { renderMarkdownContent, RichText } from "../../utils/articleMarkdown.js";
import { ArtImage } from "../research/ArtImage.js";
import { ArticleVisual } from "../research/ArticleVisual.js";
import { BarExhibit, DriverPlot, Exhibit, FigureTable, Lollipop, visualTable } from "./charts.js";
import { Checklist } from "./Checklist.js";
import { BESIDE, PAPER_FIGURES, type PaperFigures } from "./papers/index.js";

const PARTS = [
  { id: "takeaway", label: "Executive takeaway" },
  { id: "evidence", label: "The evidence" },
  { id: "why-it-matters", label: "Why it matters" },
  { id: "what-to-consider", label: "What to consider" },
  { id: "explore", label: "Explore further" },
] as const;

function Part({ index, title, children }: { index: number; title: string; children: ReactNode }) {
  const { id, label } = PARTS[index];
  return (
    <section id={id} className={`ap-part ap-part--${id}`} aria-labelledby={`${id}-title`}>
      <header className="ap-part__head">
        <p><span>{index + 1}</span>{label}</p>
        <h2 id={`${id}-title`}>{title}</h2>
      </header>
      {children}
    </section>
  );
}

function Prose({ sections, figures = {}, beside = false }: { sections: TextSection[]; figures?: PaperFigures; beside?: boolean }) {
  return sections.map((section, index) => {
    const Figure = figures[section.heading ?? ""];
    const key = section.heading ?? index;
    const text = (
      <section className={`ap-prose${section.heading ? "" : " ap-prose--open"}`}>
        {section.heading && <h3><RichText text={section.heading} /></h3>}
        <div dangerouslySetInnerHTML={{ __html: renderMarkdownContent(section.text, 3) }} />
      </section>
    );
    if (!Figure) return <Fragment key={key}>{text}</Fragment>;
    return beside && section.heading ? <div key={key} className="pf-step">{text}<Figure /></div> : <Fragment key={key}>{text}<Figure /></Fragment>;
  });
}

const External = ({ href, children }: { href: string; children: ReactNode }) => (
  <a href={href} target="_blank" rel="noopener noreferrer">{children}<ArrowUpRight size={15} aria-hidden="true" /><span className="ap-hidden"> (opens the regulator's site)</span></a>
);

function CaseRows({ items, amountLabel = "Penalty" }: { items: CaseTable["items"]; amountLabel?: string }) {
  return (
    <div className="ap-table ap-table--cases">
      <table>
        <thead><tr><th scope="col">Case</th><th scope="col">Regulator</th><th scope="col">Date</th><th scope="col">{amountLabel}</th><th scope="col">Official source</th></tr></thead>
        <tbody>
          {items.map((item, index) => (
            <tr key={`${item.name}-${item.date}-${index}`}>
              <th scope="row"><Link to={item.href}>{item.name}</Link></th>
              <td data-label="Regulator">{item.regulator}</td>
              <td data-label="Date"><time dateTime={item.date}>{shortDay(item.date)}</time></td>
              <td data-label={amountLabel}>{item.penalty || <span className="ap-quiet">No amount recorded</span>}</td>
              <td data-label="Source">{item.notice ? <External href={item.notice}>{item.register ? "Register" : "Notice"}</External> : <span className="ap-quiet">Not linked</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const SHOWN = 8;
function Cases({ table }: { table: CaseTable }) {
  return (
    <section className="ap-block">
      <h3>{table.title}</h3>
      <p className="ap-note">{table.note}</p>
      <CaseRows items={table.items.slice(0, SHOWN)} amountLabel={table.amountLabel} />
      {table.items.length > SHOWN && (
        <details className="ap-more"><summary>Show {table.items.length - SHOWN} more</summary><CaseRows items={table.items.slice(SHOWN)} amountLabel={table.amountLabel} /></details>
      )}
    </section>
  );
}

function Sources({ links }: { links: PageLink[] }) {
  return (
    <section className="ap-block">
      <h3>Official sources</h3>
      <ul className="ap-sources">
        {links.map((link) => <li key={link.href}><External href={link.href}>{link.label}</External><span>{link.note}</span></li>)}
      </ul>
    </section>
  );
}

/* ── Case study ─────────────────────────────────────────────────────────── */

const STATUS: Record<StepStatus, string> = { gap: "Gap found", partial: "Some weakness found", "not covered": "Not covered in the notice" };

function ControlJourney({ study }: { study: CaseStudy }) {
  return (
    <figure className="ap-journey">
      <h3>Where the controls failed</h3>
      <ol>
        {study.journey.map((step) => (
          <li key={step.step} className={`is-${step.status.replace(" ", "-")}`}>
            <span className="ap-journey__tag">{STATUS[step.status]}</span>
            <strong>{step.step}</strong>
            <p>{step.finding}</p>
            <small>Notice, para {step.ref}</small>
          </li>
        ))}
      </ol>
      <figcaption>The path a customer takes through the firm's checks, with the regulator's findings at each step.</figcaption>
    </figure>
  );
}

function CaseEvidence({ study }: { study: CaseStudy }) {
  return (
    <>
      <ControlJourney study={study} />
      <Exhibit
        title={study.chart.title}
        chart={<Lollipop chart={study.chart} />}
        table={<FigureTable caption={study.chart.title} head={["Stage", "Figure", "Notice"]} rows={study.chart.items.map((item) => [item.label, `${study.chart.unit}${item.value.toLocaleString("en-GB")}`, `Para ${item.ref}`])} />}
      >
        <p className="ap-exhibit__lead">{study.firm} was fined {study.chart.unit}{study.amount.toLocaleString("en-GB")}.</p>
        <p>{study.chart.caption}</p>
      </Exhibit>
      <section className="ap-block">
        <h3>How the case unfolded</h3>
        <ol className="ap-timeline">
          {study.timeline.map((item) => (
            <li key={item.date + item.title}><time>{item.date}</time><div><strong>{item.title}</strong><p>{item.text} <small>Para {item.ref}</small></p></div></li>
          ))}
        </ol>
      </section>
    </>
  );
}

/* ── Country analysis ───────────────────────────────────────────────────── */

function CountryEvidence({ model }: { model: ArticleModel }) {
  const { countries, countryAverage } = model;
  const labels = countries[0].drivers.map((driver) => driver.label);
  const lead = labels.map((label, index) => ({ label, count: countries.filter((country) => country.drivers.every((driver) => driver.points <= country.drivers[index].points)).length })).sort((a, b) => b.count - a.count)[0];
  const above = countries.filter((country) => country.score > countryAverage).length;
  return (
    <>
      <Exhibit
        wide
        title="What drives each score"
        chart={<DriverPlot countries={countries} average={countryAverage} />}
        table={<FigureTable caption="Scores out of 10. Higher means higher risk." head={["Country", "Overall", ...labels]} rows={countries.map((country) => [country.name, country.score.toFixed(1), ...country.drivers.map((driver) => driver.score.toFixed(1))])} />}
      >
        <p className="ap-exhibit__lead">{lead.label} adds the most to the score in {lead.count === countries.length ? "all" : lead.count} of the {countries.length} countries.</p>
        <p>{above} of the {countries.length} score above the average of {countryAverage.toFixed(1)} for countries with a full set of data.</p>
        <p>Weights: {countries[0].drivers.map((driver) => `${driver.label} ${driver.weight}%`).join(", ")}. <Link to="/countries/methodology">How countries are scored</Link></p>
      </Exhibit>
      <section className="ap-block">
        <h3>The ratings side by side</h3>
        <ul className="ap-countries">
          {countries.map((country) => (
            <li key={country.name}>
              <Link to={`/countries/${country.slug}`}><strong>{country.name}</strong><span>{country.score.toFixed(1)} <small>out of 10, {country.band}</small></span></Link>
              {country.minimum && <p>{country.minimum}</p>}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

/* ── The page ───────────────────────────────────────────────────────────── */

const AUDIENCES = [
  { key: "compliance", label: "Compliance teams", icon: ShieldCheck },
  { key: "management", label: "Senior management", icon: Users },
  { key: "board", label: "Boards", icon: Landmark },
] as const;

const ART_POOL = [RESEARCH_ART.board, RESEARCH_ART.riskBased, RESEARCH_ART.controls, RESEARCH_ART.remediation, RESEARCH_ART.investigations];

export function ArticleDocument({ model, actions, after }: { model: ArticleModel; actions?: ReactNode; after?: ReactNode }) {
  const { brief, study, visual } = model;
  const figures = PAPER_FIGURES[model.slug];
  const second = ART_POOL.find((art) => art !== model.art)!;
  const relatedArt = cardArtFor(model.related.map((item) => item.slug), [model.art, second]);
  return (
    <article className={`ap ap--${model.template}`}>
      <header className="ap-head">
        <div className="ap-head__text">
          <div className="ap-head__row"><span className="ap-pill">{model.pill}</span>{actions}</div>
          <h1 className="ap-title">{model.title}</h1>
          <p className="ap-dek">{model.dek}</p>
          <p className="ap-dates">
            <span>Published <time dateTime={model.published}>{formatDay(model.published)}</time></span>
            {model.updated.slice(0, 10) !== model.published.slice(0, 10) && <span>{model.reviewed ? "Reviewed" : "Updated"} <time dateTime={model.updated}>{formatDay(model.updated)}</time></span>}
            <span><Clock size={15} aria-hidden="true" />{model.readMinutes} min read</span>
          </p>
        </div>
        <div className="ap-head__art"><ArtImage art={model.art} lead /></div>
      </header>

      <nav className="ap-toc" aria-label="In this article">
        <strong>In this article</strong>
        <ul>{PARTS.map((part) => <li key={part.id}><a href={`#${part.id}`}>{part.label}</a></li>)}</ul>
      </nav>

      <Part index={0} title={study ? "The short answer" : "The main finding"}>
        <div className="ap-takeaway">
          <p className="ap-takeaway__lead">{brief.takeaway}</p>
          {brief.points.length > 0 && <ul className="ap-points">{brief.points.map((point) => <li key={point}><Check size={18} aria-hidden="true" /><span>{point}</span></li>)}</ul>}
        </div>
        {model.findings.length > 0 && (
          <details className="ap-more"><summary>More findings from the analysis</summary>{model.findings.map((section) => <div key={section.heading} className="ap-rich" dangerouslySetInnerHTML={{ __html: renderMarkdownContent(section.text, 3) }} />)}</details>
        )}
      </Part>

      <Part index={1} title={brief.headings.evidence}>
        {model.metrics.length > 0 && <dl className="ap-metrics">{model.metrics.map((metric) => <div key={metric.label}><dt>{metric.label}{metric.note && <small>{metric.note}</small>}</dt><dd>{metric.value}</dd></div>)}</dl>}
        {study && <CaseEvidence study={study} />}
        {model.countries.length > 0 && <CountryEvidence model={model} />}
        {!study && !figures && !model.countries.length && !CASE_COUNTS[model.slug] && visual.form !== "tile" && (
          <Exhibit title={visual.title} chart={<ArticleVisual article={{ slug: model.slug, category: model.pill, dateISO: model.published }} size="feature" />} table={visualTable(visual)}>
            <p className="ap-exhibit__lead">{model.visualReading}</p>
            {visual.partial && <p>The last month shown is still running, so its count will rise.</p>}
            <p>Counted from our enforcement record on {formatDay(model.recordDate)}. Figures in the text were counted when it was written, so they can differ. The newest month grows as regulators publish, and early periods can look smaller where we hold less of the record.</p>
            {model.countNote && <p>{model.countNote}</p>}
          </Exhibit>
        )}
        {model.charts.map((chart) => <BarExhibit key={chart.title} chart={chart} />)}
        {model.cases && <Cases table={model.cases} />}
        <Prose sections={model.evidence} figures={figures} beside={BESIDE.has(model.slug)} />
        <Prose sections={model.sourceText} />
        {model.sources.length > 0 && <Sources links={model.sources} />}
      </Part>

      <Part index={2} title={brief.headings.why}>
        {brief.why && (
          <div className="ap-why">
            <div className="ap-why__art"><ArtImage art={second} quiet /></div>
            <dl>{AUDIENCES.map(({ key, label, icon: Icon }) => <div key={key}><dt><Icon size={20} aria-hidden="true" />{label}</dt><dd>{brief.why![key]}</dd></div>)}</dl>
          </div>
        )}
        <Prose sections={model.why} />
      </Part>

      <Part index={3} title={brief.headings.consider}>
        {brief.consider.length > 0 && <Checklist slug={model.slug} title={model.title} items={brief.consider} />}
        <Prose sections={model.consider} />
      </Part>

      {(model.faqs.length > 0 || model.faqText.length > 0) && (
        <section className="ap-part ap-faq" aria-labelledby="faq-title">
          <header className="ap-part__head"><h2 id="faq-title">Common questions</h2></header>
          {model.faqs.map((faq) => <div key={faq.id} id={faq.id} className="ap-prose"><h3>{faq.question}</h3><div><p><RichText text={faq.answer} /></p></div></div>)}
          {model.faqText.map((section) => <div key={section.heading} className="ap-rich" dangerouslySetInnerHTML={{ __html: renderMarkdownContent(section.text, 3) }} />)}
        </section>
      )}

      <Part index={4} title="Related cases, profiles and research">
        <ul className="ap-links">
          {model.explore.map((link) => <li key={link.href}><Link to={link.href}>{link.href === "/board-pack" ? <Presentation size={20} aria-hidden="true" /> : <FileText size={20} aria-hidden="true" />}<span><strong>{link.label}</strong><small>{link.note}</small></span><ArrowRight size={18} aria-hidden="true" /></Link></li>)}
        </ul>
        <h3>Read next</h3>
        <ul className="ap-related">
          {model.related.map((item, index) => (
            <li key={item.slug}><Link to={`/blog/${item.slug}`}><ArtImage art={relatedArt[index]} quiet /><strong>{item.title}</strong><span>{item.excerpt}</span></Link></li>
          ))}
        </ul>
        {model.data.length > 0 && <div className="ap-data"><Prose sections={model.data} /></div>}
      </Part>
      {after}
    </article>
  );
}


/** Charts inside articles. Plain HTML, so search engines and screen readers get the same figures as everyone else. */
import type { ReactNode } from "react";
import type { ArticleCountry } from "../../data/articleEvidenceTypes.js";
import type { BarChart } from "../../data/articleProduct/model.js";
import type { CaseStudy } from "../../data/articleProduct/types.js";
import type { VisualSpec } from "../research/articleSeries.js";
import { formatValue } from "../research/articleSeries.js";

/** A chart on the left and what it says on the right, with the figures as a table underneath. */
export function Exhibit({ title, chart, table, children, wide = false }: { title: string; chart: ReactNode; table: ReactNode; children: ReactNode; wide?: boolean }) {
  return (
    <figure className={`ap-exhibit${wide ? " ap-exhibit--wide" : ""}`}>
      <div className="ap-exhibit__chart">
        <h3>{title}</h3>
        {chart}
      </div>
      <figcaption className="ap-exhibit__reading">
        {children}
        <details className="ap-figures"><summary>See the figures</summary>{table}</details>
      </figcaption>
    </figure>
  );
}

export function FigureTable({ caption, head, rows }: { caption: string; head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="ap-table" tabIndex={0} role="region" aria-label={caption}>
      <table>
        <caption>{caption}</caption>
        <thead><tr>{head.map((cell) => <th key={cell} scope="col">{cell}</th>)}</tr></thead>
        <tbody>{rows.map((row) => <tr key={String(row[0])}>{row.map((cell, index) => index ? <td key={index}>{cell}</td> : <th key={index} scope="row">{cell}</th>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

export function Bars({ chart }: { chart: BarChart }) {
  const peak = Math.max(...chart.bars.map((bar) => bar.value), 1);
  const picked = chart.bars.some((bar) => bar.strong);
  return (
    <ul className={`ap-bars${picked ? " has-pick" : ""}`}>
      {chart.bars.map((bar) => (
        <li key={bar.label} className={bar.strong ? "is-pick" : undefined}>
          <span>{bar.label}</span>
          <i aria-hidden="true"><b style={{ width: bar.value ? `max(2px, ${(bar.value / peak) * 100}%)` : 0 }} /></i>
          <strong>{bar.text}</strong>
        </li>
      ))}
    </ul>
  );
}

export function BarExhibit({ chart }: { chart: BarChart }) {
  return (
    <Exhibit
      title={chart.title}
      chart={<Bars chart={chart} />}
      table={<FigureTable caption={chart.title} head={["Item", "Figure"]} rows={chart.bars.map((bar) => [bar.label, bar.text])} />}
    >
      <p className="ap-exhibit__lead">{chart.reading}</p>
      {chart.note && <p>{chart.note}</p>}
    </Exhibit>
  );
}

export const visualTable = (visual: VisualSpec) => (
  <FigureTable
    caption={visual.title}
    head={["", ...visual.series.map((item) => item.name || (visual.unit === "pounds" ? "Value" : visual.unit === "fines" ? "Fines" : "Actions"))]}
    rows={visual.labels.map((label, index) => [label, ...visual.series.map((item) => formatValue(item.values[index] ?? 0, visual.unit))])}
  />
);

/** The case study's calculation: a dot at each stage, the final figure picked out. */
export function Lollipop({ chart }: { chart: CaseStudy["chart"] }) {
  const peak = Math.max(...chart.items.map((item) => item.value));
  return (
    <ul className="ap-lollipop">
      {chart.items.map((item, index) => (
        <li key={item.label} className={index === chart.items.length - 1 ? "is-pick" : undefined}>
          <span>{item.label}</span>
          <i aria-hidden="true"><b style={{ width: `${(item.value / peak) * 100}%` }} /></i>
          <strong>{chart.unit}{item.value.toLocaleString("en-GB")}</strong>
        </li>
      ))}
    </ul>
  );
}

/** Each country's score beside the three things that make it up, on one 0 to 10 scale. */
export function DriverPlot({ countries, average }: { countries: ArticleCountry[]; average: number }) {
  const labels = countries[0]?.drivers.map((driver) => driver.label) ?? [];
  const at = (value: number) => ({ left: `${value * 10}%` });
  return (
    <div className="ap-drivers">
      <p className="ap-legend" aria-hidden="true">
        {labels.map((label, index) => <span key={label}><i className={`ap-dot ap-dot--${index}`} />{label}</span>)}
        <span><i className="ap-dot ap-dot--score" />Overall score</span>
      </p>
      <ul>
        {countries.map((country) => (
          <li key={country.name}>
            <div className="ap-drivers__name"><strong>{country.name}</strong><span>{country.score.toFixed(1)} {country.band}</span></div>
            <div className="ap-drivers__track" role="img" aria-label={`${country.name}: overall score ${country.score.toFixed(1)} out of 10. ${country.drivers.map((driver) => `${driver.label} ${driver.score.toFixed(1)}`).join(", ")}.`}>
              <i className="ap-drivers__average" style={at(average)} />
              {country.drivers.map((driver, index) => <i key={driver.label} className={`ap-dot ap-dot--${index}`} style={at(driver.score)} />)}
              <i className="ap-dot ap-dot--score" style={at(country.score)} />
            </div>
          </li>
        ))}
      </ul>
      <p className="ap-drivers__scale" aria-hidden="true"><span>0, lower risk</span><span style={at(average)}>Average {average.toFixed(1)}</span><span>10, higher risk</span></p>
    </div>
  );
}

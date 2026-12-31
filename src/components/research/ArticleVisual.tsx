/** A small, light picture of an article's own numbers. Plain HTML and SVG: no chart library on the listing. */
import { describeVisual, formatValue, visualFor, type ArticleRef, type VisualSpec } from "./articleSeries.js";

export type VisualSize = "thumb" | "card" | "feature";

function Area({ values }: { values: number[] }) {
  const peak = Math.max(...values, 1);
  const x = (index: number) => (values.length === 1 ? 50 : (index / (values.length - 1)) * 100);
  const points = values.map((value, index) => `${x(index).toFixed(1)},${(38 - (value / peak) * 35).toFixed(1)}`);
  return (
    <svg className="an-area" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
      <polygon points={`0,40 ${points.join(" ")} 100,40`} />
      <polyline points={points.join(" ")} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function Columns({ visual, size }: { visual: VisualSpec; size: VisualSize }) {
  const stacked = visual.form === "stacked";
  const totals = visual.labels.map((_, index) => visual.series.reduce((sum, item) => sum + (item.values[index] ?? 0), 0));
  const peak = Math.max(...(stacked ? totals : visual.series.flatMap((item) => item.values)), 1);
  const values = size === "feature" && visual.labels.length <= 14;
  // "Dec 2025" does not fit under a column when a year of months is shown.
  const crowded = visual.labels.length > 8;
  const years = visual.labels.every((label) => /^20\d{2}$/.test(label));
  return (
    <div className={`an-columns${stacked ? " an-columns--stacked" : ""}${years ? " an-columns--years" : ""}${visual.highlight.length ? " has-highlight" : ""}`} aria-hidden="true">
      {visual.labels.map((label, index) => (
        <div key={label} className={`an-column${visual.highlight.includes(index) ? " is-highlight" : ""}`}>
          <div className="an-column__bars">
            {visual.series.map((item, series) => (
              <span key={item.name || series} className={`an-bar an-bar--${series}`} style={{ height: `${((item.values[index] ?? 0) / peak) * 100}%` }}>
                {values && visual.series.length === 1 && <b>{formatValue(item.values[index] ?? 0, visual.unit)}</b>}
              </span>
            ))}
          </div>
          {size === "feature" && <small>{years ? <><span>20</span>{label.slice(2)}</> : crowded ? label.replace(/^([A-Z][a-z]{2}) \d{4}$/, "$1") : label}</small>}
        </div>
      ))}
    </div>
  );
}

function Ranked({ visual, size }: { visual: VisualSpec; size: VisualSize }) {
  const { values } = visual.series[0];
  const peak = Math.max(...values, 1);
  return (
    <div className="an-ranked" aria-hidden="true">
      {visual.labels.slice(0, size === "feature" ? 5 : 4).map((label, index) => (
        <div key={label}>
          {size !== "thumb" && <span>{label}</span>}
          <i style={{ width: `${(values[index] / peak) * 100}%` }} />
          {size !== "thumb" && <b>{formatValue(values[index], visual.unit)}</b>}
        </div>
      ))}
    </div>
  );
}

export function ArticleVisual({ article, size = "card" }: { article: ArticleRef & { title?: string }; size?: VisualSize }) {
  const visual = visualFor(article);
  if (visual.form === "tile") {
    return <div className={`an-visual an-visual--${size} an-visual--tile`} aria-hidden="true"><span>{article.category}</span></div>;
  }
  const single = visual.highlight.length === 1 && visual.series.length === 1 ? visual.highlight[0] : null;
  return (
    <figure className={`an-visual an-visual--${size} an-visual--${visual.form}`} title={size === "thumb" ? visual.title : undefined}>
      {size === "card" && single !== null && (
        <figcaption className="an-headline">
          <b>{formatValue(visual.series[0].values[single] ?? 0, visual.unit)}</b>
          <span>{visual.unit} in {visual.labels[single]}<small>{visual.title}</small></span>
        </figcaption>
      )}
      {(size === "card" ? single === null : size === "feature" && visual.series.length > 1) && (
        <figcaption>
          {size === "card" && visual.title}
          {visual.series.length > 1 && (
            <span className="an-legend">
              {visual.series.map((item, index) => <span key={item.name}><i className={`an-bar--${index}`} />{item.name}</span>)}
            </span>
          )}
        </figcaption>
      )}
      <div className="an-plot" role="img" aria-label={describeVisual(visual)}>
        {visual.form === "area" && <Area values={visual.series[0].values} />}
        {visual.form === "ranked" && <Ranked visual={visual} size={size} />}
        {(visual.form === "columns" || visual.form === "stacked") && <Columns visual={visual} size={size} />}
      </div>
      {((size === "card" && visual.form !== "ranked") || (size === "feature" && visual.form === "area")) && (
        <p className="an-axis" aria-hidden="true">
          <span>{visual.labels[0]}</span>
          {single === null && <b>Peak {formatValue(Math.max(...visual.series.flatMap((item) => item.values)), visual.unit)}</b>}
          <span>{visual.labels[visual.labels.length - 1]}</span>
        </p>
      )}
    </figure>
  );
}

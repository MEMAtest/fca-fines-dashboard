import { useId } from "react";
import "../../styles/column-chart.css";

export interface ColumnChartItem {
  key: string;
  /** Short axis label. */
  label: string;
  /** Full name read out and shown in the tooltip. Defaults to the label. */
  name?: string;
  value: number;
  /** Second line of the tooltip. */
  detail?: string;
}

interface ColumnChartProps {
  items: ColumnChartItem[];
  /** What the chart shows, for screen readers and the table. */
  caption: string;
  format: (value: number) => string;
  /** The column to pick out; the others go quiet. */
  activeKey?: string | null;
  /** Makes each column a button. */
  onSelect?: (key: string) => void;
  height?: number;
  /** Show every nth axis label. */
  labelEvery?: number;
  tone?: "light" | "dark";
}

/** One series of columns from zero, with a tooltip per column and a table for screen readers. */
export function ColumnChart({ items, caption, format, activeKey = null, onSelect, height = 180, labelEvery = 1, tone = "light" }: ColumnChartProps) {
  const captionId = useId();
  const max = Math.max(0, ...items.map((item) => item.value));
  const peak = items.find((item) => item.value === max && max > 0);
  const labelled = new Set([activeKey ?? peak?.key]);

  return (
    <figure className={`column-chart column-chart--${tone}`} aria-labelledby={captionId}>
      <figcaption id={captionId} className="sr-only">{caption}</figcaption>
      <div className="column-chart__plot" style={{ height }}>
        {items.map((item, index) => {
          const name = item.name ?? item.label;
          const share = max > 0 ? (item.value / max) * 100 : 0;
          const quiet = activeKey !== null && activeKey !== item.key;
          const edge = index < items.length * 0.2 ? " is-start" : index >= items.length * 0.8 ? " is-end" : "";
          const inside = (
            <>
              <span className="column-chart__track">
                {labelled.has(item.key) && item.value > 0 && (
                  <span className={`column-chart__value${edge}`} style={{ bottom: `${share}%` }}>{format(item.value)}</span>
                )}
                <span className={`column-chart__bar${quiet ? " is-quiet" : ""}`} style={{ height: `${share}%` }} />
              </span>
              <span className="column-chart__label">
                {(items.length - 1 - index) % labelEvery === 0 ? item.label : ""}
              </span>
              <span className={`column-chart__tip${edge}`} role="presentation">
                <b>{name}</b>
                <span>{format(item.value)}</span>
                {item.detail && <span>{item.detail}</span>}
              </span>
            </>
          );
          return onSelect ? (
            <button
              key={item.key}
              type="button"
              className="column-chart__col"
              aria-pressed={activeKey === item.key}
              aria-label={`${name}: ${format(item.value)}${item.detail ? `, ${item.detail}` : ""}`}
              onClick={() => onSelect(item.key)}
            >
              {inside}
            </button>
          ) : (
            <span key={item.key} className="column-chart__col" aria-hidden="true">{inside}</span>
          );
        })}
      </div>
      {!onSelect && (
        <div className="sr-only"><table>
          <caption>{caption}</caption>
          <tbody>
            {items.map((item) => (
              <tr key={item.key}>
                <th scope="row">{item.name ?? item.label}</th>
                <td>{format(item.value)}{item.detail ? `, ${item.detail}` : ""}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      )}
    </figure>
  );
}

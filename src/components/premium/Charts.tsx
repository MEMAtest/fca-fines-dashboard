import type { LucideIcon } from "lucide-react";
import { useId } from "react";
import { niceTicks, squarify } from "../../utils/chartLayout.js";
import { IconTile } from "./Layout.js";
import "../../styles/premium-charts.css";

export interface ChartGroup {
  key: string;
  label: string;
  colour: string;
  /** Text colour that reads on top of the fill. */
  ink: string;
}

export interface StackedColumn {
  key: string;
  label: string;
  /** Full name for the tooltip and screen readers. */
  name: string;
  values: Record<string, number>;
  detail?: string;
  /** Period still running, so the column is not finished. */
  partial?: boolean;
}

/** Columns split by group, on one axis from zero, with a tooltip per column and a table for screen readers. */
export function StackedColumns({ columns, groups, caption, format, formatAxis = format, onSelect, height = 230 }: {
  columns: StackedColumn[];
  groups: ChartGroup[];
  caption: string;
  format: (value: number) => string;
  formatAxis?: (value: number) => string;
  onSelect?: (key: string) => void;
  height?: number;
}) {
  const captionId = useId();
  const totalOf = (column: StackedColumn) => groups.reduce((sum, group) => sum + (column.values[group.key] ?? 0), 0);
  const ticks = niceTicks(Math.max(0, ...columns.map(totalOf)));
  const top = ticks[ticks.length - 1] || 1;
  const peak = columns.reduce<StackedColumn | null>((best, column) => (!best || totalOf(column) > totalOf(best) ? column : best), null);
  const used = groups.filter((group) => columns.some((column) => (column.values[group.key] ?? 0) > 0));

  return (
    <figure className="px-stack" aria-labelledby={captionId}>
      <figcaption id={captionId} className="sr-only">{caption}</figcaption>
      <div className="px-stack__chart">
        <div className="px-stack__axis" style={{ height }} aria-hidden="true">
          {ticks.map((tick) => <span key={tick} style={{ bottom: `${(tick / top) * 100}%` }}>{formatAxis(tick)}</span>)}
        </div>
        <div className="px-stack__plot">
          <div className="px-stack__grid" style={{ height }} aria-hidden="true">
            {ticks.map((tick) => <i key={tick} style={{ bottom: `${(tick / top) * 100}%` }} />)}
          </div>
          {columns.map((column, index) => {
            const total = totalOf(column);
            const edge = index < columns.length * 0.25 ? " is-start" : index >= columns.length * 0.7 ? " is-end" : "";
            const name = `${column.name}: ${format(total)}${column.detail ? `, ${column.detail}` : ""}`;
            const inside = (
              <>
                <span className="px-stack__track" style={{ height }}>
                  {columns.length > 12 && column === peak && total > 0 && <b className="px-stack__peak" style={{ bottom: `${(total / top) * 100}%` }}>{format(total)}</b>}
                  <span className={`px-stack__bar${column.partial ? " is-partial" : ""}`} style={{ height: `${(total / top) * 100}%` }}>
                    {used.slice().reverse().map((group) => {
                      const value = column.values[group.key] ?? 0;
                      return value > 0 ? <i key={group.key} style={{ flexGrow: value, background: group.colour }} /> : null;
                    })}
                  </span>
                </span>
                <span className="px-stack__label">{column.label}{columns.length <= 12 && <small>{total > 0 ? format(total) : "0"}</small>}</span>
                <span className={`px-stack__tip${edge}`} role="presentation">
                  <b>{column.name}{column.partial ? " (so far)" : ""}</b>
                  <span className="px-stack__tip-total">{format(total)}</span>
                  {used.filter((group) => (column.values[group.key] ?? 0) > 0)
                    .sort((a, b) => (column.values[b.key] ?? 0) - (column.values[a.key] ?? 0))
                    .map((group) => (
                      <span key={group.key} className="px-stack__tip-row"><i style={{ background: group.colour }} />{group.label}<em>{format(column.values[group.key])}</em></span>
                    ))}
                  {column.detail && <span>{column.detail}</span>}
                </span>
              </>
            );
            return onSelect
              ? <button type="button" key={column.key} className="px-stack__col" aria-label={name} onClick={() => onSelect(column.key)}>{inside}</button>
              : <span key={column.key} className="px-stack__col" aria-hidden="true">{inside}</span>;
          })}
        </div>
      </div>
      <ul className="px-legend">
        {used.map((group) => <li key={group.key}><i style={{ background: group.colour }} />{group.label}</li>)}
      </ul>
      <div className="sr-only"><table>
        <caption>{caption}</caption>
        <thead><tr><th scope="col">Period</th>{used.map((group) => <th scope="col" key={group.key}>{group.label}</th>)}<th scope="col">Total</th></tr></thead>
        <tbody>
          {columns.map((column) => (
            <tr key={column.key}>
              <th scope="row">{column.name}</th>
              {used.map((group) => <td key={group.key}>{format(column.values[group.key] ?? 0)}</td>)}
              <td>{format(totalOf(column))}</td>
            </tr>
          ))}
        </tbody>
      </table></div>
    </figure>
  );
}

export interface RankedItem {
  key: string;
  label: string;
  value: number;
  icon?: LucideIcon;
  /** Small pill at the end, such as a share. */
  pill?: string;
}

export function RankedBars({ items, format, onSelect, max, label }: {
  items: RankedItem[];
  format: (value: number) => string;
  onSelect?: (key: string) => void;
  max?: number;
  label: string;
}) {
  const top = max ?? Math.max(0, ...items.map((item) => item.value));
  return (
    <ul className="px-bars" aria-label={label}>
      {items.map((item) => {
        const inside = (
          <>
            {item.icon && <IconTile icon={item.icon} size="sm" />}
            <span className="px-bars__label">{item.label}</span>
            <span className="px-bars__track"><i style={{ width: `${top > 0 ? Math.max(item.value > 0 ? 1.5 : 0, (item.value / top) * 100) : 0}%` }} /></span>
            <b>{format(item.value)}</b>
            {item.pill && <span className="px-pill">{item.pill}</span>}
          </>
        );
        return (
          <li key={item.key}>
            {onSelect ? <button type="button" onClick={() => onSelect(item.key)}>{inside}</button> : <span>{inside}</span>}
          </li>
        );
      })}
    </ul>
  );
}

export interface TreemapItem extends ChartGroup {
  value: number;
  detail: string;
}

/** Tiles sized by value. Each tile names itself when it fits; the rest are listed underneath. */
export function Treemap({ items, onSelect, height = 250, label }: {
  items: TreemapItem[];
  onSelect?: (key: string) => void;
  height?: number;
  label: string;
}) {
  const shown = items.filter((item) => item.value > 0).sort((a, b) => b.value - a.value);
  const total = shown.reduce((sum, item) => sum + item.value, 0);
  const tiles = squarify(shown.map((item) => item.value), 100, 50);
  const share = (item: TreemapItem) => {
    const percent = (item.value / total) * 100;
    return percent < 1 ? "Under 1%" : `${Math.round(percent)}%`;
  };
  const fits = (index: number) => tiles[index].width >= 15 && tiles[index].height >= 14;
  const small = shown.filter((_, index) => !fits(index));
  return (
    <div className="px-treemap" role="group" aria-label={label}>
      <div className="px-treemap__tiles" style={{ height }}>
        {shown.map((item, index) => {
          const { x, y, width, height: tall } = tiles[index];
          return (
            <button
              key={item.key}
              type="button"
              className={fits(index) ? undefined : "is-small"}
              disabled={!onSelect}
              onClick={() => onSelect?.(item.key)}
              aria-label={`${item.label}: ${share(item)}, ${item.detail}`}
              title={`${item.label}: ${share(item)}, ${item.detail}`}
              style={{ left: `${x}%`, top: `${y * 2}%`, width: `${width}%`, height: `${tall * 2}%`, background: item.colour, color: item.ink }}
            >
              {fits(index) && <><span>{item.label}</span><b>{share(item)}</b><small>{item.detail}</small></>}
            </button>
          );
        })}
      </div>
      {small.length > 0 && (
        <ul className="px-legend">
          {small.map((item) => <li key={item.key}><i style={{ background: item.colour }} />{item.label} {share(item)}, {item.detail}</li>)}
        </ul>
      )}
    </div>
  );
}

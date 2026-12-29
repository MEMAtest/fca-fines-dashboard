import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { formatCount, type RegulatorLine } from "./countryRecords.js";
import { RegulatorMark } from "./RegulatorMark.js";
import "../styles/records-by-regulator.css";

/** How many records each regulator has, as a line with a dot at the end. Every row says its number. */
export function RecordsByRegulator({ lines, selected, onSelect }: {
  lines: RegulatorLine[];
  selected?: string;
  /** Without this each row opens the regulator's page. */
  onSelect?: (code: string) => void;
}) {
  const most = Math.max(1, ...lines.map((line) => line.figures?.count ?? 0));
  return (
    <ul className="rec-chart">
      {lines.map(({ regulator, figures }) => {
        const row: ReactNode = (
          <>
            <RegulatorMark regulator={regulator.code} />
            <b>{regulator.code}</b>
            <span className="rec-chart__track" aria-hidden="true">
              {figures && <i style={{ width: `${(figures.count / most) * 100}%` }} />}
            </span>
            <span className="rec-chart__count">{figures ? formatCount(figures.count) : "…"}<small> records</small></span>
          </>
        );
        return (
          <li key={regulator.code}>
            {onSelect
              ? <button type="button" aria-pressed={regulator.code === selected} title={regulator.fullName} onClick={() => onSelect(regulator.code)}>{row}</button>
              : <Link to={`/regulators/${regulator.code.toLowerCase()}`} title={regulator.fullName}>{row}</Link>}
          </li>
        );
      })}
    </ul>
  );
}

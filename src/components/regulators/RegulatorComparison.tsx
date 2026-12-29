import { useNavigate } from "react-router-dom";
import { FineAmount } from "../FineAmount.js";
import { RegulatorMark } from "../RegulatorMark.js";
import type { FineRecord } from "../../types.js";
import { formatRecordDate } from "../../utils/recordDate.js";
import { fineLabel, type regulatorFigures } from "../../utils/regulatorFigures.js";
import { formatBreachCategory } from "../../utils/labelConversion.js";
import { getRecordThemes } from "../../utils/workspaceAnalytics.js";
import "../../styles/regulator-comparison.css";

export interface ComparedRegulator {
  code: string;
  figures: ReturnType<typeof regulatorFigures>;
  largest: FineRecord[];
  topSector?: string;
}

interface Props {
  sides: [ComparedRegulator, ComparedRegulator];
  options: string[];
  onChoose: (code: string) => void;
  scope: string;
  search: string;
  onOpen: (record: FineRecord) => void;
}

/** Two regulators side by side: one table of figures, then the largest fines of each. */
export function RegulatorComparison({ sides, options, onChoose, scope, search, onOpen }: Props) {
  const navigate = useNavigate();
  const [first, second] = sides;
  const rows: [string, (side: ComparedRegulator) => string, (side: ComparedRegulator) => string | undefined][] = [
    ["Total fines", ({ figures }) => fineLabel(figures.total, figures.count), () => undefined],
    ["Actions", ({ figures }) => figures.count.toLocaleString("en-GB"), ({ figures }) => figures.count ? `${figures.priced.toLocaleString("en-GB")} with a fine amount` : undefined],
    ["Median fine", ({ figures }) => fineLabel(figures.median, figures.count), () => undefined],
    ["Largest fine", ({ figures }) => fineLabel(figures.largest?.amount ?? 0, figures.count), ({ largest }) => largest[0]?.firm_individual],
    ["Top sector", ({ topSector }) => topSector ?? "Not recorded", () => undefined],
  ];
  return (
    <section className="reg-compare">
      <div className="reg-compare__head">
        <h2>Compare {first.code} with another regulator</h2>
        <label>Compare with
          <select value={second.code} onChange={(event) => onChoose(event.target.value)}>
            {options.map((option) => <option key={option}>{option}</option>)}
          </select>
        </label>
      </div>
      <table className="reg-compare__figures">
        <caption>{scope}. The filters above apply to both.</caption>
        <thead><tr><th scope="col">Figure</th>{sides.map((side) => <th scope="col" key={side.code}><RegulatorMark regulator={side.code} size="small" showCode decorative={false} /></th>)}</tr></thead>
        <tbody>
          {rows.map(([label, value, note]) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              {sides.map((side) => <td key={side.code}><strong>{value(side)}</strong>{note(side) && <small>{note(side)}</small>}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="reg-compare__largest">
        {sides.map(({ code, largest, figures }) => (
          <section key={code}>
            <div className="reg-compare__title">
              <h3>{code} largest fines</h3>
              {largest.length > 0 && <button type="button" onClick={() => {
                const next = new URLSearchParams(search);
                for (const key of ["compare", "offset"]) next.delete(key);
                next.set("sort", "fine");
                next.set("order", "desc");
                navigate(`/regulators/${code.toLowerCase()}/actions?${next}`);
              }}>View all</button>}
            </div>
            {largest.length === 0
              ? <p>{figures.count ? "No confirmed fine amounts in these records." : "No matching records."}</p>
              : <ol>{largest.slice(0, 5).map((record) => (
                <li key={`${record.id ?? record.fine_reference}-${record.date_issued}`}>
                  <button type="button" onClick={() => onOpen(record)}>
                    <span><b>{record.firm_individual}</b><small>{[formatRecordDate(record.date_issued), formatBreachCategory(getRecordThemes(record)[0] ?? "")].filter(Boolean).join(" · ")}</small></span>
                    <FineAmount record={record}/>
                  </button>
                </li>
              ))}</ol>}
          </section>
        ))}
      </div>
    </section>
  );
}

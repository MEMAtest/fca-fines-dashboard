import { Link } from "react-router-dom";
import { useWorkspaceOverview } from "../../hooks/useWorkspaceOverview.js";
import { ColumnChart } from "../insight/ColumnChart.js";

const YEARS = 8;
const count = (value: number) => `${value.toLocaleString("en-GB")} ${value === 1 ? "action" : "actions"}`;

/** How busy this regulator has been in our records, year by year. */
export function RegulatorRecord({ regulator }: { regulator: string }) {
  const { data, loading, error } = useWorkspaceOverview({ regulator, currency: "GBP", includeSourceCheck: false });
  if (error) return null;
  const rows = loading ? [] : data?.yearly ?? [];
  if (!loading && !rows.length) return null;
  const thisYear = new Date().getUTCFullYear();
  const first = Math.max(thisYear - YEARS + 1, rows.length ? Math.min(...rows.map((row) => row.year)) : thisYear);
  const items = Array.from({ length: thisYear - first + 1 }, (_, index) => {
    const year = first + index;
    const row = rows.find((item) => item.year === year);
    return {
      key: String(year),
      label: `’${String(year).slice(2)}`,
      name: year === thisYear ? `${year} so far` : String(year),
      value: row?.count ?? 0,
    };
  });
  return (
    <section className="case-overview__block case-overview__record">
      <h3>{regulator} actions we hold, by year</h3>
      {loading
        ? <div className="explorer-skeleton explorer-skeleton--chart" role="status"><span className="sr-only">Loading the yearly figures</span></div>
        : <ColumnChart caption={`${regulator} actions in our records by year`} items={items} format={count} height={120} />}
      <p><Link className="px-link" to={`/regulators/${regulator.toLowerCase()}`}>Open the {regulator} profile</Link></p>
    </section>
  );
}

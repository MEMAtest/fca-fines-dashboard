import { Waiting } from "../Waiting.js";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { useWorkspaceOverview } from "../../hooks/useWorkspaceOverview.js";
import { PUBLIC_REGULATOR_NAV_ITEMS } from "../../data/regulatorCoverage.js";
import { explorerPath, monthName, monthsOfYear, subjectThemes, withAmountCount } from "../../utils/periodInsight.js";
import { displayPartyName } from "../../utils/firmName.js";
import { compactCount, formatShortDate, gbpCompact } from "../homeFormat.js";
import { ColumnChart } from "./ColumnChart.js";
import { InsightDialog } from "./InsightDialog.js";

const QUICK_REGULATORS = ["FCA", "SEC", "BaFin", "ASIC"];
const FIRST_YEAR = 2013;
const plural = (count: number, one: string) => `${compactCount.format(count)} ${one}${count === 1 ? "" : "s"}`;

interface PeriodInsightDialogProps {
  year: number;
  month?: number | null;
  regulator?: string | null;
  onClose: () => void;
}

/** What a year, or one month of it, looked like: how much, for what, and to whom. */
export function PeriodInsightDialog({ onClose, ...initial }: PeriodInsightDialogProps) {
  const [regulator, setRegulator] = useState<string | null>(initial.regulator ?? null);
  const [year, setYear] = useState(initial.year);
  const [month, setMonth] = useState<number | null>(initial.month ?? null);
  const [measure, setMeasure] = useState<"amount" | "count">("amount");
  const now = new Date();

  const scope = { regulator: regulator ?? undefined, year, includeSourceCheck: false };
  const wholeYear = useWorkspaceOverview(scope);
  const oneMonth = useWorkspaceOverview({ ...scope, month: month ?? undefined }, month !== null);
  const current = month === null ? wholeYear : oneMonth;
  // Never show one period's figures under another period's title while the next one loads.
  const data = current.loading ? null : current.data;
  const yearData = wholeYear.loading ? null : wholeYear.data;

  const months = useMemo(() => monthsOfYear(yearData?.monthly ?? [], year), [yearData, year]);
  const themes = useMemo(() => subjectThemes(data?.themes ?? []), [data]);
  const topTheme = themes[0]?.count ?? 0;
  const fined = data ? withAmountCount(data) : 0;

  const who = regulator ?? "All regulators";
  const period = month === null ? String(year) : `${monthName(month)} ${year}`;
  const isCurrent = year === now.getUTCFullYear() && (month === null || month === now.getUTCMonth() + 1);
  const others = PUBLIC_REGULATOR_NAV_ITEMS.filter((item) => !QUICK_REGULATORS.includes(item.code));

  return (
    <InsightDialog
      eyebrow={isCurrent ? "So far, updated daily" : "Full period"}
      title={`${who}: ${period}`}
      lead={data && data.metrics.count > 0
        ? `${plural(data.metrics.count, "action")} published. ${fined === 0
          ? "None came with a published fine amount."
          : `${plural(fined, "action")} came with a fine or payment order.`}`
        : undefined}
      onClose={onClose}
      footer={(
        <>
          <Link className="insight-button insight-button--primary" to={explorerPath({ regulator, year, month })} onClick={onClose}>
            {data ? `See all ${plural(data.metrics.count, "action")}` : "See the actions"} <ArrowRight size={15} aria-hidden="true" />
          </Link>
          {regulator === "FCA" && year === now.getUTCFullYear() && (
            <Link className="insight-button" to={`/topics/fca-fines-${year}`} onClick={onClose}>Open the FCA {year} page</Link>
          )}
        </>
      )}
    >
      <div className="period">
        <div className="period__controls" role="group" aria-label="Choose a regulator and year">
          <button type="button" className="period__pick" aria-pressed={regulator === null} onClick={() => setRegulator(null)}>All regulators</button>
          {QUICK_REGULATORS.map((code) => (
            <button key={code} type="button" className="period__pick" aria-pressed={regulator === code} onClick={() => setRegulator(code)}>{code}</button>
          ))}
          <select
            aria-label="Another regulator"
            value={regulator && !QUICK_REGULATORS.includes(regulator) ? regulator : ""}
            onChange={(event) => setRegulator(event.target.value || null)}
          >
            <option value="">More regulators</option>
            {others.map((item) => <option key={item.code} value={item.code}>{item.code} · {item.country}</option>)}
          </select>
          <select aria-label="Year" value={year} onChange={(event) => { setYear(Number(event.target.value)); setMonth(null); }}>
            {Array.from({ length: now.getUTCFullYear() - FIRST_YEAR + 1 }, (_, index) => now.getUTCFullYear() - index)
              .map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </div>

        {current.error && <p className="period__state" role="status">These figures are not available right now. The search link below still works.</p>}
        {!current.error && !data && <Waiting shape="panel">Loading {period}…</Waiting>}

        {data && (
          <dl className="period__stats">
            <div><dt>fines and payment orders</dt><dd>{fined ? gbpCompact(data.metrics.total) : "None published"}</dd></div>
            <div><dt>actions published</dt><dd>{compactCount.format(data.metrics.count)}</dd></div>
            <div><dt>{fined ? `largest: ${data.metrics.largestFirm}` : "largest amount"}</dt><dd>{fined ? gbpCompact(data.metrics.largest) : "None published"}</dd></div>
          </dl>
        )}

        {yearData && (
          <>
            <div className="period__chart-head">
              <h3>{year} month by month</h3>
              <div className="period__toggle" role="group" aria-label="Chart measure">
                <button type="button" aria-pressed={measure === "amount"} onClick={() => setMeasure("amount")}>Amount</button>
                <button type="button" aria-pressed={measure === "count"} onClick={() => setMeasure("count")}>Number of actions</button>
              </div>
            </div>
            <ColumnChart
              caption={`${who}, ${year}, ${measure === "amount" ? "amounts" : "actions"} by month`}
              items={months.map((row) => ({
                key: String(row.month),
                label: monthName(row.month).slice(0, 3),
                name: `${monthName(row.month)} ${year}`,
                value: row[measure],
                detail: measure === "amount" ? plural(row.count, "action") : gbpCompact(row.amount),
              }))}
              format={measure === "amount" ? gbpCompact : (value) => plural(value, "action")}
              activeKey={month === null ? null : String(month)}
              onSelect={(key) => setMonth((value) => (value === Number(key) ? null : Number(key)))}
            />
            <p className="period__hint">
              {month === null
                ? "Pick a month to see what happened in it."
                : <button type="button" className="period__pick" onClick={() => setMonth(null)}>Show all of {year}</button>}
            </p>
          </>
        )}

        {data && (
          <div className="period__columns">
            <section>
              <h3>Largest amounts</h3>
              {data.largestActions.length === 0
                ? <p className="period__hint">No amounts were published for {period}.</p>
                : (
                  <ol className="period__fines">
                    {data.largestActions.slice(0, 5).map((action) => {
                      const party = displayPartyName(action.firm_individual, action.firm_category, action.breach_type);
                      // A release that names no firm cannot be found by name, so open that regulator's largest cases.
                      const target = party.fromHeadline
                        ? `/search?regulator=${encodeURIComponent(action.regulator)}&year=${year}&sort=amount_gbp&order=desc`
                        : `/search?q=${encodeURIComponent(action.firm_individual)}&year=${year}`;
                      return (
                      <li key={action.canonical_case_id || action.id}>
                        <Link to={target} onClick={onClose}>
                          <b>{party.name}</b>
                          <strong>{gbpCompact(Number(action.amount_gbp))}</strong>
                          <small>{action.regulator} · {formatShortDate(action.date_issued)}</small>
                        </Link>
                      </li>
                      );
                    })}
                  </ol>
                )}
            </section>
            <section>
              <h3>What it was for</h3>
              {themes.length === 0
                ? <p className="period__hint">The notices do not name a subject we can group.</p>
                : (
                  <ul className="period__themes">
                    {themes.map((theme) => (
                      <li key={theme.label}>
                        <span>{theme.name}<span>{plural(theme.count, "action")}</span></span>
                        <span className="period__meter"><i style={{ width: `${(theme.count / topTheme) * 100}%` }} /></span>
                      </li>
                    ))}
                  </ul>
                )}
            </section>
          </div>
        )}
      </div>
    </InsightDialog>
  );
}

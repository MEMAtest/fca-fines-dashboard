import { useId, useState, type KeyboardEvent } from "react";
import { ExternalLink } from "lucide-react";
import { Link } from "react-router-dom";
import type { UnifiedOverviewResponse } from "../../api.js";
import { publicRegulatorScope } from "../../data/publicRegulatorScope.js";
import type { RegulatorCoverage } from "../../data/regulatorCoverage.js";
import { displayFirmName } from "../../utils/firmName.js";
import { CountryFlag } from "../CountryFlag.js";
import { compactCount, gbpCompact } from "../homeFormat.js";
import { ColumnChart } from "../insight/ColumnChart.js";
import { RegulatorMark } from "../RegulatorMark.js";
import { guidePath, officialWebsite } from "./model.js";

const CHART_YEARS = 12;
const actionsText = (value: number) => `${value.toLocaleString("en-GB")} ${value === 1 ? "action" : "actions"}`;

interface Props {
  regulator: RegulatorCoverage;
  count: number | undefined;
  overview: UnifiedOverviewResponse | null;
  loading: boolean;
}

export function SelectedRegulator({ regulator, count, overview, loading }: Props) {
  const guide = guidePath(regulator);
  const tabs = ["Overview", "Enforcement", "Largest cases", ...(guide ? ["Guide"] : [])];
  const [tab, setTab] = useState(tabs[0]);
  const current = tabs.includes(tab) ? tab : tabs[0];
  const id = useId();
  const website = officialWebsite(regulator);
  const data = loading ? null : overview;
  const yearly = data?.yearly.filter((row) => row.year > 1900) ?? [];
  const thisYear = new Date().getUTCFullYear();
  const actions = count ?? data?.metrics.count;
  const withAmount = data?.metrics.disclosedAmountCount;

  const keys = (event: KeyboardEvent) => {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = tabs[(tabs.indexOf(current) + step + tabs.length) % tabs.length];
    setTab(next);
    document.getElementById(`${id}-${tabs.indexOf(next)}`)?.focus();
  };

  const waiting = loading
    ? <div className="explorer-skeleton explorer-skeleton--chart" role="status"><span className="sr-only">Loading figures</span></div>
    : <p className="px-note">These figures are not available right now. This is a loading problem, not a finding about the regulator.</p>;

  const chartItems = yearly.length
    ? Array.from(
      { length: Math.min(CHART_YEARS, thisYear - yearly[0].year + 1) },
      (_, index) => thisYear - Math.min(CHART_YEARS, thisYear - yearly[0].year + 1) + 1 + index,
    ).map((year) => ({
      key: String(year),
      label: `’${String(year).slice(2)}`,
      name: year === thisYear ? `${year} so far` : String(year),
      value: yearly.find((row) => row.year === year)?.count ?? 0,
    }))
    : [];

  return (
    <section className="px-panel reg-card" aria-labelledby={`${id}-name`}>
      <header className="reg-card__head">
        <RegulatorMark regulator={regulator.code} label={regulator.fullName} size="large" />
        <div>
          <h2 id={`${id}-name`}>{regulator.fullName}</h2>
          <p>
            <CountryFlag iso2={regulator.countryCode} size="sm" />
            <span>{regulator.country}</span>
            {website ? <a className="px-link" href={website} target="_blank" rel="noopener noreferrer">Official website <ExternalLink size={13} aria-hidden="true" /></a> : null}
          </p>
        </div>
      </header>

      <div className="px-tabs" role="tablist" aria-label={`About ${regulator.code}`} onKeyDown={keys}>
        {tabs.map((name, index) => (
          <button key={name} type="button" role="tab" id={`${id}-${index}`} aria-selected={current === name} aria-controls={`${id}-panel`} tabIndex={current === name ? 0 : -1} onClick={() => setTab(name)}>{name}</button>
        ))}
      </div>

      <div className="reg-card__panel" role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${tabs.indexOf(current)}`}>
        {current === "Overview" ? (
          <>
            <p>{publicRegulatorScope(regulator)}</p>
            <dl className="reg-card__facts">
              <div>
                <dt>Actions we hold</dt>
                <dd>{actions == null ? "Not loaded" : compactCount.format(actions)}</dd>
              </div>
              <div>
                <dt>Published amounts, in pounds</dt>
                <dd>{!data ? (loading ? "Loading" : "Not loaded") : withAmount === 0 ? "None published" : gbpCompact(data.metrics.total)}</dd>
              </div>
              <div>
                <dt>Years we hold</dt>
                <dd>{!data ? (loading ? "Loading" : "Not loaded") : yearly.length ? `${yearly[0].year} to ${yearly[yearly.length - 1].year}` : "Not recorded"}</dd>
              </div>
            </dl>
          </>
        ) : null}
        {current === "Enforcement" ? (
          !data || !chartItems.length ? waiting : (
            <>
              <h3>Actions we hold, by year</h3>
              <ColumnChart caption={`${regulator.code} actions in our records by year`} items={chartItems} format={actionsText} height={150} />
              <p className="px-note">{thisYear} is still running.</p>
            </>
          )
        ) : null}
        {current === "Largest cases" ? (
          !data ? waiting : data.largestActions.length === 0 ? <p className="px-note">We hold no published amounts for {regulator.code}.</p> : (
            <ol className="reg-card__cases">
              {data.largestActions.slice(0, 5).map((action) => {
                const name = displayFirmName(action.firm_individual);
                return (
                  <li key={action.canonical_case_id || action.id}>
                    <Link to={`/search?regulator=${encodeURIComponent(regulator.code)}&q=${encodeURIComponent(name)}`}>
                      <span>{name}</span>
                      <small>{String(action.date_issued).slice(0, 4)}</small>
                      <b>{gbpCompact(Number(action.amount_gbp))}</b>
                    </Link>
                  </li>
                );
              })}
            </ol>
          )
        ) : null}
        {current === "Guide" && guide ? (
          <>
            <h3>{regulator.code} enforcement guide</h3>
            <p>Our guide to how {regulator.fullName} publishes enforcement and how to use its record.</p>
            <p><Link className="px-button" to={guide}>Read the guide</Link></p>
          </>
        ) : null}
      </div>
    </section>
  );
}

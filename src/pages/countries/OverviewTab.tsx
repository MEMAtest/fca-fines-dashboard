import { Suspense, useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, BookOpen, ChevronDown, TrendingUp } from "lucide-react";
import { CountryFlag } from "../../components/CountryFlag.js";
import { BANDS_DESCENDING, RISK_BANDS } from "../../components/risk/riskBands.js";
import { COUNTRY_CHECKS_RULE, COUNTRY_METHOD_LABEL, COUNTRY_WEIGHT_SUMMARY } from "../../data/countryRiskV3Presentation.js";
import { buildCountryChanges, CHANGE_KIND_LABELS } from "../../data/countryChanges.js";
import { formatDate, type CountryIndexEntry } from "../../data/countryView.js";
import { FATF_NEXT_PLENARY } from "../../data/fatfStatus.js";
import { countryPath, CountryRiskMap, type CountryCounts } from "./data.js";

const EXPLORE = ["GB", "US", "SG"];

function StatLine({ counts }: { counts: CountryCounts }) {
  const items = [
    { key: "complete", value: counts.complete, label: "Full information", to: "coverage=complete" },
    { key: "partial", value: counts.partial, label: "Some information missing", to: "coverage=provisional" },
    ...(counts.unscored ? [{ key: "unscored", value: counts.unscored, label: "Not enough to score", to: "coverage=insufficient-data" }] : []),
    { key: "black", value: counts.black, label: "FATF black list", to: "fatf=black", dot: "very-high" },
    { key: "grey", value: counts.grey, label: "FATF grey list", to: "fatf=grey", dot: "moderate" },
  ];
  return (
    <ul className="co-stats" aria-label="Coverage and FATF lists">
      <li className="co-stats__total">
        <Link to="/countries?tab=ratings"><b>{counts.total}</b> <span>jurisdictions</span></Link>
      </li>
      {items.map((item) => (
        <li key={item.key}>
          <Link to={`/countries?tab=ratings&${item.to}`}>
            <b>{"dot" in item && <i className={`co-dot co-dot--${item.dot}`} aria-hidden="true" />}{item.value}</b>
            <span>{item.label}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function Distribution({ counts }: { counts: CountryCounts }) {
  return (
    <div className="co-dist">
      <ul className="co-dist__legend">
        {BANDS_DESCENDING.map((band) => (
          <li key={band}>
            <Link to={`/countries?tab=ratings&band=${band}`}>
              <span><i className={`co-dot co-dot--${band}`} aria-hidden="true" />{RISK_BANDS[band].label}</span>
              <b>{counts.bands[band]}</b>
            </Link>
          </li>
        ))}
      </ul>
      <div className="co-dist__bar" role="img" aria-label={`Jurisdictions by risk: ${BANDS_DESCENDING.map((band) => `${RISK_BANDS[band].label} ${counts.bands[band]}`).join(", ")}`}>
        {BANDS_DESCENDING.map((band) => (
          <span key={band} className={`co-fill--${band}`} style={{ flexGrow: counts.bands[band] }} />
        ))}
      </div>
    </div>
  );
}

function ByRisk({ counts }: { counts: CountryCounts }) {
  const largest = Math.max(...BANDS_DESCENDING.map((band) => counts.bands[band]), 1);
  return (
    <section className="co-byrisk" aria-labelledby="co-byrisk-title">
      <h2 id="co-byrisk-title">Jurisdictions by risk</h2>
      <ul>
        {BANDS_DESCENDING.map((band) => (
          <li key={band}>
            <Link to={`/countries?tab=ratings&band=${band}`}>
              <i className={`co-dot co-dot--${band}`} aria-hidden="true" />
              <span className="co-byrisk__name">{RISK_BANDS[band].label}</span>
              <b>{counts.bands[band]}</b>
              <span className="co-byrisk__track" aria-hidden="true">
                <span className={`co-fill--${band}`} style={{ width: `${(counts.bands[band] / largest) * 100}%` }} />
              </span>
              <span className="co-byrisk__action">{RISK_BANDS[band].description}</span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="co-note">The colour shows country risk. Open a country’s profile for the checks that apply.</p>
    </section>
  );
}

function Disclosure({ id, title, icon, open, onToggle }: {
  id: string; title: string; icon: ReactNode; open: boolean; onToggle: () => void;
}) {
  return (
    <button type="button" className="px-button co-toggle" aria-expanded={open} aria-controls={id} onClick={onToggle}>
      {icon} {title} <ChevronDown size={16} aria-hidden="true" className="co-toggle__caret" />
    </button>
  );
}

export function OverviewTab({ index, counts }: { index: CountryIndexEntry[]; counts: CountryCounts }) {
  const [open, setOpen] = useState<"method" | "changes" | null>(null);
  const changes = useMemo(() => buildCountryChanges().slice(0, 5), []);
  const explore = EXPLORE.map((iso2) => index.find((entry) => entry.country.iso2 === iso2)).filter(
    (entry): entry is CountryIndexEntry => Boolean(entry),
  );
  const toggle = (key: "method" | "changes") => setOpen((value) => (value === key ? null : key));

  return (
    <div className="co">
      <div className="co-summary">
        <StatLine counts={counts} />
        <Distribution counts={counts} />
      </div>

      <div className="co-main">
        <section className="co-map" aria-label="World map of country risk. Select a country to open its report.">
          <Suspense fallback={<div className="co-map__wait" />}>
            <CountryRiskMap />
          </Suspense>
        </section>
        <ByRisk counts={counts} />
      </div>

      <div className="co-explore">
        <h2>Explore jurisdictions</h2>
        <ul>
          {explore.map((entry) => (
            <li key={entry.country.iso2}>
              <Link to={countryPath(entry.country)} className="co-explore__card">
                <CountryFlag iso2={entry.country.iso2} size="lg" />
                <span>
                  <strong>{entry.country.name}</strong>
                  <span>View risk profile <ArrowRight size={15} aria-hidden="true" /></span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <div className="co-explore__more">
          <Disclosure id="co-method" title="Methodology" icon={<BookOpen size={18} aria-hidden="true" />} open={open === "method"} onToggle={() => toggle("method")} />
          <Disclosure id="co-changes" title="What changed" icon={<TrendingUp size={18} aria-hidden="true" />} open={open === "changes"} onToggle={() => toggle("changes")} />
        </div>
      </div>

      <section id="co-method" className="px-panel co-open" hidden={open !== "method"} aria-label="Methodology">
        <h2>How a score works</h2>
        <p>{COUNTRY_METHOD_LABEL}. {COUNTRY_WEIGHT_SUMMARY}</p>
        <p>
          Scores run from 0 to 10, and higher means more underlying country risk. Missing information is never treated
          as zero risk, and countries without enough evidence get no score. Enforcement activity and corruption
          perception are useful context but do not change the score. Scores are checked again after each FATF plenary and
          when the governance or sanctions data is refreshed.
        </p>
        <dl className="co-bands">
          {BANDS_DESCENDING.map((band) => (
            <div key={band}>
              <dt><i className={`co-dot co-dot--${band}`} aria-hidden="true" />{RISK_BANDS[band].label}<small>{RISK_BANDS[band].range}</small></dt>
              <dd>{RISK_BANDS[band].description}</dd>
            </div>
          ))}
        </dl>
        <p>{COUNTRY_CHECKS_RULE}</p>
        <Link className="px-link" to="/countries/methodology">Read the full scoring methodology</Link>
      </section>

      <section id="co-changes" className="px-panel co-open" hidden={open !== "changes"} aria-label="What changed">
        <h2>Latest changes</h2>
        <ol className="co-changes">
          {changes.map((event, i) => (
            <li key={`${event.kind}-${i}`}>
              <time dateTime={event.date}>{formatDate(event.date)}</time>
              <span className="px-tag">{CHANGE_KIND_LABELS[event.kind]}</span>
              <span>{event.title}</span>
            </li>
          ))}
        </ol>
        <p className="co-note">Next FATF plenary expected {formatDate(FATF_NEXT_PLENARY)}.</p>
        <Link className="px-link" to="/countries/changes">See what changed in full</Link>
      </section>
    </div>
  );
}

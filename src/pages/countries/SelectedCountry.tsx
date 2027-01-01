import { useMemo } from "react";
import { Link } from "react-router-dom";
import { ExternalLink, Plus, Check } from "lucide-react";
import { CountryFlag } from "../../components/CountryFlag.js";
import { countryRecordsPath, formatCount, regulatorLines, shortCountryName, totalRecords } from "../../components/countryRecords.js";
import { RecordsByRegulator } from "../../components/RecordsByRegulator.js";
import { RiskPill } from "../../components/risk/RiskPill.js";
import { getRegulatorsForCountry } from "../../data/countryRegulatorMapping.js";
import { useRegulatorFigures } from "../../hooks/useRegulatorFigures.js";
import { buildCountryHubView, type CountryIndexEntry } from "../../data/countryView.js";
import { publicCountryRiskStatusLabel } from "../../data/countryRiskPresentation.js";
import { officialListNames } from "../../data/officialLists.js";
import { unscoredStatusLabel } from "../../data/unscoredStatus.js";
import { countryPath } from "./data.js";
import { countryBrief } from "../../data/countryBrief.js";

/** One country at a glance: score, what it asks of you, and where to go next. */
export function SelectedCountry({ entry, compared, onCompare }: {
  entry: CountryIndexEntry;
  compared: boolean;
  onCompare: () => void;
}) {
  const { country } = entry;
  const lists = useMemo(() => officialListNames(country.iso2), [country]);
  const view = useMemo(() => buildCountryHubView(country), [country]);
  const { decision, sanctionsCoverageComplete } = view;
  const brief = useMemo(() => countryBrief(view), [view]);
  return (
    <aside className="co-selected" aria-label={`Selected country: ${country.name}`}>
      <div className="co-selected__head">
        <CountryFlag iso2={country.iso2} size="xl" />
        <div>
          <h2>{country.name}</h2>
          <p>{country.region} · {country.subregion}{!country.unMember && country.parent ? " · dependent territory" : ""}</p>
        </div>
      </div>
      <div className="co-selected__score" aria-live="polite">
        {entry.score === null
          ? <b className="co-selected__none">Not scored</b>
          : <p><b>{entry.score.toFixed(1)}</b> / 10</p>}
        <RiskPill band={entry.band} missing={unscoredStatusLabel(country.iso2)} size="lg" />
      </div>
      <p className="co-selected__treatment">{decision.treatment}</p>
      <ul className="co-selected__facts">
        {decision.treatmentNote && <li>{decision.treatmentNote}</li>}
        {!sanctionsCoverageComplete && <li className="co-selected__warn">{brief.renewal
          ? <>{brief.restriction} <a href={brief.renewal.sourceUrl}>Read the EU decision</a></>
          : "Sanctions check incomplete. Confirm the effective dates in the official sources."}</li>}
        <li>{lists.length ? `Official lists: ${lists.join(", ")}` : "On none of the six official lists we check"}. <Link to={`${countryPath(country)}?tab=evidence&view=lists`}>See each list</Link></li>
        {entry.status !== "complete" && <li className="co-selected__warn">{publicCountryRiskStatusLabel(entry.status)}. Do not read this as low risk.</li>}
      </ul>
      <Records iso2={country.iso2} name={country.name} />
      <div className="co-selected__actions">
        <Link className="px-button px-button--primary" to={countryPath(country)}>
          <ExternalLink size={17} aria-hidden="true" /> Open country profile
        </Link>
        <button type="button" className="px-button" aria-pressed={compared} onClick={onCompare}>
          {compared ? <Check size={17} aria-hidden="true" /> : <Plus size={17} aria-hidden="true" />}
          {compared ? "Added to comparison" : "Add to comparison"}
        </button>
      </div>
    </aside>
  );
}

/** More rows than this push the panel past the map beside it. */
const BUSIEST = 4;

/** Who fines firms there and how often, from our own records. */
function Records({ iso2, name }: { iso2: string; name: string }) {
  const covered = getRegulatorsForCountry(iso2);
  const figures = useRegulatorFigures();
  if (!covered) return <p className="co-selected__records">We don’t hold regulator records for {name} yet.</p>;
  if (figures === null) return null;
  const lines = regulatorLines(covered, figures);
  const total = totalRecords(lines);
  return (
    <section className="co-selected__records" aria-label="Records by regulator">
      <h3>Records by regulator{lines.length > BUSIEST && <span>, busiest {BUSIEST} of {lines.length}</span>}</h3>
      <RecordsByRegulator lines={lines.slice(0, BUSIEST)} />
      <Link to={countryRecordsPath(iso2)}>View {total !== null && total > 1 ? `all ${formatCount(total)} ${shortCountryName(covered)} records` : `${shortCountryName(covered)} data`}</Link>
    </section>
  );
}

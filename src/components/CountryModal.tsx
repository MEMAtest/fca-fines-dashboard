/** What we hold on one country: its regulators, their records and their fines. Opens from the globe. */
import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ChevronRight } from "lucide-react";
import { getRegulatorsForCountry, type CountryInfo } from "../data/countryRegulatorMapping.js";
import { formatAmount } from "../hooks/useHomepageStats.js";
import { useRegulatorFigures } from "../hooks/useRegulatorFigures.js";
import { CountryFlag } from "./CountryFlag.js";
import { countryRecordsPath, formatCount, regionName, regulatorLines, shortCountryName, totalRecords, type RegulatorLine } from "./countryRecords.js";
import { InsightDialog } from "./insight/InsightDialog.js";
import { RecordsByRegulator } from "./RecordsByRegulator.js";
import { RegulatorMark } from "./RegulatorMark.js";
import "../styles/country-modal.css";

/** Up to this many regulators, every one is described. Beyond it the reader picks one. */
const SHOW_ALL = 2;

export function CountryModal({ countryCode, onClose }: { countryCode: string | null; onClose: () => void }) {
  const country = countryCode ? getRegulatorsForCountry(countryCode) : null;
  return country ? <CountryPanel key={country.countryCode} country={country} onClose={onClose} /> : null;
}

function CountryPanel({ country, onClose }: { country: CountryInfo; onClose: () => void }) {
  const figures = useRegulatorFigures();
  const lines = regulatorLines(country, figures);
  const total = totalRecords(lines);
  const many = lines.length > SHOW_ALL;
  const [picked, setPicked] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const selected = lines.find((line) => line.regulator.code === picked) ?? lines[0];
  const described = many && !open && figures !== null ? [selected] : lines;

  return (
    <InsightDialog
      className="country-ledger"
      eyebrow="RegActions"
      title={<>
        <CountryFlag iso2={country.countryCode} size="lg" />
        <span className="country-ledger__split">
          <span>{country.countryName}</span>
          <span className="country-ledger__region">{regionName(country.region)}</span>
        </span>
      </>}
      lead={<span className="country-ledger__split">
        <span><b>{lines.length}</b> {lines.length === 1 ? "regulator" : "regulators"} covered</span>
        {figures !== null && <span><b>{total === null ? "…" : formatCount(total)}</b> {total === 1 ? "record" : "records"} in dataset</span>}
      </span>}
      footer={
        <Link className="country-ledger__open" to={countryRecordsPath(country.countryCode)} onClick={onClose}>
          View {shortCountryName(country)} data <ArrowRight size={18} aria-hidden="true" />
        </Link>
      }
      onClose={onClose}
    >
      {figures === null
        ? <p className="country-ledger__failed" role="status">We can’t show the live figures right now. The records themselves still open below.</p>
        : <section className="country-ledger__chart" aria-label={open ? "Regulator details" : "Records by regulator"}>
          <div className="country-ledger__bar">
            <h3>{open ? `All ${lines.length} regulators` : "Records by regulator"}</h3>
            {many && <button type="button" onClick={() => setOpen(!open)}>{open ? "Back to the chart" : "See all regulator details"}</button>}
          </div>
          {!open && <RecordsByRegulator
            lines={lines}
            {...(many ? { selected: selected.regulator.code, onSelect: setPicked } : {})}
          />}
        </section>}
      <ul className="country-ledger__details" aria-live={many && !open ? "polite" : undefined}>
        {described.map((line) => <Detail key={line.regulator.code} line={line} onOpen={onClose} />)}
      </ul>
    </InsightDialog>
  );
}

function Detail({ line: { regulator, figures }, onOpen }: { line: RegulatorLine; onOpen: () => void }) {
  return (
    <li>
      <Link to={`/regulators/${regulator.code.toLowerCase()}`} onClick={onOpen}>
        <span className="country-ledger__who">
          <RegulatorMark regulator={regulator.code} />
          <span><b>{regulator.code}</b><small>{regulator.fullName}</small></span>
        </span>
        {figures && <span className="country-ledger__figures">
          <span><b>{formatCount(figures.count)}</b><small>{figures.count === 1 ? "record" : "records"}</small></span>
          {figures.total > 0 ? <>
            <span><b>{formatAmount(figures.total)}</b><small>total fines</small></span>
            <span><b>{formatAmount(figures.maxFine)}</b><small>largest fine</small></span>
          </> : <em>Fine amounts not supplied</em>}
        </span>}
        <ChevronRight size={17} aria-hidden="true" />
      </Link>
    </li>
  );
}

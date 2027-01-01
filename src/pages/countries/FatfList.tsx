import { useMemo, useState } from "react";
import { titleYear } from "../../data/scoreMovers.js";
import { Link } from "react-router-dom";
import { ArrowDownUp, Download, ExternalLink, Search } from "lucide-react";
import { requireExportAccess } from "../../account/exportAccess.js";
import { CountryFlag } from "../../components/CountryFlag.js";
import { SelectField } from "../../components/premium/Layout.js";
import { countrySlug, getCountryByIso2, type Country } from "../../data/countries.js";
import { formatDate } from "../../data/countryView.js";
import {
  FATF_LAST_PLENARY, FATF_NEXT_PLENARY, FATF_RECENT_CHANGES, FATF_SOURCE_URL, FATF_STATUS,
  FATF_UPDATED_THIS_CYCLE, fatfChangesByCycle, isFatfUpdatedThisCycle, type FatfChange, type FatfStatus,
} from "../../data/fatfStatus.js";
import { fatfListSeo } from "../../data/pageSeo.js";
import { useSEO } from "../../hooks/useSEO.js";
import { csvCell } from "../../utils/csvFile.js";
import { saveCsvFile } from "../../utils/fileDownload.js";
import "../../styles/countries.css";
import "../../styles/fatf-list.css";

// The FATF grey and black list (/countries/fatf-grey-list).

interface Listed { country: Country; fatf: FatfStatus; isNew: boolean; isUpdated: boolean }
type Sort = "change" | "name";

const ADDED = new Set(FATF_RECENT_CHANGES.filter((change) => change.change === "added").map((change) => change.iso2));

const LISTED: Listed[] = FATF_STATUS.flatMap((fatf) => {
  const country = getCountryByIso2(fatf.iso2);
  return country ? [{ country, fatf, isNew: ADDED.has(fatf.iso2), isUpdated: isFatfUpdatedThisCycle(fatf.iso2) }] : [];
});

const REGIONS = [...LISTED.reduce((counts, { country }) => counts.set(country.region, (counts.get(country.region) ?? 0) + 1), new Map<string, number>())]
  .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

const LISTS = [
  { listing: "call-for-action", tone: "black", title: "Black list", official: "Call for action" },
  { listing: "increased-monitoring", tone: "grey", title: "Grey list", official: "Increased monitoring" },
] as const;

const MEASURES = {
  "countermeasures": "Countermeasures",
  "enhanced-due-diligence": "Enhanced due diligence",
};

const COUNTERMEASURES = new Intl.ListFormat("en-GB").format(
  LISTED.filter(({ fatf }) => fatf.requiredAction === "countermeasures").map(({ country }) => country.name),
);

const byName = (a: Listed, b: Listed) => a.country.name.localeCompare(b.country.name);
const recent = (item: Listed) => (item.isNew ? 2 : item.isUpdated ? 1 : 0);

async function downloadCsv() {
  const grant = await requireExportAccess({ what: "fatf list", format: "csv", rows: LISTED.length });
  if (!grant) return;
  const rows = [
    ["Country", "List", "Region", "Status change", "Since"],
    ...LISTED.map(({ country, fatf, isNew, isUpdated }) => [
      country.name,
      fatf.listing === "call-for-action" ? "Black list" : "Grey list",
      country.region,
      isNew ? "New" : isUpdated ? "Updated" : "",
      fatf.since ?? "",
    ]),
  ];
  saveCsvFile(grant, rows.map((row) => row.map(csvCell).join(",")).join("\n"), `fatf-monitoring-${FATF_LAST_PLENARY}.csv`);
}

function Names({ of }: { of: string[] }) {
  if (!of.length) return <>None</>;
  return <>{of.map((iso2, at) => {
    const country = getCountryByIso2(iso2);
    return <span key={iso2}>{at > 0 && ", "}{country ? <Link to={`/countries/${countrySlug(country)}`}>{country.name}</Link> : iso2}</span>;
  })}</>;
}
const codes = (changes: FatfChange[]) => changes.map((change) => change.iso2);

function Row({ item: { country, fatf, isNew, isUpdated } }: { item: Listed }) {
  const note = [
    fatf.requiredAction ? MEASURES[fatf.requiredAction] : country.region,
    fatf.since && `since ${formatDate(fatf.since)}`,
  ].filter(Boolean).join(", ");
  return (
    <li>
      <Link to={`/countries/${countrySlug(country)}`}>
        <CountryFlag iso2={country.iso2} />
        <span><strong>{country.name}</strong><small>{note}</small></span>
        {(isNew || isUpdated) && <em>{isNew ? "New" : "Updated"}</em>}
      </Link>
    </li>
  );
}

export function FatfList() {
  useSEO({ ...fatfListSeo(), canonicalPath: "/countries/fatf-grey-list", ogType: "website" });
  const [query, setQuery] = useState("");
  const [region, setRegion] = useState("");
  const [sort, setSort] = useState<Sort>("change");
  const cycles = useMemo(fatfChangesByCycle, []);

  const total = (listing: FatfStatus["listing"]) => LISTED.filter((item) => item.fatf.listing === listing).length;
  const typed = query.trim().toLowerCase();
  const shown = LISTED
    .filter(({ country }) => (!region || country.region === region) && country.name.toLowerCase().includes(typed))
    .sort((a, b) => (sort === "change" ? recent(b) - recent(a) : 0) || byName(a, b));

  return (
    <div className="px-page co-page">
      <div className="co fl">
        <header className="co-head">
          <div className="co-head__text">
            <h1>FATF grey list and black list {titleYear()}</h1>
            <p>
              {total("increased-monitoring")} countries are on the grey list and {total("call-for-action")} on the black list,
              as of {formatDate(FATF_LAST_PLENARY)}. FATF next meets in {formatDate(FATF_NEXT_PLENARY)}.
            </p>
          </div>
          <div className="fl-actions">
            <button type="button" className="px-button" onClick={downloadCsv}><Download size={18} aria-hidden="true" /> Download list</button>
            <Link className="px-button" to="/countries/changes">What changed</Link>
          </div>
        </header>

        <div className="fl-grid">
          <section aria-label="Listed countries">
            <div className="fl-filters">
              <label className="px-search">
                <Search size={18} aria-hidden="true" />
                <input type="search" placeholder="Search listed countries" aria-label="Search listed countries" value={query} onChange={(event) => setQuery(event.target.value)} />
              </label>
              <SelectField icon={ArrowDownUp} label="Sort by" value={sort} onChange={(value) => setSort(value as Sort)}>
                <option value="change">Latest change</option>
                <option value="name">Name</option>
              </SelectField>
            </div>
            <div className="fl-regions" role="group" aria-label="Region">
              {[["", LISTED.length] as const, ...REGIONS].map(([name, count]) => (
                <button key={name} type="button" aria-pressed={region === name} onClick={() => setRegion(name)}>{name || "All regions"} <b>{count}</b></button>
              ))}
            </div>
            {LISTS.map(({ listing, tone, title, official }) => {
              const items = shown.filter((item) => item.fatf.listing === listing);
              return items.length > 0 && (
                <section key={listing} className={`fl-list fl-list--${tone}`} aria-labelledby={`fl-${tone}`}>
                  <h2 id={`fl-${tone}`}>{title} <small>{official}, {items.length} {items.length === 1 ? "country" : "countries"}</small></h2>
                  <ul>{items.map((item) => <Row key={item.country.iso2} item={item} />)}</ul>
                </section>
              );
            })}
            {!shown.length && <p className="co-note" role="status">No listed country matches. It may not be on either list.</p>}
          </section>

          <aside className="fl-side" aria-labelledby="fl-means">
            <h2 id="fl-means">What it means for your firm</h2>
            <dl>
              <dt>Black list</dt>
              <dd>FATF calls for enhanced due diligence, and for countermeasures against {COUNTERMEASURES}. Check sanctions before anything else.</dd>
              <dt>Grey list</dt>
              <dd>The country has agreed to fix weaknesses by set dates. Take the listing into account in your risk assessment, and check whether your own law asks for more.</dd>
            </dl>
            <ol>
              <li>Find customers, owners and payments linked to a listed country.</li>
              <li>Check their due diligence and source of funds.</li>
              <li>Look again after each FATF meeting.</li>
            </ol>
            <Link className="px-link" to="/countries">See every country’s risk rating</Link>
          </aside>
        </div>

        <section className="fl-history" aria-labelledby="fl-history">
          <h2 id="fl-history">What changed at each meeting</h2>
          <ol>
            {cycles.map((cycle, at) => (
              <li key={cycle.date}>
                <h3>{formatDate(cycle.date)}</h3>
                <p><b>Added</b> <Names of={codes(cycle.added)} /></p>
                <p><b>Removed</b> <Names of={codes(cycle.removed)} /></p>
                {at === 0 && FATF_UPDATED_THIS_CYCLE.length > 0 && <p><b>Updated</b> <Names of={FATF_UPDATED_THIS_CYCLE} /></p>}
              </li>
            ))}
          </ol>
        </section>

        <div className="co-foot">
          <p>
            Source: <a href={FATF_SOURCE_URL} target="_blank" rel="noopener noreferrer">FATF black and grey lists <ExternalLink size={12} aria-hidden="true" /></a>.
            {" "}We also check the lists against FinCEN’s notice after each meeting. FATF calls these meetings plenaries.
          </p>
        </div>
      </div>
    </div>
  );
}

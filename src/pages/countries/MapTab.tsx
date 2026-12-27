import { Suspense } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CountryFlag } from "../../components/CountryFlag.js";
import type { CountryIndexEntry } from "../../data/countryView.js";
import { countryPath, CountryRiskMap, FILTER_KEYS, matchesFilters, readFilters } from "./data.js";
import { JurisdictionFilters } from "./JurisdictionFilters.js";
import { CompareTray, type Selection } from "./RatingsTab.js";
import { SelectedCountry } from "./SelectedCountry.js";

export function MapTab({ index, regions, sanctionsReady, onSelect, ...selection }: {
  index: CountryIndexEntry[];
  regions: string[];
  sanctionsReady: boolean;
  onSelect: (iso2: string) => void;
} & Selection) {
  const [params, setParams] = useSearchParams();
  const filters = readFilters(params);
  const filtered = FILTER_KEYS.some((key) => filters[key]);
  const matching = new Set(index.filter((entry) => matchesFilters(entry, filters, sanctionsReady)).map((entry) => entry.country.iso2));
  const scored = new Set(index.filter((entry) => entry.score !== null).map((entry) => entry.country.iso2));
  const spotlight = index.filter((entry) => entry.score !== null && entry.resultKind !== "indicative-governance-proxy").slice(0, 12);
  const { selected, compare, toggleCompare } = selection;

  const set = (changes: Record<string, string>) => setParams((current) => {
    const next = new URLSearchParams(current);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    return next;
  }, { replace: true });

  return (
    <>
      <div className="px-filters">
        <JurisdictionFilters filters={filters} regions={regions} sanctionsReady={sanctionsReady} onChange={(key, value) => set({ [key]: value })} />
      </div>
      <p className="co-browse__count" aria-live="polite">
        {matching.size} of {index.length} jurisdictions shown. Select one on the map or search above.
        {filtered && <button type="button" className="px-link" onClick={() => set(Object.fromEntries(FILTER_KEYS.map((key) => [key, ""])))}>Clear filters</button>}
      </p>
      <div className="co-ratings">
        <section className="px-panel co-mappanel" aria-label="World map of country risk">
          <Suspense fallback={<div className="co-map__wait" />}>
            <CountryRiskMap
              onSelect={onSelect}
              selectedIso2={selected.country.iso2}
              dimUnmatched={filtered ? (iso2) => scored.has(iso2) && !matching.has(iso2) : undefined}
            />
          </Suspense>
        </section>
        <SelectedCountry
          entry={selected}
          compared={compare.some((entry) => entry.country.iso2 === selected.country.iso2)}
          onCompare={() => toggleCompare(selected.country.iso2)}
        />
      </div>
      <section className="co-spotlight" aria-labelledby="co-spotlight-title">
        <h2 id="co-spotlight-title">Highest scores</h2>
        <ul>
          {spotlight.map((entry) => (
            <li key={entry.country.iso2}>
              <Link to={countryPath(entry.country)}>
                <CountryFlag iso2={entry.country.iso2} size="sm" />
                <span>{entry.country.name}</span>
                <b className={`risk-pill risk-pill--sm risk-pill--${entry.band}`}>{entry.score!.toFixed(1)}</b>
              </Link>
            </li>
          ))}
        </ul>
        <Link className="px-link" to="/countries/fatf-grey-list">FATF grey and black list</Link>
      </section>
      <CompareTray {...selection} />
    </>
  );
}

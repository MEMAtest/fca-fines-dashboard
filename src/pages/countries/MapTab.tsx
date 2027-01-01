import { Suspense, useMemo, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Map as MapIcon } from "lucide-react";
import { SelectField } from "../../components/premium/Layout.js";
import { CountryFlag } from "../../components/CountryFlag.js";
import type { CountryIndexEntry } from "../../data/countryView.js";
import { mostOnOneList } from "../../data/sanctionedNames.js";
import { useSanctionedNames } from "../../hooks/useSanctionedNames.js";
import { countryPath, CountryRiskMap, FILTER_KEYS, matchesFilters, readFilters, upgradeFilterParams } from "./data.js";
import { JurisdictionFilters } from "./JurisdictionFilters.js";
import { buildLayer, LAYERS, membersOf, readLayer, type MapLayer } from "./mapLayers.js";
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
  const layers = LAYERS.filter((item) => item.id !== "sanctions" || sanctionsReady);
  const asked = readLayer(params.get("layer"));
  const chosen = layers.some((item) => item.id === asked) ? asked : "score";
  const names = useSanctionedNames(chosen === "names");
  const layer = useMemo(() => (chosen === "names" && names.state !== "ready" ? null : buildLayer(chosen, index, names.lists)), [chosen, index, names]);

  const set = (changes: Record<string, string>) => setParams((current) => {
    const next = upgradeFilterParams(new URLSearchParams(current));
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    return next;
  }, { replace: true });

  return (
    <>
      <div className="co-layers" role="group" aria-label="Show on the map">
        {layers.map((item) => (
          <button key={item.id} type="button" aria-pressed={item.id === chosen} onClick={() => set({ layer: item.id === "score" ? "" : item.id })}>{item.label}</button>
        ))}
      </div>
      <div className="px-filters co-layers__pick">
        <SelectField icon={MapIcon} label="Show" value={chosen} onChange={(value) => set({ layer: value === "score" ? "" : value })}>
          {layers.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
        </SelectField>
      </div>
      <div className="px-filters">
        <JurisdictionFilters filters={filters} regions={regions} sanctionsReady={sanctionsReady} onChange={(key, value) => set({ [key]: value })} />
      </div>
      {layer && <p className="co-layers__about">{layer.about}</p>}
      {chosen === "names" && names.state === "loading" && <p className="co-layers__about" role="status">Loading the counts. The map shows the risk score until they arrive.</p>}
      {chosen === "names" && names.state === "failed" && <p className="co-layers__about" role="status">We can’t show the counts right now, so the map is showing the risk score.</p>}
      {(!layer || filtered) && <p className="co-browse__count" aria-live="polite">
        {matching.size} of {index.length} jurisdictions shown. Select one on the map or search above.
        {filtered && <button type="button" className="px-link" onClick={() => set(Object.fromEntries(FILTER_KEYS.map((key) => [key, ""])))}>Clear filters</button>}
      </p>}
      <div className="co-ratings">
        <section className="px-panel co-mappanel" aria-label="World map of country risk">
          <Suspense fallback={<div className="co-map__wait" />}>
            <CountryRiskMap
              onSelect={onSelect}
              selectedIso2={selected.country.iso2}
              layer={layer}
              dimUnmatched={filtered ? (iso2) => (Boolean(layer) || scored.has(iso2)) && !matching.has(iso2) : undefined}
            />
          </Suspense>
        </section>
        <SelectedCountry
          entry={selected}
          compared={compare.some((entry) => entry.country.iso2 === selected.country.iso2)}
          onCompare={() => toggleCompare(selected.country.iso2)}
        />
      </div>
      {layer ? <OnTheList layer={layer} index={index} count={chosen === "names" ? (code) => mostOnOneList(names.lists, code) : undefined} /> : <section className="co-spotlight" aria-labelledby="co-spotlight-title">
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
      </section>}
      <CompareTray {...selection} />
    </>
  );
}

/** The counts run to nearly every country, so only the top of them is named here. */
const TOP = 10;

/** The places on the chosen list by name, because small islands are hard to see on a map. */
function OnTheList({ layer, index, count }: { layer: MapLayer; index: CountryIndexEntry[]; count?: (iso2: string) => number }) {
  const countries = new Map(index.map((entry) => [entry.country.iso2, entry.country]));
  const link = (code: string, extra?: ReactNode) => {
    const country = countries.get(code)!;
    return <li key={code}><Link to={`${countryPath(country)}?tab=evidence&view=lists`}><CountryFlag iso2={code} size="sm" /><span>{country.name}</span>{extra}</Link></li>;
  };
  return (
    <section className="co-spotlight" aria-labelledby="co-spotlight-title">
      <h2 id="co-spotlight-title">{layer.title}{layer.total !== undefined && `: ${layer.total}`}</h2>
      {count ? (
        <ul>{membersOf(layer).slice(0, TOP).map(({ code }) => link(code, <b>{count(code).toLocaleString("en-GB")}</b>))}</ul>
      ) : layer.groups.map((group) => (
        <div key={group.label} className="co-members">
          <h3><i style={{ background: group.colour }} aria-hidden="true" />{group.label} <span>{group.codes.length}</span></h3>
          <ul>{group.codes.map((code) => link(code))}</ul>
        </div>
      ))}
    </section>
  );
}

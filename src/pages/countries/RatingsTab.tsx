import { useEffect, useRef } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowRight, ArrowUpDown, BarChart3, Check, LayoutGrid, Plus, X } from "lucide-react";
import { CountryFlag } from "../../components/CountryFlag.js";
import { SelectField } from "../../components/premium/Layout.js";
import { Pager, pageFrom } from "../../components/premium/Pager.js";
import { RiskSpectrum } from "../../components/risk/RiskSpectrum.js";
import { BANDS_ASCENDING, RISK_BANDS } from "../../components/risk/riskBands.js";
import { comparePath } from "../../data/countryCompare.js";
import type { CountryIndexEntry } from "../../data/countryView.js";
import { unscoredStatusLabel } from "../../data/unscoredStatus.js";
import { countryPath, FILTER_KEYS, matchesFilters, readFilters, sortEntries, upgradeFilterParams, type CountryCounts, type SortKey } from "./data.js";
import { JurisdictionFilters } from "./JurisdictionFilters.js";
import { SelectedCountry } from "./SelectedCountry.js";

export interface Selection {
  selected: CountryIndexEntry;
  compare: CountryIndexEntry[];
  comparing: boolean;
  toggleCompare: (iso2: string) => void;
  clearCompare: () => void;
}

export const RATINGS_PAGE_SIZE = 20;

export function CompareTray({ compare, comparing, toggleCompare, clearCompare }: Omit<Selection, "selected">) {
  if (!comparing && compare.length === 0) return null;
  const [a, b] = compare;
  return (
    <div className="co-tray" role="region" aria-label="Comparison">
      <p aria-live="polite">
        {compare.length === 2 ? "Ready to compare" : compare.length === 1 ? "Add one more country" : "Pick two countries to compare"}
      </p>
      <ul>
        {compare.map((entry) => (
          <li key={entry.country.iso2}>
            <CountryFlag iso2={entry.country.iso2} size="sm" />
            {entry.country.name}
            <button type="button" aria-label={`Remove ${entry.country.name} from comparison`} onClick={() => toggleCompare(entry.country.iso2)}>
              <X size={15} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      <div className="co-tray__actions">
        {a && b && (
          <Link className="px-button px-button--primary" to={comparePath(a.country, b.country)}>
            Compare <ArrowRight size={16} aria-hidden="true" />
          </Link>
        )}
        <button type="button" className="px-link" onClick={clearCompare}>Cancel</button>
      </div>
    </div>
  );
}

function CardGrid({ rows, compare, toggleCompare }: { rows: CountryIndexEntry[] } & Pick<Selection, "compare" | "toggleCompare">) {
  return (
    <ul className="co-cards">
      {rows.map((entry) => {
        const added = compare.some((item) => item.country.iso2 === entry.country.iso2);
        return (
          <li key={entry.country.iso2} className={added ? "is-compared" : undefined}>
            <Link to={countryPath(entry.country)}>
              <CountryFlag iso2={entry.country.iso2} size="lg" />
              <strong>{entry.country.name}</strong>
              <span className="co-cards__score">
                {entry.score !== null && entry.band
                  ? <><i className={`co-dot co-dot--${entry.band}`} aria-hidden="true" />{entry.score.toFixed(1)} {RISK_BANDS[entry.band].label}</>
                  : unscoredStatusLabel(entry.country.iso2)}
              </span>
            </Link>
            <button
              type="button"
              aria-pressed={added}
              aria-label={added ? `Remove ${entry.country.name} from comparison` : `Add ${entry.country.name} to comparison`}
              onClick={() => toggleCompare(entry.country.iso2)}
            >
              {added ? <Check size={16} aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function ChartList({ rows, start }: { rows: CountryIndexEntry[]; start: number }) {
  return (
    <ol className="co-bars" start={start}>
      {rows.map((entry) => (
        <li key={entry.country.iso2}>
          <Link to={countryPath(entry.country)}>
            <CountryFlag iso2={entry.country.iso2} size="sm" />
            <span className="co-bars__name">{entry.country.name}</span>
            <span className="co-bars__track" aria-hidden="true">
              {entry.score !== null && entry.band && <span className={`co-fill--${entry.band}`} style={{ width: `${entry.score * 10}%` }} />}
            </span>
            <b>{entry.score === null ? "" : entry.score.toFixed(1)}</b>
            <span className="co-bars__band">{entry.band ? RISK_BANDS[entry.band].label : unscoredStatusLabel(entry.country.iso2)}</span>
          </Link>
        </li>
      ))}
    </ol>
  );
}

export function RatingsTab({ index, counts, regions, sanctionsReady, ...selection }: {
  index: CountryIndexEntry[];
  counts: CountryCounts;
  regions: string[];
  sanctionsReady: boolean;
} & Selection) {
  const [params, setParams] = useSearchParams();
  const filters = readFilters(params);
  const sort = (params.get("sort") ?? "risk") as SortKey;
  const view = params.get("view") === "chart" ? "chart" : "cards";
  const rows = sortEntries(index.filter((entry) => matchesFilters(entry, filters, sanctionsReady)), sort);
  const filtered = FILTER_KEYS.some((key) => filters[key]);
  const browse = useRef<HTMLElement>(null);
  const { selected, compare, toggleCompare } = selection;
  const pages = Math.max(1, Math.ceil(rows.length / RATINGS_PAGE_SIZE));
  const page = pageFrom(params.get("page"), pages);
  const first = (page - 1) * RATINGS_PAGE_SIZE;
  const shown = rows.slice(first, first + RATINGS_PAGE_SIZE);
  const selectedAdded = compare.some((entry) => entry.country.iso2 === selected.country.iso2);

  const set = (changes: Record<string, string>) => setParams((current) => {
    const next = upgradeFilterParams(new URLSearchParams(current));
    // A new filter or order starts again at the first page.
    next.delete("page");
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    return next;
  }, { replace: true });

  // Arriving from a figure on the overview: go straight to the list it named.
  useEffect(() => {
    if (filtered) browse.current?.scrollIntoView?.({ block: "start" });
    // Only on arrival, not each time a filter changes here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <div className="co-ratings">
        <section className="co-spectrum" aria-labelledby="co-spectrum-title">
          <h2 id="co-spectrum-title">Global country risk spectrum</h2>
          <p>Country risk score from 0 (lower risk) to 10 (very high risk).</p>
          <RiskSpectrum score={selected.score} band={selected.band} name={selected.country.name} missing={unscoredStatusLabel(selected.country.iso2)} />
          <ul className="co-spectrum__counts">
            <li><button type="button" aria-pressed={!filtered} onClick={() => set(Object.fromEntries(FILTER_KEYS.map((key) => [key, ""])))}><b>{counts.total}</b><span>Total jurisdictions</span></button></li>
            {BANDS_ASCENDING.map((band) => (
              <li key={band}>
                <button type="button" aria-pressed={filters.band === band} onClick={() => set({ band: filters.band === band ? "" : band })}>
                  <b><i className={`co-dot co-dot--${band}`} aria-hidden="true" />{counts.bands[band]}</b>
                  <span>{RISK_BANDS[band].label} risk</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
        <SelectedCountry entry={selected} compared={selectedAdded} onCompare={() => toggleCompare(selected.country.iso2)} />
      </div>

      <section className="co-browse" ref={browse} aria-labelledby="co-browse-title">
        <div className="co-browse__head">
          <h2 id="co-browse-title">Browse all jurisdictions</h2>
          <div className="px-segmented" role="group" aria-label="How to show the list">
            <button type="button" aria-pressed={view === "chart"} onClick={() => set({ view: "chart" })}><BarChart3 size={16} aria-hidden="true" /> Chart view</button>
            <button type="button" aria-pressed={view === "cards"} onClick={() => set({ view: "" })}><LayoutGrid size={16} aria-hidden="true" /> List view</button>
          </div>
        </div>
        <div className="px-filters">
          <JurisdictionFilters filters={filters} regions={regions} sanctionsReady={sanctionsReady} onChange={(key, value) => set({ [key]: value })} />
          <SelectField icon={ArrowUpDown} label="Sort" value={sort} onChange={(value) => set({ sort: value === "risk" ? "" : value })}>
            <option value="risk">Highest risk</option>
            <option value="lower">Lowest risk</option>
            <option value="name">Name</option>
            <option value="region">Region</option>
          </SelectField>
        </div>
        <p className="co-browse__count" aria-live="polite">
          {rows.length} of {index.length} jurisdictions
          {filtered && <button type="button" className="px-link" onClick={() => set(Object.fromEntries(FILTER_KEYS.map((key) => [key, ""])))}>Clear filters</button>}
        </p>
        {rows.length === 0
          ? <p className="px-empty">No jurisdictions match these filters.</p>
          : view === "chart" ? <ChartList rows={shown} start={first + 1} /> : <CardGrid rows={shown} compare={compare} toggleCompare={toggleCompare} />}
        <Pager page={page} pages={pages} label="Country list pages" />
      </section>
      <CompareTray {...selection} />
    </>
  );
}

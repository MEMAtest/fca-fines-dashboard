import { useState, type FormEvent } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { askPath, isQuestion } from "../../data/ask.js";
import { CONTROL_DEFINITIONS } from "../../data/controlTaxonomy.js";
import { COUNTRIES, getCountryByIso2 } from "../../data/countries.js";
import { PUBLIC_REGULATOR_NAV_ITEMS } from "../../data/regulatorCoverage.js";
import { formatBreachCategory, isThemeCategory } from "../../utils/labelConversion.js";
import { monthName } from "../../utils/periodInsight.js";
import { formatWorkspaceAmount } from "../../utils/workspaceAnalytics.js";
import { SelectField } from "../premium/Layout.js";
import { ScopePicker } from "../ScopePicker.js";
import "../../styles/scope-picker.css";
import type { ExplorerSearch } from "./useExplorerSearch.js";

const EXAMPLES = ["cash failures", "customer due diligence", "CASS client money"];
const FIRST_YEAR = 1990;
const REGULATORS = [...PUBLIC_REGULATOR_NAV_ITEMS].sort((a, b) => a.code.localeCompare(b.code));

const regulatorLabel = (code: string) => {
  const item = REGULATORS.find((entry) => entry.code === code);
  return item ? `${code} · ${item.country}` : code;
};

export const CLEARED = {
  q: null, control: null, finesOnly: null, regulator: null, country: null, countryScope: null, year: null,
  month: null, theme: null, sector: null, minAmount: null, maxAmount: null, sort: null, order: null,
};

interface Props {
  search: ExplorerSearch;
  queryDraft: string;
  setQueryDraft: (value: string) => void;
  themeOptions: string[];
  sectorOptions: string[];
}

export function ExplorerFilters({ search, queryDraft, setQueryDraft, themeOptions, sectorOptions }: Props) {
  const {
    q, regulator, country, countryScope, selectedRegulators, parsedControlIntent, selectedControlCodes, finesOnly,
    year, month, breachCategory, sector, minAmount, maxAmount, resolvedScope, loading, hasActiveFilters, update,
  } = search;
  const navigate = useNavigate();
  const [more, setMore] = useState(false);

  const selectedThemes = breachCategory.split(",").filter(Boolean);
  const countryValue = country || (countryScope === "worldwide"
    ? ""
    : resolvedScope?.countrySource === "query_hint"
      ? resolvedScope.countryCodes?.length === 1 ? resolvedScope.countryCodes[0] : "__query_scope__"
      : !resolvedScope ? loading ? "__resolving__" : "__unavailable__" : "");

  const yearValue = year
    ? String(year)
    : resolvedScope?.yearSource === "query_hint" && resolvedScope.year
      ? String(resolvedScope.year)
      : "";
  const stripYearFromQuery = (text: string) =>
    text.replace(/(?:^|\s)(?:(?:in|from|for|during|of)\s+)?(?:199\d|20[0-3]\d)(?=$|\s|[.,;?!])/gi, " ").replace(/\s+/g, " ").trim();
  const setControls = (controls: string[], fines = finesOnly) => update({
    q: parsedControlIntent ? parsedControlIntent.residualQuery : q || null,
    control: controls.join(","),
    finesOnly: fines ? "1" : null,
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (isQuestion(queryDraft)) navigate(askPath(queryDraft));
    else update({ q: queryDraft });
  };

  const subjects = [...new Set([...themeOptions.filter((item) => isThemeCategory(item)), ...selectedThemes])]
    .sort((a, b) => formatBreachCategory(a).localeCompare(formatBreachCategory(b)));
  const years = Array.from({ length: new Date().getUTCFullYear() - FIRST_YEAR + 1 }, (_, index) => new Date().getUTCFullYear() - index);
  if (year && !years.includes(year)) years.push(year);

  const chips: Array<{ key: string; label: string; remove: () => void }> = [
    ...selectedRegulators.map((code) => ({
      key: `regulator-${code}`, label: code,
      remove: () => update({ regulator: selectedRegulators.filter((item) => item !== code).join(",") }),
    })),
    ...(country ? [{ key: "country", label: country.split(",").map((code) => getCountryByIso2(code)?.name ?? code).join(", "), remove: () => update({ country: null, countryScope: "worldwide" }) }] : []),
    ...selectedThemes.map((code) => ({
      key: `theme-${code}`, label: formatBreachCategory(code),
      remove: () => update({ theme: selectedThemes.filter((item) => item !== code).join(",") || null }),
    })),
    ...(year ? [{ key: "year", label: month ? `${monthName(month)} ${year}` : String(year), remove: () => update({ year: null, month: null }) }] : []),
    ...(sector ? [{ key: "sector", label: sector, remove: () => update({ sector: null }) }] : []),
    ...selectedControlCodes.map((code) => ({
      key: `control-${code}`,
      label: CONTROL_DEFINITIONS.find((item) => item.code === code)?.label ?? formatBreachCategory(code),
      remove: () => setControls(selectedControlCodes.filter((item) => item !== code)),
    })),
    ...(finesOnly ? [{ key: "fines", label: "Fines only", remove: () => setControls(selectedControlCodes, false) }] : []),
    ...(minAmount ? [{ key: "min", label: `From ${formatWorkspaceAmount(minAmount, "GBP")}`, remove: () => update({ minAmount: null }) }] : []),
    ...(maxAmount ? [{ key: "max", label: `Up to ${formatWorkspaceAmount(maxAmount, "GBP")}`, remove: () => update({ maxAmount: null }) }] : []),
  ];
  const hidden = [month, sector, selectedControlCodes.length, finesOnly, minAmount, maxAmount].filter(Boolean).length;

  return (
    <div className="explorer-filters">
      <div className="explorer-filters__row">
        <form className="px-search explorer-search" role="search" onSubmit={submit}>
          <Search size={19} aria-hidden="true" />
          <input value={queryDraft} onChange={(event) => setQueryDraft(event.target.value)} placeholder="Firm or specific control" aria-label="Search enforcement evidence" />
          {q ? <button type="button" className="explorer-search__clear" onClick={() => { setQueryDraft(""); update({ q: null }); }} aria-label="Clear search"><X size={16} /></button> : null}
          <button type="submit" className="explorer-search__go">Search</button>
        </form>
        <SelectField label="Country" value={countryValue} onChange={(value) => update({ country: value || null, countryScope: value ? null : "worldwide" })}>
          {countryValue === "__resolving__" ? <option value="__resolving__" disabled>…</option> : null}
          {countryValue === "__unavailable__" ? <option value="__unavailable__" disabled>Unavailable</option> : null}
          {countryValue === "__query_scope__" ? <option value="__query_scope__" disabled>Several, from search</option> : null}
          <option value="">All</option>
          {country.includes(",") ? <option value={country}>{country}</option> : null}
          {COUNTRIES.map((item) => <option key={item.iso2} value={item.iso2}>{item.name}</option>)}
        </SelectField>
        <ScopePicker label="Regulator" options={REGULATORS.map((item) => item.code)} value={regulator} format={regulatorLabel} formatChosen={(code) => code} onChange={(value) => update({ regulator: value === "All" ? null : value })} />
        <ScopePicker label="Breach type" options={subjects} value={breachCategory} format={formatBreachCategory} onChange={(value) => update({ theme: value === "All" ? null : value })} />
        <SelectField
          label="Year"
          value={yearValue}
          onChange={(value) => {
            const nextQuery = resolvedScope?.yearSource === "query_hint" && q ? stripYearFromQuery(q) : q;
            update({
              ...(resolvedScope?.yearSource === "query_hint" ? { q: nextQuery || null } : {}),
              year: value,
              month: value ? month : null,
            });
          }}
        >
          <option value="">All</option>
          {years.map((value) => <option key={value} value={value}>{value}</option>)}
        </SelectField>
        <button type="button" className="px-button explorer-filters__more" aria-expanded={more} aria-controls="explorer-more" onClick={() => setMore((value) => !value)}>
          <SlidersHorizontal size={17} aria-hidden="true" /> More filters{hidden ? <span className="px-pill">{hidden}</span> : null}
        </button>
      </div>

      <div id="explorer-more" className="explorer-more" hidden={!more}>
        <div className="explorer-more__fields">
          <label>Month
            <select value={month ?? ""} disabled={!year} onChange={(event) => update({ month: event.target.value })}>
              <option value="">{year ? "All months" : "Choose a year first"}</option>
              {Array.from({ length: 12 }, (_, index) => <option key={index + 1} value={index + 1}>{monthName(index + 1)}</option>)}
            </select>
          </label>
          <label>Sector
            <select value={sector} onChange={(event) => update({ sector: event.target.value })}>
              <option value="">All sectors</option>
              {sector && !sectorOptions.includes(sector) ? <option>{sector}</option> : null}
              {sectorOptions.map((item) => <option key={item}>{item}</option>)}
            </select>
          </label>
          <label>Minimum amount (£)<input type="number" min="0" value={minAmount ?? ""} onChange={(event) => update({ minAmount: event.target.value })} placeholder="No minimum" /></label>
          <label>Maximum amount (£)<input type="number" min="0" value={maxAmount ?? ""} onChange={(event) => update({ maxAmount: event.target.value })} placeholder="No maximum" /></label>
          <label className="explorer-check explorer-more__fines"><input type="checkbox" checked={finesOnly} onChange={(event) => setControls(selectedControlCodes, event.target.checked)} /> Fines only</label>
        </div>
        <fieldset aria-label="Control evidence">
          <legend>Controls (match any)</legend>
          <div className="explorer-more__controls">
            {CONTROL_DEFINITIONS.map((item) => (
              <label className="explorer-check" key={item.code}>
                <input
                  type="checkbox"
                  checked={selectedControlCodes.includes(item.code)}
                  onChange={(event) => setControls(event.target.checked
                    ? [...selectedControlCodes, item.code]
                    : selectedControlCodes.filter((code) => code !== item.code))}
                />
                {item.label}
              </label>
            ))}
          </div>
        </fieldset>
      </div>

      {chips.length > 0 || hasActiveFilters ? (
        <div className="explorer-chips">
          {chips.length > 0 ? (
            <ul aria-label="Active filters">
              {chips.map((chip) => (
                <li key={chip.key}><button type="button" className="explorer-chip" onClick={chip.remove} aria-label={`Remove filter: ${chip.label}`}>{chip.label}<X size={14} aria-hidden="true" /></button></li>
              ))}
            </ul>
          ) : null}
          {hasActiveFilters ? <button type="button" className="px-link" onClick={() => { setQueryDraft(""); update(CLEARED); }}>Clear all filters</button> : null}
        </div>
      ) : null}

      <div className="explorer-help">
        <p>
          <span>Try:</span>
          {EXAMPLES.map((example) => <button type="button" className="px-link" key={example} onClick={() => { setQueryDraft(example); update({ q: example, control: null, finesOnly: null }); }}>{example}</button>)}
          <Link className="px-link explorer-help__ask" to="/search?ask=1">Or ask RegActions a question</Link>
        </p>
        <p>We match your words against the case text we hold. No match does not mean the control was missing.</p>
      </div>
    </div>
  );
}

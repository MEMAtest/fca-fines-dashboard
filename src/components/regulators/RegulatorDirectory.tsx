import { ArrowUpRight, Layers } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { LIVE_REGULATOR_NAV_ITEMS } from "../../data/regulatorCoverage.js";
import { CountryFlag } from "../CountryFlag.js";
import { Panel } from "../premium/Layout.js";
import { RegulatorMark } from "../RegulatorMark.js";
import { countOf, REGIONS, sortRegulators, type ActionCounts, type RegionFilter, type SortMode } from "./model.js";

interface Props {
  /** How many of each region show before "Show all". */
  first: number;
  counts: ActionCounts | null;
  region: RegionFilter;
  selected: string;
  onSelect: (code: string) => void;
}

export function RegulatorDirectory({ first, counts, region, selected, onSelect }: Props) {
  const [sort, setSort] = useState<SortMode>("actions_desc");
  const [all, setAll] = useState(false);
  const groups = REGIONS.filter((group) => region === "all" || group.key === region);
  const total = LIVE_REGULATOR_NAV_ITEMS.length;

  return (
    <Panel
      className="reg-directory"
      id="regulator-directory"
      icon={Layers}
      title="Regulator directory"
      sub="Pick one to see it above, or use the arrow to open its profile."
      aside={(
        <div className="reg-directory__tools">
        {region === "all" ? (
          <button type="button" className="px-button px-button--small" aria-expanded={all} onClick={() => setAll((value) => !value)}>
            {all ? "Show fewer" : `Show all ${total}`}
          </button>
        ) : null}
        <select aria-label="Sort regulators" value={sort} onChange={(event) => setSort(event.target.value as SortMode)}>
          <option value="actions_desc">Most actions first</option>
          <option value="actions_asc">Fewest actions first</option>
          <option value="name_asc">Name A to Z</option>
        </select>
        </div>
      )}
    >
      {groups.map((group) => {
        const items = sortRegulators(LIVE_REGULATOR_NAV_ITEMS.filter((item) => group.regions.includes(item.region)), sort, counts);
        return (
          <div key={group.key} className="reg-directory__group">
            <h3>{group.label} <span>{items.length}</span></h3>
            <ul>
              {items.map((item, index) => {
                const count = countOf(counts, item.code);
                return (
                  // Every profile link stays in the page, so search engines and "find in page" see all of them.
                  <li key={item.code} className={`reg-tile${selected === item.code ? " is-selected" : ""}`} hidden={region === "all" && !all && index >= first && selected !== item.code}>
                    <button type="button" aria-pressed={selected === item.code} onClick={() => onSelect(item.code)}>
                      <RegulatorMark regulator={item.code} size="small" />
                      <span className="reg-tile__text">
                        <b>{item.code}</b>
                        <span><CountryFlag iso2={item.countryCode} size="sm" />{item.country}</span>
                        <small>{count == null ? "View records" : `${count.toLocaleString("en-GB")} ${count === 1 ? "action" : "actions"}`}</small>
                      </span>
                    </button>
                    <Link to={item.overviewPath} aria-label={`Open the ${item.code} profile`} title={`Open the ${item.code} profile`}><ArrowUpRight size={16} aria-hidden="true" /></Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </Panel>
  );
}

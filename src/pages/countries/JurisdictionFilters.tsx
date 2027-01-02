import { Database, Globe2, Layers, Scale, ShieldAlert } from "lucide-react";
import { SelectField } from "../../components/premium/Layout.js";
import { BANDS_ASCENDING, RISK_BANDS } from "../../components/risk/riskBands.js";
import type { Filters } from "./data.js";

export function JurisdictionFilters({ filters, regions, sanctionsReady, onChange }: {
  filters: Filters;
  regions: string[];
  sanctionsReady: boolean;
  onChange: (key: keyof Filters, value: string) => void;
}) {
  return (
    <>
      <SelectField icon={Globe2} label="Region" value={filters.region} onChange={(value) => onChange("region", value)}>
        <option value="">All</option>
        {regions.map((region) => <option key={region}>{region}</option>)}
      </SelectField>
      <label className="px-select co-territories">
        <input type="checkbox" checked={filters.territories === "1"} onChange={(event) => onChange("territories", event.target.checked ? "1" : "")} />
        <span>Dependent territories only</span>
      </label>
      <SelectField icon={Layers} label="Band" value={filters.band} onChange={(value) => onChange("band", value)}>
        <option value="">All</option>
        {BANDS_ASCENDING.map((band) => <option key={band} value={band}>{RISK_BANDS[band].label}</option>)}
      </SelectField>
      <SelectField icon={Database} label="Coverage" value={filters.coverage} onChange={(value) => onChange("coverage", value)}>
        <option value="">All</option>
        <option value="complete">Full information</option>
        <option value="provisional">Some missing</option>
        <option value="insufficient-data">Not enough to score</option>
      </SelectField>
      <SelectField icon={ShieldAlert} label="FATF" value={filters.fatf} onChange={(value) => onChange("fatf", value)}>
        <option value="">All</option>
        <option value="black">Black list</option>
        <option value="grey">Grey list</option>
        <option value="none">Not listed</option>
      </SelectField>
      {sanctionsReady && (
        <SelectField icon={Scale} label="Sanctions" value={filters.sanctions} onChange={(value) => onChange("sanctions", value)}>
          <option value="">All</option>
          <option value="comprehensive">Comprehensive</option>
          <option value="sectoral">Sectoral</option>
          <option value="arms-embargo">Arms embargo only</option>
          <option value="targeted">Targeted</option>
          <option value="none">None</option>
        </SelectField>
      )}
    </>
  );
}

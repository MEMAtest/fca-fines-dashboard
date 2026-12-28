import { useMemo } from "react";
import { geoNaturalEarth1, geoPath } from "d3-geo";
import type { RegulatorCoverage } from "../../data/regulatorCoverage.js";
import { LIVE_REGULATOR_NAV_ITEMS } from "../../data/regulatorCoverage.js";
import { COUNTRY_COORDS } from "../../data/globeCoverage.js";
import { useRiskTopology } from "../worldShapes.js";
import { countOf, sortRegulators, type ActionCounts } from "./model.js";

const WIDTH = 800;
const HEIGHT = 400;
/* The window is trimmed to where regulators are, so the land reads larger. */
const FLAGS = 6;
/** The European Central Bank is in Frankfurt; "EU" is not a country on the map. */
const EXTRA: Record<string, { lat: number; lng: number }> = { EU: { lat: 50.11, lng: 8.68 } };

interface Dot {
  country: string;
  name: string;
  lead: RegulatorCoverage;
  codes: string[];
  total: number | null;
  x: number;
  y: number;
}

export function RegulatorMap({ counts, selected, onSelect }: {
  counts: ActionCounts | null;
  selected: RegulatorCoverage;
  onSelect: (code: string) => void;
}) {
  const features = useRiskTopology();
  const projection = useMemo(() => features.length
    ? geoNaturalEarth1().fitExtent([[4, 4], [WIDTH - 4, HEIGHT - 4]], { type: "FeatureCollection", features } as never)
    : null, [features]);
  const path = useMemo(() => (projection ? geoPath(projection) : null), [projection]);

  const dots = useMemo<Dot[]>(() => {
    if (!projection) return [];
    const byCountry = new Map<string, RegulatorCoverage[]>();
    for (const item of sortRegulators(LIVE_REGULATOR_NAV_ITEMS, "actions_desc", counts)) {
      byCountry.set(item.countryCode, [...(byCountry.get(item.countryCode) ?? []), item]);
    }
    return [...byCountry].flatMap(([country, items]) => {
      const at = COUNTRY_COORDS[country] ?? EXTRA[country];
      const point = at ? projection([at.lng, at.lat]) : null;
      if (!point) return [];
      const total = counts ? items.reduce((sum, item) => sum + (countOf(counts, item.code) ?? 0), 0) : null;
      return [{ country, name: items[0].country, lead: items[0], codes: items.map((item) => item.code), total, x: point[0], y: point[1] }];
    });
  }, [projection, counts]);

  const max = Math.max(1, ...dots.map((dot) => dot.total ?? 0));
  const radius = (dot: Dot) => (dot.total === null ? 6 : 4.5 + Math.sqrt(dot.total / max) * 9);
  const chosen = dots.find((dot) => dot.country === selected.countryCode);
  // The busiest few carry a flag, as long as the flags do not sit on each other.
  const flagged: Dot[] = [];
  for (const dot of [...(chosen ? [chosen] : []), ...[...dots].sort((a, b) => (b.total ?? 0) - (a.total ?? 0))]) {
    if (flagged.length >= FLAGS) break;
    if (flagged.every((other) => Math.hypot(other.x - dot.x, other.y - dot.y) > 56)) flagged.push(dot);
  }

  if (!path) return <div className="reg-map reg-map--loading explorer-skeleton" aria-hidden="true" />;
  return (
    <svg className="reg-map" viewBox="96 24 690 360" role="group" aria-label="Countries whose regulators we cover. Use the search box or the directory to choose with a keyboard.">
      <g className="reg-map__land">
        {features.map((feature, index) => <path key={feature.id ?? index} d={path(feature) ?? undefined} />)}
      </g>
      {/* Biggest first so small dots stay clickable; the chosen one is drawn last, on top. */}
      {[...dots].sort((a, b) => Number(a === chosen) - Number(b === chosen) || (b.total ?? 0) - (a.total ?? 0)).map((dot) => (
        <g key={dot.country} className={`reg-map__dot${dot === chosen ? " is-selected" : ""}`} transform={`translate(${dot.x} ${dot.y})`} onClick={() => onSelect(dot.lead.code)}>
          <title>{`${dot.name}: ${dot.codes.join(", ")}${dot.total === null ? "" : `, ${dot.total.toLocaleString("en-GB")} actions`}`}</title>
          <circle className="reg-map__hit" r={Math.max(12, radius(dot))} />
          {dot === chosen ? <circle className="reg-map__ring" r={radius(dot) + 5} /> : null}
          <circle className="reg-map__point" r={radius(dot)} />
        </g>
      ))}
      {flagged.map((dot) => (
        <image key={dot.country} href={`/flags/${dot.country.toLowerCase()}.svg`} x={dot.x - 14} y={dot.y - radius(dot) - 23} width={28} height={19} onClick={() => onSelect(dot.lead.code)} className="reg-map__flag" />
      ))}
    </svg>
  );
}

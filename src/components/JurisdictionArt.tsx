import { useMemo } from "react";
import { geoMercator, geoPath } from "d3-geo";
import { useRiskTopology } from "./worldShapes.js";
import { iso2ForFeature } from "../data/atlasResolve.js";
import { smallJurisdictionPaths } from "../data/smallJurisdictionPaths.js";

// A decorative silhouette, never a guessed boundary for small territories.
export function JurisdictionArt({ iso }: { iso: string }) {
  const shapes = useRiskTopology();
  const outline = useMemo(() => {
    if (smallJurisdictionPaths[iso]) return smallJurisdictionPaths[iso];
    const shape = shapes.find(f => iso2ForFeature(f) === iso);
    if (!shape) return null;
    return geoPath(geoMercator().fitExtent([[118, 16], [326, 194]], shape))(shape);
  }, [iso, shapes]);
  return <svg className="jurisdiction-art" data-country={iso} viewBox="0 0 400 220" aria-hidden="true">
    {Array.from({length: 8}, (_, i) => <circle key={i} cx="220" cy="104" r={38+22*i} stroke="currentColor" strokeOpacity=".12" fill="none"/>)}
    {outline ? <path className="jurisdiction-outline" d={outline} fill="currentColor" fillOpacity=".3" stroke="currentColor" strokeWidth="1.2"/> :
      <text x="220" y="140" fill="currentColor" opacity=".35" fontSize="108" fontWeight="700" textAnchor="middle">{iso === "EU" ? "€" : iso}</text>}
    {Array.from({length: 22}, (_, i) => <path key={i} d={`M-70 ${240+i} Q70 ${120+i*4} 206 ${184+i} T485 ${52+i*3}`} fill="none" stroke="currentColor" opacity={.55-i*.02}/>)}
  </svg>;
}

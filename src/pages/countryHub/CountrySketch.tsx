/**
 * The country's outline drawn like a chart engraving: fine shading inside, water
 * lines outside. Places too small for our map data are marked by rings instead.
 */
import { useMemo } from "react";
import { geoArea, geoCentroid, geoDistance, geoMercator, geoPath } from "d3-geo";
import { iso2ForFeature } from "../../data/atlasResolve.js";
import { useRiskTopology } from "../../components/worldShapes.js";
import { SMALL_PLACE_COORDS } from "../../data/smallPlaceCoords.js";

const W = 270;
const H = 132;
/** Drawn by hand for the design; our map data has no shape for it. */
const DRAWN: Record<string, string> = { AI: "/country-art/anguilla.webp" };

/* eslint-disable @typescript-eslint/no-explicit-any */
/** Leave out far-off islands and territories, which would shrink the mainland to a speck. */
function mainPart(shape: any): any {
  if (shape.geometry?.type !== "MultiPolygon") return shape;
  const parts = shape.geometry.coordinates.map((coordinates: any) => {
    const part: any = { type: "Polygon", coordinates };
    return { coordinates, area: geoArea(part), centre: geoCentroid(part) };
  });
  const largest = parts.reduce((a: any, b: any) => (b.area > a.area ? b : a));
  const kept = parts.filter((part: any) => geoDistance(part.centre, largest.centre) < 0.3 || part.area > largest.area * 0.3);
  return { ...shape, geometry: { type: "MultiPolygon", coordinates: kept.map((part: any) => part.coordinates) } };
}

export default function CountrySketch({ iso2 }: { iso2: string }) {
  const world = useRiskTopology();
  const drawing = useMemo(() => {
    if (DRAWN[iso2] || !world.length) return null;
    const shape = world.find((item) => iso2ForFeature(item) === iso2);
    if (shape) {
      const part = mainPart(shape);
      const centre = geoCentroid(part);
      const projection = geoMercator().rotate([-centre[0], 0]).fitExtent([[24, 14], [W - 24, H - 14]], part);
      return { outline: geoPath(projection)(part) ?? "", land: null, at: null };
    }
    const place = SMALL_PLACE_COORDS[iso2];
    if (!place) return null;
    const near = world.filter((item) => geoDistance(geoCentroid(item), [place.lng, place.lat]) < 0.6);
    const projection = geoMercator().rotate([-place.lng, 0]).center([0, place.lat]).scale(620).translate([W / 2, H / 2]);
    const path = geoPath(projection.clipExtent([[-20, -20], [W + 20, H + 20]]));
    return { outline: null, land: near.map((item) => path(item) ?? "").join(""), at: [W / 2, H / 2] };
  }, [world, iso2]);

  if (DRAWN[iso2]) return <img className="cv-sketch" src={DRAWN[iso2]} alt="" />;
  if (!drawing) return <span className="cv-sketch" />;
  return (
    <svg className="cv-sketch" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      <defs>
        <pattern id="cv-hatch" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(38)">
          <path d="M0 1H4" stroke="#2f6650" strokeWidth=".55" opacity=".5" />
        </pattern>
      </defs>
      {drawing.outline && (
        <>
          {[15, 13.6, 9, 7.6, 4, 2.8].map((width, index) => (
            <path key={width} d={drawing.outline!} fill="none" stroke={index % 2 ? "var(--cv-sage)" : "#b9c9b8"} strokeWidth={width} strokeLinejoin="round" />
          ))}
          <path d={drawing.outline} fill="var(--cv-paper)" />
          <path d={drawing.outline} fill="url(#cv-hatch)" stroke="#2f6650" strokeWidth="1" strokeLinejoin="round" />
        </>
      )}
      {drawing.land && <path d={drawing.land} fill="url(#cv-hatch)" stroke="#8fae9d" strokeWidth=".9" strokeLinejoin="round" />}
      {drawing.at && (
        <g fill="none" stroke="#2f6650" transform={`translate(${drawing.at.join(" ")})`}>
          <circle r="17" strokeWidth=".5" /><circle r="11" strokeWidth=".8" /><circle r="4" fill="#0c4a35" stroke="none" />
        </g>
      )}
    </svg>
  );
}

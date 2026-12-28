/**
 * Regional risk map for a country report.
 *
 * Zooms a d3-geo map to the focus country's nearest neighbours (a distance-based
 * neighbourhood, so it stays readable regardless of how large the taxonomy region
 * is), highlighting the focus country and colouring its neighbours by risk band.
 * Hover for a quick score; click a neighbour to open its report. Reuses the shared
 * vendored topology + risk meta.
 *
 * Places too small to have a shape (Anguilla, Monaco, Singapore) are marked with a
 * dot, and the map is centred on that dot instead.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { geoMercator, geoPath, geoCentroid, geoDistance, geoArea } from "d3-geo";
import { getCountryByIso2, resolveCountry, countrySlug } from "../data/countries.js";
import { SMALL_PLACE_COORDS } from "../data/smallPlaceCoords.js";
import { computeCountryRiskCurrent } from "../data/countryRiskMethodology.js";
import { countryRiskV3BandLabel } from "../data/countryRiskV3Presentation.js";
import {
  BAND_COLOUR,
  buildFeatureMeta,
  type FeatureMeta,
} from "./mapShared.js";
import { useRiskTopology } from "./worldShapes.js";

// Unscored neighbours on a light map. Was #334155, which only worked against
// the dark panel the map used to sit on.
const NO_DATA = "#e2e8f0";
/** focus + ~13 nearest → a readable 8-14 country neighbourhood. */
const NEIGHBOURHOOD = 14;
/** Skip labels on polygons smaller than this projected area (px²) to avoid clutter. */
const LABEL_MIN_AREA = 45;
/** Hard cap on rendered labels — the focus country plus a handful of anchors. */
const LABEL_MAX = 7;

/** How far from the focus country land is still drawn, in radians (about 6,400 km). */
const NEARBY = 1;

interface Props {
  iso2: string;
  region: string;
}

interface HoverState {
  x: number;
  y: number;
  meta: FeatureMeta;
}

export function CountryRegionalMap({ iso2, region }: Props) {
  const navigate = useNavigate();
  const wrapRef = useRef<HTMLDivElement>(null);
  const world = useRiskTopology();
  const [width, setWidth] = useState(0);
  const [hover, setHover] = useState<HoverState | null>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const measure = () => setWidth(el.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const meta = useMemo(() => buildFeatureMeta(world), [world]);

  const focusFeature = useMemo(
    () => world.find((f) => meta.get(f)?.iso2 === iso2),
    [world, meta, iso2],
  );

  /** Set only when the country has no shape of its own. */
  const focusPoint = focusFeature ? null : SMALL_PLACE_COORDS[iso2] ?? null;

  // Neighbourhood = the focus country's nearest neighbours by great-circle
  // distance between centroids. Consistent regardless of taxonomy region size.
  const areaFeatures = useMemo(() => {
    if (world.length === 0) return [];
    // Centred on a point, the view can take in any land around it.
    if (focusPoint) return world;
    if (!focusFeature) {
      // Fallback (unresolved focus polygon): the taxonomy region so we still render.
      return world.filter((f) => {
        const i2 = meta.get(f)?.iso2;
        return i2 && getCountryByIso2(i2)?.region === region;
      });
    }
    const fc = geoCentroid(focusFeature);
    const ranked = world
      .map((f) => {
        const c = geoCentroid(f);
        const dist = Number.isNaN(c[0]) ? Infinity : geoDistance(fc, c);
        return { f, dist };
      })
      .sort((a, b) => a.dist - b.dist)
      .slice(0, NEIGHBOURHOOD)
      .map((r) => r.f);
    // Guarantee the focus polygon survives even if a NaN centroid dropped it.
    return ranked.includes(focusFeature)
      ? ranked
      : [focusFeature, ...ranked.slice(0, NEIGHBOURHOOD - 1)];
  }, [world, meta, focusFeature, focusPoint, region]);

  // Wider-than-tall aspect keeps the regional map compact in the country-hub
  // row without cropping the focus country (the projection re-fits to this box).
  const height = Math.round(width * 0.62);

  const projection = useMemo(() => {
    if (!width || areaFeatures.length === 0) return null;
    if (focusPoint) {
      const here: [number, number] = [focusPoint.lng, focusPoint.lat];
      // Zoom out until a few recognisable neighbours are in view.
      const distances = areaFeatures.map((f) => geoDistance(here, geoCentroid(f))).filter((d) => !Number.isNaN(d)).sort((a, b) => a - b);
      const reach = Math.min(0.6, Math.max(0.1, (distances[3] ?? 0.3) * 1.1));
      // Turning the globe first keeps Pacific islands clear of the map's edge.
      return geoMercator().rotate([-focusPoint.lng, 0]).center([0, focusPoint.lat])
        .scale((height / 2 / reach) * Math.cos((focusPoint.lat * Math.PI) / 180))
        .translate([width / 2, height / 2]);
    }
    // Fit the projection to the neighbourhood with far-flung small island
    // fragments trimmed out (e.g. the Azores/Canaries), which otherwise drag
    // the extent and shrink the mainland into a corner. Rendering still draws
    // the full geometry; trimmed parts simply fall outside the viewport.
    const fc = focusFeature ? geoCentroid(focusFeature) : geoCentroid(areaFeatures[0]);
    const trimForFit = (f: (typeof areaFeatures)[number]) => {
      const g: any = (f as any).geometry;
      if (!g || g.type !== "MultiPolygon") return f;
      const metas = g.coordinates.map((coords: any) => {
        const part: any = { type: "Polygon", coordinates: coords };
        return { coords, area: geoArea(part), dist: geoDistance(fc, geoCentroid(part)) };
      });
      const maxArea = Math.max(...metas.map((m: any) => m.area));
      const kept = metas
        .filter((m: any) => m.area === maxArea || m.dist <= 0.15 || m.area >= maxArea * 0.25)
        .map((m: any) => m.coords);
      if (kept.length === 0) return f;
      return { ...(f as any), geometry: { type: "MultiPolygon", coordinates: kept } };
    };
    // Fit only the NEAR neighbours so a giant like Russia doesn't drag the
    // extent and shrink the focus country to the edge. Distant features still
    // render — they simply bleed in from the border.
    let fitFeatures = areaFeatures.filter(
      (f) => f === focusFeature || geoDistance(fc, geoCentroid(f)) <= 0.35,
    );
    if (fitFeatures.length < 4) fitFeatures = areaFeatures;
    // Facing the focus country keeps Fiji and Russia, which cross the date line, in one piece.
    return geoMercator().rotate([Number.isNaN(fc[0]) ? 0 : -fc[0], 0]).fitExtent(
      [
        [16, 16],
        [width - 16, height - 16],
      ],
      { type: "FeatureCollection", features: fitFeatures.map(trimForFit) } as any,
    );
  }, [width, height, areaFeatures, focusFeature, focusPoint]);
  const pathGen = useMemo(() => (projection ? geoPath(projection) : null), [projection]);

  // Draw all the land around the focus, not only the countries used to set the zoom,
  // so no neighbour is left as a hole. The far side of the globe is never drawn.
  const centre = useMemo<[number, number] | null>(() => {
    if (focusPoint) return [focusPoint.lng, focusPoint.lat];
    return focusFeature ? geoCentroid(focusFeature) : null;
  }, [focusFeature, focusPoint]);
  const drawnFeatures = useMemo(() => {
    if (!centre) return areaFeatures;
    return world.filter((f) => (!focusPoint && areaFeatures.includes(f)) || geoDistance(centre, geoCentroid(f)) <= NEARBY);
  }, [world, areaFeatures, centre, focusPoint]);

  /** Every small place in view, with the focus country last so it sits on top. */
  const dots = useMemo(() => {
    if (!projection) return [];
    return Object.entries(SMALL_PLACE_COORDS).flatMap(([code, at]) => {
      if (centre && geoDistance(centre, [at.lng, at.lat]) > NEARBY) return [];
      const point = projection([at.lng, at.lat]);
      const country = getCountryByIso2(code);
      if (!point || !country || point[0] < 6 || point[1] < 6 || point[0] > width - 6 || point[1] > height - 6) return [];
      const { band, score } = computeCountryRiskCurrent(code);
      const fm: FeatureMeta = { iso2: code, band, score, name: country.name };
      return [{ fm, isFocus: code === iso2, c: point as [number, number] }];
    }).sort((a, b) => Number(a.isFocus) - Number(b.isFocus));
  }, [projection, width, height, iso2, centre]);

  const go = (target: string) => {
    const c = resolveCountry(target);
    if (c) navigate(`/countries/${countrySlug(c)}`);
  };

  const onEnterMove = (e: React.MouseEvent, fm: FeatureMeta) => {
    if (!fm.iso2 || !fm.band) return;
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect) return;
    setHover({ x: e.clientX - rect.left, y: e.clientY - rect.top, meta: fm });
  };

  const loading = !width || areaFeatures.length === 0 || !pathGen;
  const focusName = getCountryByIso2(iso2)?.name ?? "the focus country";

  return (
    <div ref={wrapRef} className="cx-rmap">
      {loading ? (
        <div className="cx-rmap__ph" style={{ height: height || 300 }} />
      ) : (
        <svg
          className="cx-rmap__svg"
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={`Regional risk map centred on ${focusName}, in ${region}`}
        >
          {drawnFeatures.map((f, i) => {
            const fm = meta.get(f)!;
            const d = pathGen(f) ?? undefined;
            const isFocus = fm.iso2 === iso2;
            const fill = fm.band ? BAND_COLOUR[fm.band] : NO_DATA;
            return (
              <path
                key={fm.iso2 ?? `x-${i}`}
                d={d}
                fill={fill}
                fillOpacity={isFocus ? 1 : 0.72}
                stroke="#ffffff"
                strokeWidth={isFocus ? 1.8 : 0.5}
                className={`cx-rmap__country${fm.iso2 && !isFocus ? " cx-rmap__country--live" : ""}`}
                onMouseEnter={(e) => onEnterMove(e, fm)}
                onMouseMove={(e) => onEnterMove(e, fm)}
                onMouseLeave={() => setHover(null)}
                onClick={() => fm.iso2 && !isFocus && go(fm.iso2)}
              >
                {fm.band && (
                  <title>{`${fm.name} — ${fm.score?.toFixed(1)}/10 (${countryRiskV3BandLabel(fm.band)})`}</title>
                )}
              </path>
            );
          })}
          {dots.map(({ fm, isFocus, c }) => (
            <circle
              key={`d-${fm.iso2}`}
              cx={c[0]}
              cy={c[1]}
              r={isFocus ? 7 : 4}
              fill={fm.band ? BAND_COLOUR[fm.band] : NO_DATA}
              stroke={isFocus ? "#0b1f2a" : "#ffffff"}
              strokeWidth={isFocus ? 2 : 1}
              className={isFocus ? undefined : "cx-rmap__country--live"}
              onMouseEnter={(e) => onEnterMove(e, fm)}
              onMouseLeave={() => setHover(null)}
              onClick={() => fm.iso2 && !isFocus && go(fm.iso2)}
            >
              {fm.band && <title>{`${fm.name}: ${fm.score?.toFixed(1)}/10 (${countryRiskV3BandLabel(fm.band)})`}</title>}
            </circle>
          ))}
          {(() => {
            // Declutter: focus label always wins; neighbours by projected size,
            // greedily placed only when clear of already-placed labels, capped.
            const candidates = drawnFeatures
              .map((f, i) => {
                const fm = meta.get(f)!;
                if (!fm.name) return null;
                const isFocus = fm.iso2 === iso2;
                const area = pathGen.area(f);
                if (!isFocus && area < LABEL_MIN_AREA) return null;
                const c = pathGen.centroid(f);
                if (!c || Number.isNaN(c[0])) return null;
                // A country split by the map's edge has its middle somewhere else entirely.
                const middle = projection?.(geoCentroid(f));
                if (!isFocus && (!middle || Math.hypot(middle[0] - c[0], middle[1] - c[1]) > width * 0.15)) return null;
                // A label must fit inside the map, not run off its edge.
                const half = fm.name.length * 3.6;
                if (!isFocus && (c[0] < half + 4 || c[0] > width - half - 4 || c[1] < 16 || c[1] > height - 8)) return null;
                return { fm, i, isFocus, area, c };
              })
              .filter((x): x is NonNullable<typeof x> => x !== null)
              .sort((a, b) =>
                a.isFocus ? -1 : b.isFocus ? 1 : b.area - a.area,
              );
            const placed: { c: [number, number]; w: number }[] = [];
            const labels: typeof candidates = [];
            const focusDot = dots.find((dot) => dot.isFocus);
            if (focusDot) {
              const c: [number, number] = [focusDot.c[0], focusDot.c[1] - 13];
              placed.push({ c, w: focusDot.fm.name.length * 7 }, { c: focusDot.c, w: 14 });
              labels.push({ fm: focusDot.fm, i: -1, isFocus: true, area: 0, c });
            }
            for (const cand of candidates) {
              if (labels.length >= LABEL_MAX) break;
              const w = cand.fm.name.length * 7; // approx label px width
              const clear = placed.every(
                (p) =>
                  Math.abs(cand.c[1] - p.c[1]) > 12 ||
                  Math.abs(cand.c[0] - p.c[0]) > (w + p.w) / 2 + 8,
              );
              if (!clear && !cand.isFocus) continue;
              placed.push({ c: cand.c, w });
              labels.push(cand);
            }
            return labels.map(({ fm, i, isFocus, c }) => (
              <text
                key={`t-${fm.iso2 ?? i}`}
                x={c[0]}
                y={c[1]}
                className={`cx-rmap__label${isFocus ? " cx-rmap__label--focus" : ""}`}
                textAnchor="middle"
              >
                {fm.name}
              </text>
            ));
          })()}
        </svg>
      )}

      {hover && hover.meta.band && (
        <div
          className="cx-rmap__pop"
          style={{
            left: hover.x,
            top: hover.y,
            transform:
              hover.x > width * 0.6
                ? "translate(-100%, 14px)"
                : "translate(14px, 14px)",
          }}
          role="tooltip"
        >
          <span className="cx-rmap__pop-name">{hover.meta.name}</span>
          <span className={`cx-rmap__pop-score cx-rmap__pop-score--${hover.meta.band}`}>
            {hover.meta.score?.toFixed(1)} · {countryRiskV3BandLabel(hover.meta.band)}
          </span>
        </div>
      )}

      <div className="cx-rmap__legend">
        <span>Lower risk</span>
        <span className="cx-rmap__legend-bar" aria-hidden="true" />
        <span>Higher risk</span>
      </div>
    </div>
  );
}

export default CountryRegionalMap;

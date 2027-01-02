/**
 * Flat world risk choropleth for the /countries index.
 *
 * A lightweight d3-geo SVG map (no WebGL / three.js) — the whole world is visible
 * at once. Hovering a scored country shows a quick-detail popup. By default a
 * click opens that country's report; when `onSelect` is provided (the dashboard),
 * a click instead selects the country into the side panel. SEO does not depend on
 * this component — the crawlable ranked list lives in the prerendered page body.
 *
 * Zoom / pan (no extra deps): a `<g transform>` scale+translate is driven by local
 * state. A floating +/-/reset control cluster, cursor-anchored mouse-wheel zoom and
 * drag-to-pan let readers inspect dense regions (e.g. small European states). The
 * hover tooltip stays correct because it is positioned from viewport coordinates
 * (`clientX - rect.left`), which the SVG transform does not affect. Stroke widths
 * are divided by the current scale so borders stay hairline when zoomed in.
 */
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { geoNaturalEarth1, geoPath, type GeoProjection } from "d3-geo";
import { Minus, Plus, RotateCcw } from "lucide-react";
import { CountryFlag } from "./CountryFlag.js";
import "../styles/country-map.css";
import { resolveCountry, countrySlug } from "../data/countries.js";
import { type RiskDomains } from "../data/countryRiskScore.js";
import { BANDS_ASCENDING, RISK_BANDS } from "./risk/riskBands.js";
import { countryRiskV3BandLabel } from "../data/countryRiskV3Presentation.js";
import {
  BAND_COLOUR,
  NO_DATA,
  buildFeatureMeta,
  countryMapMeta,
  type FeatureMeta,
} from "./mapShared.js";
import { useRiskTopology, WORLD_MAP_CENTRE, WORLD_MAP_EDGES } from "./worldShapes.js";
import { unscoredStatusLabel, hasLegalStatus } from "../data/unscoredStatus.js";
import { SMALL_PLACE_COORDS } from "../data/smallPlaceCoords.js";
import { COVERED_PLACES, coveredLabel, coveredPath, NO_POPULATION_ANSWER, type CoveredPlace } from "../data/coveredPlaces.js";
import { nameInSentence } from "../data/nameInSentence.js";
import type { MapLayer } from "../pages/countries/mapLayers.js";

interface HoverState {
  x: number;
  y: number;
  meta: FeatureMeta;
}

interface Transform {
  k: number; // scale
  x: number; // translate x
  y: number; // translate y
}

/** Every place that is not on the chosen list. */
const OFF_LIST = "#e3e6df";
const IDENTITY: Transform = { k: 1, x: 0, y: 0 };
const MIN_SCALE = 1;
const MAX_SCALE = 8;
const ZOOM_STEP = 1.6; // multiplicative step for the +/- buttons
const QUICK_FIND = ["SG", "DE", "US", "CA", "MU", "EG"];

const PILLAR_ROWS: Array<{ key: keyof RiskDomains; label: string }> = [
  { key: "corruption", label: "Corruption" },
  { key: "ruleOfLaw", label: "Rule of law" },
  { key: "politicalStability", label: "Political" },
];

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

type Point = [number, number];

/** What a mark is found by: a rating's code, or the address of a page without one. */
const keyOf = (fm: FeatureMeta) => fm.iso2 ?? (fm.place && fm.place.kind !== "no-population" ? fm.place.slug : undefined);

/** One sentence about a shape that has no rating of its own. */
function placeLine(place: CoveredPlace, under: FeatureMeta["under"]): string {
  if (place.kind === "no-population") return `${place.name}: ${NO_POPULATION_ANSWER}`;
  if (place.kind === "outside-control") return `${place.name}: not rated. ${place.facts!.split(". ")[0].replace(/\.$/, "")}.`;
  const rating = under?.band ? ` (${under.score!.toFixed(1)}, ${countryRiskV3BandLabel(under.band)})` : "";
  return `${place.name}: covered under ${nameInSentence(under!.name)}${rating}`;
}

/** Separate adjacent islands (e.g. Jersey and Guernsey) just enough to select
 * each one. Start from the true positions on every zoom so they converge back
 * to their coordinates as space opens up. A leader marks any displaced point. */
function spaceDots(points: Point[], gap: number, width: number, height: number) {
  // A point on the far east or west of the world can project just past the edge.
  const placed = points.map(([x, y]): Point => [clamp(x, gap / 2, width - gap / 2), clamp(y, gap / 2, height - gap / 2)]);
  for (let pass = 0; pass < 16; pass++) {
    let moved = false;
    for (const [i, a] of placed.entries()) {
      for (let j = 0; j < i; j++) {
        const b = placed[j];
        const dx = a[0] - b[0], dy = a[1] - b[1];
        const distance = Math.hypot(dx, dy);
        if (distance >= gap - 0.01) continue;
        const push = (gap - distance) / 2;
        const x = distance ? push * dx / distance : push;
        const y = distance ? push * dy / distance : 0;
        a[0] = clamp(a[0] + x, gap / 2, width - gap / 2);
        a[1] = clamp(a[1] + y, gap / 2, height - gap / 2);
        b[0] = clamp(b[0] - x, gap / 2, width - gap / 2);
        b[1] = clamp(b[1] - y, gap / 2, height - gap / 2);
        moved = true;
      }
    }
    if (!moved) break;
  }
  return placed;
}

/**
 * Clamp a translate so the scaled content never leaves an empty gap: at scale k
 * the content is `k * size` wide, so the translate must stay within
 * `[size - k*size, 0]` on each axis (i.e. `[(1-k)*size, 0]`).
 */
function clampTransform(t: Transform, width: number, height: number): Transform {
  const k = clamp(t.k, MIN_SCALE, MAX_SCALE);
  const minX = (1 - k) * width;
  const minY = (1 - k) * height;
  return {
    k,
    x: clamp(t.x, minX, 0),
    y: clamp(t.y, minY, 0),
  };
}

export interface CountryRiskMapProps {
  /** When set, a country click selects it (calls this) instead of navigating. */
  onSelect?: (iso2: string) => void;
  /** ISO2 of the currently selected country (outlined). */
  selectedIso2?: string;
  /** Return true for a country that should be dimmed (filtered out). */
  dimUnmatched?: (iso2: string) => boolean;
  /** Colour the map by an official list instead of the score. */
  layer?: MapLayer | null;
  /** Render larger (used inside the expand-to-overlay dialog). */
  variant?: "inline" | "overlay";
}

export function CountryRiskMap({
  onSelect,
  selectedIso2,
  dimUnmatched,
  layer = null,
  variant = "inline",
}: CountryRiskMapProps) {
  const navigate = useNavigate();
  const wrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const features = useRiskTopology();
  const [width, setWidth] = useState(0);
  const [hover, setHover] = useState<HoverState | null>(null);
  const [transform, setTransform] = useState<Transform>(IDENTITY);
  const [dragging, setDragging] = useState(false); // drives the grab/grabbing cursor

  // Drag-to-pan bookkeeping (refs so a re-render mid-drag doesn't lose the origin).
  const dragRef = useRef<{ startX: number; startY: number; tx: number; ty: number } | null>(null);
  const movedRef = useRef(false); // true if the pointer moved enough to count as a pan (suppresses the click)
  const panCleanupRef = useRef<(() => void) | null>(null); // tears down window pan listeners on unmount

  // Safety net: if the component unmounts mid-drag (e.g. tab switch), drop the
  // window-level pan listeners so they can't fire on a dead component.
  useEffect(() => () => panCleanupRef.current?.(), []);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const measure = () => setWidth(el.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const height = Math.round(width / 2);

  const projection = useMemo<GeoProjection | null>(() => {
    if (!width || features.length === 0) return null;
    return geoNaturalEarth1().rotate([-WORLD_MAP_CENTRE, 0])
      .fitSize([width, height], { type: "FeatureCollection", features: [...features, WORLD_MAP_EDGES] } as any);
  }, [width, height, features]);
  const pathGen = useMemo(() => (projection ? geoPath(projection) : null), [projection]);

  const meta = useMemo(() => buildFeatureMeta(features), [features]);

  const groupOf = useMemo(() => new Map(layer?.groups.flatMap((group) => group.codes.map((code) => [code, group] as const))), [layer]);
  // Include every small jurisdiction for ratings, only list members for overlays.
  const points = useMemo(() => {
    if (!projection) return [];
    // A shape that also has a point is too small to pick out, so the point stands for it.
    const drawn = new Set([...meta.values()].map((item) => item.iso2).filter((code) => !(code && SMALL_PLACE_COORDS[code])));
    return Object.entries(SMALL_PLACE_COORDS).flatMap(([iso2, place]) => {
      if (drawn.has(iso2) || (layer && !groupOf.has(iso2))) return [];
      const at = projection([place.lng, place.lat]);
      const fm = countryMapMeta(iso2);
      return at && fm.iso2 ? [{ at, fm }] : [];
    });
  }, [layer, projection, meta, groupOf]);

  const { k, x: tx, y: ty } = transform;
  const radius = Math.min(7, 4 + (k - 1) * 0.5) / k;
  const dots = useMemo(() => {
    const placed = spaceDots(points.map(({ at }) => at), 2 * radius + 2 / k, width, height);
    return points.map(({ at, fm }, i) => ({ at, fm, point: placed[i] }));
  }, [points, radius, k, width, height]);
  const zoomed = k > 1.001;
  const shapes = useMemo(() => features.map((feature) => ({
    fm: meta.get(feature)!,
    d: pathGen?.(feature) ?? undefined,
  })), [features, meta, pathGen]);

  // A single tab stop rather than 214. Arrow keys visit matching jurisdictions
  // alphabetically, whether their mark is a shape or a point.
  const [focused, setFocused] = useState<string>();
  const dotted = useMemo(() => new Set(points.map(({ fm }) => fm.iso2)), [points]);
  const marks = useMemo(() => [...[...meta.values()].filter((fm) => !dotted.has(fm.iso2)), ...points.map(({ fm }) => fm)]
    // Filters are about ratings, so a shape without one fades while any filter is on.
    .filter((fm) => keyOf(fm) && (fm.iso2 ? !dimUnmatched?.(fm.iso2) : !dimUnmatched))
    .sort((a, b) => a.name.localeCompare(b.name, "en-GB")), [meta, points, dotted, dimUnmatched]);
  const choices = useMemo(() => marks.filter((fm) => fm.iso2), [marks]);
  const unscored = choices.some((fm) => !fm.band);
  const order = useMemo(() => marks.map((fm) => keyOf(fm)!), [marks]);
  const tabStop = focused && order.includes(focused) ? focused
    : selectedIso2 && order.includes(selectedIso2) ? selectedIso2 : order[0];
  // Current scale for native (non-React) handlers without re-binding on every zoom.
  const kRef = useRef(k);
  kRef.current = k;

  // The <svg> only mounts once we have a width + topology + projection, so effects
  // that touch svgRef must re-run when this flips (width can settle a render before
  // pathGen/features do — hence `loading`, not just `width`, in the wheel deps).
  const loading = !width || features.length === 0 || !pathGen;

  // ---- Zoom helpers ----------------------------------------------------------

  /** Zoom by `factor` about a fixed point (px, py) in SVG-local coordinates. */
  const zoomAbout = useCallback(
    (factor: number, px: number, py: number) => {
      if (!width) return;
      setTransform((prev) => {
        const nextK = clamp(prev.k * factor, MIN_SCALE, MAX_SCALE);
        const realFactor = nextK / prev.k;
        // Keep (px,py) anchored: new translate = point - realFactor*(point - oldTranslate)
        const nx = px - realFactor * (px - prev.x);
        const ny = py - realFactor * (py - prev.y);
        return clampTransform({ k: nextK, x: nx, y: ny }, width, height);
      });
    },
    [width, height],
  );

  /** Button zoom about the map centre. */
  const zoomByButton = useCallback(
    (factor: number) => zoomAbout(factor, width / 2, height / 2),
    [zoomAbout, width, height],
  );

  const reset = useCallback(() => {
    setTransform(IDENTITY);
    setHover(null);
  }, []);

  // Follow the *placed* dot, or the main land mass, not distant territories.
  const pin = useMemo(() => {
    if (!pathGen || layer || !selectedIso2 || !order.includes(selectedIso2)) return null;
    const dot = dots.find(({ fm }) => fm.iso2 === selectedIso2);
    if (dot) return { fm: dot.fm, point: dot.point };
    const feature = features.find((f) => meta.get(f)?.iso2 === selectedIso2);
    if (!feature) return null;
    const geometry = feature.geometry;
    const main = geometry.type === "MultiPolygon"
      ? geometry.coordinates.map((coordinates: number[][][]) => ({ type: "Polygon" as const, coordinates }))
        .sort((a: GeoJSON.Polygon, b: GeoJSON.Polygon) => pathGen.area(b) - pathGen.area(a))[0]
      : geometry;
    return { fm: meta.get(feature)!, point: pathGen.centroid(main) };
  }, [pathGen, layer, selectedIso2, order, dots, features, meta]);
  const px = pin ? pin.point[0] * k + tx : -1;
  const py = pin ? pin.point[1] * k + ty : -1;
  const inFrame = px >= 0 && px <= width && py >= 0 && py <= height;
  const above = py > height / 2;
  const narrow = width < 480;
  const labelX = clamp(px, 86, width - 86);
  const previousSelection = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!pin) {
      previousSelection.current = undefined;
    } else if (pin.fm.iso2 !== previousSelection.current) {
      previousSelection.current = pin.fm.iso2;
      setHover(null);
      if (!inFrame) reset();
    }
  }, [pin, inFrame, reset]);

  function locate(code: string) {
    if (!code) return;
    const place = COVERED_PLACES.find((item) => item.slug === code);
    if (place) return navigate(coveredPath(place));
    reset();
    if (onSelect) onSelect(code);
    else navigate(`/countries?tab=map&country=${code}`);
  }

  // Cursor-anchored wheel zoom. Attached natively (not via React's onWheel) so we
  // can call preventDefault on a passive-by-default wheel event, and ONLY while the
  // pointer is over the map — the page keeps scrolling normally everywhere else.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (e: WheelEvent) => {
      // At world scale a wheel-down cannot zoom out further — let the page
      // scroll normally instead of trapping it (zoom stays opt-in until the
      // reader actually zooms in or wheels up over the map).
      if (kRef.current <= MIN_SCALE + 0.001 && e.deltaY > 0) return;
      e.preventDefault();
      const rect = svg.getBoundingClientRect();
      if (!rect.width) return;
      // Map the cursor into the SVG's internal coordinate space (viewBox === px size).
      const px = ((e.clientX - rect.left) / rect.width) * width;
      const py = ((e.clientY - rect.top) / rect.height) * height;
      const factor = e.deltaY < 0 ? 1.14 : 1 / 1.14;
      zoomAbout(factor, px, py);
    };
    svg.addEventListener("wheel", onWheel, { passive: false });
    return () => svg.removeEventListener("wheel", onWheel);
  }, [zoomAbout, width, height, loading]);

  // ---- Drag-to-pan -----------------------------------------------------------
  //
  // We deliberately DON'T use setPointerCapture on the SVG: capturing redirects the
  // subsequent `click` to the SVG element, which swallowed the per-country onClick
  // (so click-to-select broke while zoomed). Instead a pan attaches window-level
  // move/up listeners on the fly — a plain tap (no movement) leaves the path's
  // onClick untouched, while a drag pans smoothly even past the SVG edge.

  const onPointerDown = (e: React.PointerEvent) => {
    if (dragRef.current || e.button !== 0) return;
    movedRef.current = false;
    if (!zoomed) return; // at world scale let the page handle scrolling
    const threshold = e.pointerType === "touch" ? 8 : 3;
    const pointerId = e.pointerId;
    dragRef.current = { startX: e.clientX, startY: e.clientY, tx, ty };

    const rect = svgRef.current?.getBoundingClientRect();
    const onMove = (ev: PointerEvent) => {
      const d = dragRef.current;
      if (!d || !rect?.width || !width || ev.pointerId !== pointerId) return;
      if (!movedRef.current) {
        // Slight finger movement on a tap must neither pan nor swallow selection.
        if (Math.hypot(ev.clientX - d.startX, ev.clientY - d.startY) <= threshold) return;
        setDragging(true);
        movedRef.current = true;
        setHover(null);
      }
      const dx = ((ev.clientX - d.startX) / rect.width) * width;
      const dy = ((ev.clientY - d.startY) / rect.height) * height;
      setTransform((prev) =>
        clampTransform({ k: prev.k, x: d.tx + dx, y: d.ty + dy }, width, height),
      );
    };
    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== undefined && ev.pointerId !== pointerId) return;
      dragRef.current = null;
      setDragging(false);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      panCleanupRef.current = null;
      // A touch click can arrive after the next tick. Suppress it until the
      // next pointerdown, not on a timer; cancelled gestures produce no click.
      if (ev.type === "pointercancel") movedRef.current = false;
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    panCleanupRef.current = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  };

  // ---- Country interactions --------------------------------------------------

  const handleClick = (fm: FeatureMeta) => {
    // A shape without a rating cannot be selected into the panel, so it opens its page.
    if (fm.place && keyOf(fm)) return navigate(coveredPath(fm.place));
    if (!fm.iso2) return;
    if (onSelect) onSelect(fm.iso2);
    else {
      const c = resolveCountry(fm.iso2);
      if (c) navigate(`/countries/${countrySlug(c)}`);
    }
  };

  const onEnterMove = (e: React.PointerEvent, fm: FeatureMeta) => {
    if (dragRef.current || e.pointerType === "touch") return;
    if (!fm.iso2 && !fm.place) return;
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect) return;
    // clientX/Y - rect gives a wrapper-relative position that is unaffected by the
    // SVG <g> transform, so the tooltip lands next to the cursor at any zoom.
    setHover({ x: e.clientX - rect.left, y: e.clientY - rect.top, meta: fm });
  };

  const onKey = (event: React.KeyboardEvent<SVGElement>, fm: FeatureMeta) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (!event.repeat) handleClick(fm);
      return;
    }
    if (event.key === "Escape") setHover(null);
    const key = keyOf(fm);
    if (!key || !order.length) return;
    const i = order.indexOf(key);
    const next = event.key === "ArrowRight" || event.key === "ArrowDown" ? i + 1
      : event.key === "ArrowLeft" || event.key === "ArrowUp" ? i - 1
      : event.key === "Home" ? 0 : event.key === "End" ? order.length - 1 : null;
    if (next === null) return;
    event.preventDefault();
    const code = order[(next + order.length) % order.length];
    svgRef.current?.querySelector<SVGElement>(`[data-key="${code}"]`)?.focus({ preventScroll: true });
  };

  const onFocus = (event: React.FocusEvent<SVGElement>, fm: FeatureMeta) => {
    setFocused(keyOf(fm));
    if (!event.currentTarget.matches(":focus-visible")) return;
    const rect = svgRef.current!.getBoundingClientRect();
    const mark = event.currentTarget.getBoundingClientRect();
    let x = mark.left + mark.width / 2 - rect.left;
    let y = mark.top + mark.height / 2 - rect.top;
    if (zoomed && (x < 0 || x > width || y < 0 || y > height)) {
      const next = clampTransform({ k, x: tx + width / 2 - x, y: ty + height / 2 - y }, width, height);
      setTransform(next);
      x += next.x - tx;
      y += next.y - ty;
    }
    setHover({ x, y, meta: fm });
  };

  const hatch = useId();
  const markProps = (fm: FeatureMeta) => {
    const { iso2, name, band, score, place } = fm;
    const key = keyOf(fm);
    const group = iso2 ? groupOf.get(iso2) : undefined;
    const label = place ? (layer && place.kind === "territory" ? `${name}: ${coveredLabel(place).replace(/^C/, "c")}` : placeLine(place, fm.under))
      : layer && iso2 ? `${name}: ${group?.label ?? layer.rest}`
      : band ? `${name} — ${score?.toFixed(1)}/10 (${countryRiskV3BandLabel(band)})`
      : iso2 ? `${name} — not scored (${unscoredStatusLabel(iso2)})`
      : `${name} — not covered as a separate jurisdiction`;
    const selected = Boolean(iso2 && iso2 === selectedIso2);
    const territory = place?.kind === "territory";
    const plain = layer ? group?.colour ?? OFF_LIST : band ? BAND_COLOUR[band] : NO_DATA;
    return {
      "data-iso2": iso2,
      "data-key": key,
      "data-place": place?.slug,
      role: place ? (key ? "link" : "img") : iso2 ? (onSelect ? "button" : "link") : undefined,
      "aria-label": label,
      "aria-pressed": onSelect && iso2 ? selected : undefined,
      tabIndex: key ? (key === tabStop ? 0 : -1) : undefined,
      fill: territory && !layer && fm.under?.band ? `url(#${hatch}-${fm.under.band})` : plain,
      stroke: selected ? "#0b1f2a" : place && key ? "#334155" : "#ffffff",
      strokeDasharray: place && key ? `${2.5 / k} ${1.8 / k}` : undefined,
      className: `cx-map__country${key ? " cx-map__country--live" : ""}${(iso2 && dimUnmatched?.(iso2)) || (place && dimUnmatched) ? " cx-map__country--dim" : ""}`,
      onPointerEnter: (event: React.PointerEvent) => onEnterMove(event, fm),
      onPointerMove: (event: React.PointerEvent) => onEnterMove(event, fm),
      onPointerLeave: () => setHover(null),
      onClick: () => { if (!movedRef.current) handleClick(fm); },
      onKeyDown: (event: React.KeyboardEvent<SVGElement>) => onKey(event, fm),
      onFocus: (event: React.FocusEvent<SVGElement>) => onFocus(event, fm),
      onBlur: () => { setHover(null); setFocused(undefined); },
    };
  };

  // Keep the pop-up inside the map: below the pointer, or above it when there is no room.
  const popRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const pop = popRef.current;
    const box = wrapRef.current;
    if (!pop || !box || !hover) return;
    const below = hover.y + 16;
    const room = box.clientHeight;
    const top = below + pop.offsetHeight <= room ? below : hover.y - 16 - pop.offsetHeight;
    pop.style.top = `${clamp(top, 0, Math.max(0, room - pop.offsetHeight))}px`;
  }, [hover]);

  // Scale-aware stroke widths: the whole <g> is scaled by k, so dividing the
  // stroke by k keeps borders visually constant (~0.4px) instead of ballooning
  // into fat white bands at 8x.
  const baseStroke = 0.4 / k;
  const selStroke = 1.4 / k;
  const popupWidth = Math.min(width, 214);
  const popLeft = (x: number) => clamp(x > width * 0.6 ? x - popupWidth - 16 : x + 16, 0, width - popupWidth);

  return (
    <>
    {!loading && !layer && variant === "inline" && (
      <div className="cx-locate" role="group" aria-label="Find a jurisdiction on the map">
        <select aria-label="Find on map" value="" disabled={!order.length} onChange={(e) => locate(e.target.value)}>
          <option value="" disabled>{order.length ? "Find on map" : "No matches"}</option>
          {choices.map(({ iso2, name }) => <option key={iso2} value={iso2}>{name}</option>)}
          <optgroup label="No rating of their own">
            {COVERED_PLACES.map((place) => (
              <option key={place.slug} value={place.slug} disabled={place.kind === "no-population"}>
                {place.name}: {place.kind === "no-population" ? "no permanent population" : coveredLabel(place).replace(/^[A-Z]/, (first) => first.toLowerCase())}
              </option>
            ))}
          </optgroup>
        </select>
        {QUICK_FIND.map((code) => {
          const name = choices.find((item) => item.iso2 === code)?.name;
          if (!name) return null;
          return <button key={code} type="button" aria-label={`Show ${name} on map`}
            aria-pressed={selectedIso2 === code} onClick={() => locate(code)}>
            {code === "US" ? "US" : name}
          </button>;
        })}
      </div>
    )}
    <div ref={wrapRef} className={`cx-map${variant === "overlay" ? " cx-map--overlay" : ""}`}>
      {loading ? (
        <div className="cx-map__ph" style={{ height: height || 320 }} />
      ) : (
        <>
          <svg
            ref={svgRef}
            className="cx-map__svg"
            width={width}
            height={height}
            viewBox={`0 0 ${width} ${height}`}
            role="group"
            aria-description="Use arrow keys to move through jurisdictions alphabetically. Press Enter or Space to choose."
            aria-label={layer ? `World map: ${layer.title}` : "World map coloured by RegActions country risk score"}
            style={{
              cursor: zoomed ? (dragging ? "grabbing" : "grab") : "default",
              touchAction: zoomed ? "none" : "auto",
            }}
            onPointerDown={onPointerDown}
          >
            {!layer && (
              <defs>
                {BANDS_ASCENDING.map((b) => (
                  <pattern key={b} id={`${hatch}-${b}`} patternUnits="userSpaceOnUse" width={5 / k} height={5 / k} patternTransform="rotate(45)">
                    <rect width={5 / k} height={5 / k} fill="#fff" />
                    <rect width={5 / k} height={5 / k} fill={BAND_COLOUR[b]} fillOpacity="0.3" />
                    <rect width={2 / k} height={5 / k} fill={BAND_COLOUR[b]} fillOpacity="0.75" />
                  </pattern>
                ))}
              </defs>
            )}
            <g transform={`translate(${tx} ${ty}) scale(${k})`}>
              {shapes.map(({ fm, d }, i) => {
                const props = markProps(fm);
                // The outline stays as a picture; its point carries the name and the controls.
                if (fm.iso2 && dotted.has(fm.iso2)) {
                  return <path key={fm.iso2} d={d} fill={props.fill} stroke="#ffffff" strokeWidth={baseStroke} className={props.className.replace(" cx-map__country--live", "")} pointerEvents="none" aria-hidden="true" />;
                }
                return (
                  <path
                    key={fm.iso2 ?? fm.place?.slug ?? `x-${i}`}
                    {...props}
                    d={d}
                    strokeWidth={fm.iso2 && fm.iso2 === selectedIso2 ? selStroke : baseStroke}
                  >
                    <title>{props["aria-label"]}</title>
                  </path>
                );
              })}
              {dots.map(({ at, point, fm }) =>
                Math.hypot(at[0] - point[0], at[1] - point[1]) > radius && (
                  <line key={fm.iso2} x1={at[0]} y1={at[1]} x2={point[0]} y2={point[1]}
                    stroke="#475569" strokeWidth={0.75 / k} pointerEvents="none" aria-hidden="true" />
                )
              )}
              {dots.map(({ point, fm }) => {
                const props = markProps(fm);
                return (
                  <circle
                    key={fm.iso2}
                    {...props}
                    cx={point[0]}
                    cy={point[1]}
                    r={radius + (fm.iso2 === selectedIso2 ? 1 / k : 0)}
                    strokeWidth={1.2 / k}
                  >
                    <title>{props["aria-label"]}</title>
                  </circle>
                );
              })}
            </g>
            {pin && inFrame && <g transform={`translate(${px} ${py})`} pointerEvents="none" aria-hidden="true" fill="none">
              {!narrow && <line x1="0" y1={above ? -10 : 10} x2={labelX - px} y2={above ? -22 : 22} stroke="#0b2936" strokeWidth="2" />}
              <circle r="10" stroke="white" strokeWidth="4" />
              <circle r="10" stroke="#0b2936" strokeWidth="2" />
            </g>}
          </svg>
          {pin && inFrame && (narrow || !hover) && <span className="cx-map__pin" aria-hidden="true" style={narrow ? {
            display: "block", position: "static", margin: "6px auto", maxWidth: "100%",
          } : {
            left: labelX,
            top: py + (above ? -21 : 21),
            transform: above ? "translate(-50%, -100%)" : "translateX(-50%)",
          }}>
            {pin.fm.name} · {pin.fm.score?.toFixed(1) ?? "Not scored"}
          </span>}

          <div className={width < 480 ? "cx-mapzoom cx-mapzoom--row" : "cx-mapzoom"} role="group" aria-label="Map zoom controls">
            <button
              type="button"
              className="cx-mapzoom__btn"
              aria-label="Zoom in"
              onClick={() => zoomByButton(ZOOM_STEP)}
              disabled={k >= MAX_SCALE - 0.001}
            >
              <Plus size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="cx-mapzoom__btn"
              aria-label="Zoom out"
              onClick={() => zoomByButton(1 / ZOOM_STEP)}
              disabled={!zoomed}
            >
              <Minus size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="cx-mapzoom__btn"
              aria-label="Reset map to world view"
              onClick={reset}
              disabled={!zoomed}
            >
              <RotateCcw size={14} aria-hidden="true" />
            </button>
          </div>
        </>
      )}

      {hover?.meta.place && (
        <div ref={popRef} className="cx-map__pop" style={{ width: popupWidth, left: popLeft(hover.x), top: hover.y + 16 }} role="tooltip">
          <div className="cx-map__pop-head"><span className="cx-map__pop-name">{hover.meta.place.name}</span></div>
          <span className="cx-map__pop-band">
            {hover.meta.place.kind === "no-population" ? "No permanent population" : placeLine(hover.meta.place, hover.meta.under).slice(hover.meta.place.name.length + 2).replace(/^[a-z]/, (first) => first.toUpperCase())}
          </span>
          {hover.meta.place.kind !== "no-population" && <span className="cx-map__pop-cta">Open page →</span>}
        </div>
      )}
      {hover && hover.meta.iso2 && (
        <div
          ref={popRef}
          className="cx-map__pop"
          style={{ width: popupWidth, left: popLeft(hover.x), top: hover.y + 16 }}
          role="tooltip"
        >
          <div className="cx-map__pop-head">
            <CountryFlag iso2={hover.meta.iso2!} size="sm" />
            <span className="cx-map__pop-name">{hover.meta.name}</span>
            {!layer && <span
              className={`cx-map__pop-score cx-map__pop-score--${hover.meta.band ?? "insufficient"}`}
            >
              {hover.meta.band ? hover.meta.score?.toFixed(1) : "—"}
            </span>}
          </div>
          {layer ? <span className="cx-map__pop-band">{groupOf.get(hover.meta.iso2)?.label ?? layer.rest}</span> : <><span
            className={`cx-map__pop-band${
              !hover.meta.band && hasLegalStatus(hover.meta.iso2) ? " cx-map__pop-band--legal" : ""
            }`}
          >
            {hover.meta.band
              ? `${countryRiskV3BandLabel(hover.meta.band)} risk`
              : unscoredStatusLabel(hover.meta.iso2)}
          </span>
          {!hover.meta.domains ? <span className="cx-map__pop-none">No World Bank governance figures</span> : <ul className="cx-map__pop-bars">
            {PILLAR_ROWS.map(({ key, label }) => {
              const v = hover.meta.domains?.[key];
              return (
                <li key={key}>
                  <span className="cx-map__pop-bar-label">{label}</span>
                  <span className="cx-map__pop-bar-track">
                    <span
                      className="cx-map__pop-bar-fill"
                      style={{ width: `${((v ?? 0) / 10) * 100}%` }}
                    />
                  </span>
                  <span className="cx-map__pop-bar-val">
                    {v === null || v === undefined ? "n/a" : v.toFixed(1)}
                  </span>
                </li>
              );
            })}
          </ul>}</>}
          <span className="cx-map__pop-cta">
            {onSelect ? "Click to select →" : "Open report →"}
          </span>
        </div>
      )}

      <div className="cx-map__legend">
        {layer ? (
          <>
            {layer.groups.map((group) => (
              <span key={group.label} className="cx-map__legend-item">
                <span className="cx-map__legend-swatch" style={{ background: group.colour }} />
                {group.label} <b>{group.codes.length}</b>
              </span>
            ))}
            <span className="cx-map__legend-item">
              <span className="cx-map__legend-swatch" style={{ background: OFF_LIST }} />
              {layer.rest}
            </span>
          </>
        ) : BANDS_ASCENDING.map((b) => (
          <span key={b} className="cx-map__legend-item">
            <span className="cx-map__legend-swatch" style={{ background: BAND_COLOUR[b] }} />
            {countryRiskV3BandLabel(b)} {RISK_BANDS[b].range.replace(" to ", "–")}
          </span>
        ))}
        {!layer && unscored && <span className="cx-map__legend-item">
          <span className="cx-map__legend-swatch" style={{ background: NO_DATA }} />
          Not scored
        </span>}
        {!layer && <>
          <span className="cx-map__legend-item">
            <span className="cx-map__legend-swatch cx-map__legend-swatch--covered" />
            Covered under another rating
          </span>
          <span className="cx-map__legend-item">
            <span className="cx-map__legend-swatch cx-map__legend-swatch--unrated" />
            Not rated
          </span>
        </>}
      </div>
      {!layer && <div className="cx-map__note">Provisional scores of 3.7 or less stay Moderate. Green does not mean fewer checks.</div>}
    </div>
    </>
  );
}

export default CountryRiskMap;

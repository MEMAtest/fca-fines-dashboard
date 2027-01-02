/**
 * Country outlines for the maps, with no risk data attached, so a page that only
 * draws a map does not download every country's evidence.
 * Served same-origin from /world-countries-110m.json (vendored).
 */
import { useEffect, useState } from "react";
import { feature as topoFeature } from "topojson-client";

/**
 * The meridian in the middle of the world map on /countries. At 11.6 degrees east the
 * map's edge runs through the Bering Strait, so no country is cut in two (Russia and
 * Fiji were, with Greenwich in the middle) and Samoa, Tonga, Niue and American Samoa
 * sit beside the rest of the Pacific instead of alone on the far left. Only 11.35 to
 * 11.85 keeps every country whole; a test reads the outlines to check. The Cook Islands
 * stay on the left: an edge far enough east to carry them would cut Alaska in two.
 */
export const WORLD_MAP_CENTRE = 11.6;

/** The two ends of the equator, so the map is framed by the whole world's width whatever land reaches its edge. */
export const WORLD_MAP_EDGES = {
  type: "Feature",
  properties: {},
  geometry: { type: "MultiPoint", coordinates: [[WORLD_MAP_CENTRE - 179.99, 0], [WORLD_MAP_CENTRE + 179.99, 0]] },
} as const;

// Module-level cache: the topology is fetched + parsed once per session and
// shared across every map mount (the dashboard uses two maps and remounts them
// on tab switches), so we never re-fetch or re-parse /world-countries-110m.json.
let _topoFeatures: any[] | null = null;
let _topoPromise: Promise<any[]> | null = null;

function loadTopology(): Promise<any[]> {
  if (_topoFeatures) return Promise.resolve(_topoFeatures);
  if (!_topoPromise) {
    _topoPromise = fetch("/world-countries-110m.json")
      .then((r) => {
        if (!r.ok) throw new Error(`topology HTTP ${r.status}`);
        return r.json();
      })
      .then((topo) => {
        const geo = topoFeature(topo, topo.objects.countries) as unknown as {
          features: any[];
        };
        _topoFeatures = geo.features.filter((f) => f?.properties?.name !== "Antarctica");
        return _topoFeatures;
      })
      .catch((err) => {
        _topoPromise = null; // allow a retry on the next mount
        throw err;
      });
  }
  return _topoPromise;
}

/** Load the vendored same-origin world topology once (cached); land features. */
export function useRiskTopology(): any[] {
  const [features, setFeatures] = useState<any[]>(_topoFeatures ?? []);
  useEffect(() => {
    if (_topoFeatures) {
      setFeatures(_topoFeatures);
      return;
    }
    let alive = true;
    loadTopology()
      .then((f) => {
        if (alive) setFeatures(f);
      })
      .catch(() => {
        /* offline / blocked — pages degrade gracefully without the map */
      });
    return () => {
      alive = false;
    };
  }, []);
  return features;
}

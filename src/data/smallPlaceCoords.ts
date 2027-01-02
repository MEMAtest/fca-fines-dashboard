import { COUNTRY_COORDS, type GlobeCoordinates } from "./globeCoverage.js";

const at = (lat: number, lng: number): GlobeCoordinates => ({ lat, lng });

/**
 * Places too small to have a shape in world-countries-110m.json, or to be picked
 * out there. Maps mark them with a dot. A test checks that every country has a shape or a point.
 */
const SMALL_PLACES: Readonly<Record<string, GlobeCoordinates>> = {
  CV: at(15.12, -23.6), KM: at(-11.88, 43.87), MU: at(-20.35, 57.55), ST: at(0.19, 6.61), SC: at(-4.68, 55.49),
  DM: at(15.41, -61.37), GD: at(12.12, -61.68), KN: at(17.36, -62.78), LC: at(13.91, -60.98), VC: at(13.25, -61.2),
  CK: at(-21.24, -159.78), MV: at(4.18, 73.51), MH: at(7.1, 171.38), NR: at(-0.52, 166.93), NU: at(-19.05, -169.87),
  PW: at(7.51, 134.58), WS: at(-13.76, -172.1), TO: at(-21.18, -175.2), MO: at(22.2, 113.54),
  FM: at(6.92, 158.16), KI: at(1.45, 173.03), TV: at(-8.52, 179.2),
  AD: at(42.55, 1.6), LI: at(47.17, 9.56), MC: at(43.74, 7.42), SM: at(43.94, 12.46), VA: at(41.9, 12.45),
  BH: at(26.07, 50.55), GI: at(36.14, -5.35), VG: at(18.42, -64.62), TC: at(21.69, -71.8), AI: at(18.22, -63.07),
  MS: at(16.74, -62.19), VI: at(18.34, -64.9), AS: at(-14.27, -170.7), GU: at(13.44, 144.79), AW: at(12.52, -69.97),
  CW: at(12.17, -68.99), SX: at(18.04, -63.07), BB: at(13.19, -59.54), AG: at(17.08, -61.8),
  // Has a shape, but its neighbours' dots cover it at world scale, so the world map adds one.
  PR: at(18.22, -66.45),
};

/** Places with no shape on the map that already have a point for the homepage globe. */
const SHARED = ["SG", "HK", "MT", "JE", "GG", "IM", "KY", "BM"];

export const SMALL_PLACE_COORDS: Readonly<Record<string, GlobeCoordinates>> = {
  ...SMALL_PLACES,
  ...Object.fromEntries(SHARED.flatMap((code) => (COUNTRY_COORDS[code] ? [[code, COUNTRY_COORDS[code]]] : []))),
};

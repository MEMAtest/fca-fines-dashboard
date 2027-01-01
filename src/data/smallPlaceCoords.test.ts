import fs from "node:fs";
import { feature } from "topojson-client";
import { describe, expect, it } from "vitest";
import { iso2ForFeature } from "./atlasResolve.js";
import { COUNTRIES } from "./countries.js";
import { SMALL_PLACE_COORDS } from "./smallPlaceCoords.js";

describe("small places on the map", () => {
  it("gives every country a shape or a point, and both only where the shape cannot be picked out", () => {
    const topo = JSON.parse(fs.readFileSync("public/world-countries-110m.json", "utf8"));
    const shapes = (feature(topo, topo.objects.countries) as unknown as { features: unknown[] }).features;
    const drawn = new Set(shapes.map((shape) => iso2ForFeature(shape as never)));
    const neither = COUNTRIES.filter((c) => !drawn.has(c.iso2) && !SMALL_PLACE_COORDS[c.iso2]).map((c) => c.name);
    const both = Object.keys(SMALL_PLACE_COORDS).filter((code) => drawn.has(code));
    expect(neither).toEqual([]);
    // Puerto Rico's shape sits under its neighbours' dots at world scale, so the world map gives it a dot as well.
    expect(both).toEqual(["PR"]);
  });
});

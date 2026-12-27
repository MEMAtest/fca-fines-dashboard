import { describe, expect, it } from "vitest";
import { niceTicks, squarify } from "./chartLayout.js";

describe("niceTicks", () => {
  it("starts at zero, uses round steps and covers the largest value", () => {
    expect(niceTicks(1_240)).toEqual([0, 500, 1000, 1500]);
    expect(niceTicks(40)).toEqual([0, 10, 20, 30, 40]);
    expect(niceTicks(0.7)).toEqual([0, 0.2, 0.4, 0.6, 0.8]);
    expect(niceTicks(0)).toEqual([0]);
  });
});

describe("squarify", () => {
  it("gives each tile an area in exact proportion to its value and stays inside the box", () => {
    const values = [70, 14, 9, 5, 2];
    const tiles = squarify(values, 100, 50);
    tiles.forEach((tile, index) => {
      expect(tile.width * tile.height).toBeCloseTo((values[index] / 100) * 5000, 6);
      expect(tile.x + tile.width).toBeLessThanOrEqual(100.000001);
      expect(tile.y + tile.height).toBeLessThanOrEqual(50.000001);
    });
  });
  it("does not divide by zero when there is nothing to show", () => {
    expect(squarify([0, 0], 100, 50)).toEqual([{ x: 0, y: 0, width: 0, height: 0 }, { x: 0, y: 0, width: 0, height: 0 }]);
  });
});

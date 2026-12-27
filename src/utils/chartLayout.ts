/** Round axis steps from zero to at or just above the largest value. */
export function niceTicks(max: number, count = 4): number[] {
  if (!(max > 0)) return [0];
  const raw = max / count;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((unit) => unit * power).find((unit) => unit >= raw) ?? 10 * power;
  const ticks = [0];
  while (ticks[ticks.length - 1] < max) ticks.push(Number((ticks.length * step).toPrecision(12)));
  return ticks;
}

export interface Tile { x: number; y: number; width: number; height: number }

/** Squarified treemap: tiles in the given order (largest first), areas in exact proportion to the values. */
export function squarify(values: number[], width: number, height: number): Tile[] {
  const total = values.reduce((sum, value) => sum + value, 0);
  if (!(total > 0)) return values.map(() => ({ x: 0, y: 0, width: 0, height: 0 }));
  const areas = values.map((value) => (value / total) * width * height);
  const tiles: Tile[] = [];
  let box: Tile = { x: 0, y: 0, width, height };
  const worst = (row: number[], side: number) => {
    const sum = row.reduce((a, b) => a + b, 0);
    return Math.max(...row.map((area) => Math.max((side * side * area) / (sum * sum), (sum * sum) / (side * side * area))));
  };
  let index = 0;
  while (index < areas.length) {
    const side = Math.min(box.width, box.height);
    const row = [areas[index]];
    while (index + row.length < areas.length && worst([...row, areas[index + row.length]], side) <= worst(row, side)) row.push(areas[index + row.length]);
    const sum = row.reduce((a, b) => a + b, 0);
    const upright = box.width >= box.height;
    const depth = side > 0 ? sum / side : 0;
    let offset = 0;
    for (const area of row) {
      const length = depth > 0 ? area / depth : 0;
      tiles.push(upright
        ? { x: box.x, y: box.y + offset, width: depth, height: length }
        : { x: box.x + offset, y: box.y, width: length, height: depth });
      offset += length;
    }
    box = upright
      ? { x: box.x + depth, y: box.y, width: box.width - depth, height: box.height }
      : { x: box.x, y: box.y + depth, width: box.width, height: box.height - depth };
    index += row.length;
  }
  return tiles;
}

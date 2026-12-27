import { Readable } from "node:stream";
import { it, expect } from "vitest";
import { aggregateCafc, verifyCafc } from "./cafc.js";
import { cafcReports } from "../../../src/data/cafcReports.js";

const sample = (...rows: string[]) => Readable.from([
  "\uFEFFNuméro d'identification / Number ID,Date Received / Date reçue,Country\r\n",
  rows.join("\r\n"),
]);

it("matches exact country labels only, handles commas and keeps the latest report year", async () => {
  const { reports } = await aggregateCafc(sample(
    '1,2025-09-30,"Virgin Islands, British"',
    '2,2023-06-12,"Virgin Islands, British"',
    '3,2021-01-01,"Taiwan, Province of China"',
    "4,2024-02-22,Macao", "5,2022-12-15,Unknown", "6,2022-12-14,Virgin Islands",
  ));
  expect(reports).toEqual({
    VG: { reports: 2, lastYear: 2025 },
    TW: { reports: 1, lastYear: 2021 },
    MO: { reports: 1, lastYear: 2024 },
  });
});

it("rejects duplicate IDs, out-of-window dates and partial sources", async () => {
  const row = "1,2025-03-04,Algeria";
  await expect(aggregateCafc(sample(row, row))).rejects.toThrow("duplicate");
  await expect(aggregateCafc(sample("2,2025-10-01,Algeria"))).rejects.toThrow("dates");
  await expect(verifyCafc(sample(row))).rejects.toThrow("vintage");
});

it("preserves sparse observations without generating zeros or extrapolating to other profiles", () => {
  const rows = Object.values(cafcReports);
  expect(rows).toHaveLength(42);
  expect(rows.reduce((sum, row) => sum + row.reports, 0)).toBe(263);
  expect(rows.filter(row => row.reports === 1)).toHaveLength(17);
  expect(rows.every(row => row.reports > 0 && row.lastYear >= 2021 && row.lastYear <= 2025)).toBe(true);
  expect(cafcReports.JE).toBeUndefined();
});

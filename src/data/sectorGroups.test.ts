import { it, expect } from "vitest";
import { aliases, sectorGroup, SECTOR_GROUPS, selectedSector } from "./sectorGroups.js";
import { LIVE_REGULATOR_NAV_ITEMS } from "./regulatorCoverage.js";
it("groups regulator wording without confusing unknowns and broad financial institutions with banks", () => {
  expect(LIVE_REGULATOR_NAV_ITEMS.length).toBeGreaterThanOrEqual(65);
  for (const label of ["Bank", " Banking ", "BANKING ORGANIZATION","Instituciones de banca múltiple"]) expect(sectorGroup(label)).toBe("Banking");
  expect(sectorGroup("Payments firm")).toBe("Payments");
  expect(sectorGroup("Fintech/Payment Services")).toBe("Fintech or payments");
  expect(sectorGroup("Financial Institution")).not.toBe("Banking");
  expect(sectorGroup("Credit Institution","BDI")).toBe("Unclassified");
  expect(sectorGroup(null)).toBe("Sector not recorded");
  expect(sectorGroup(" ")).toBe("Sector not recorded");
  expect(sectorGroup("Final Notice")).toBe("Unclassified");
  expect(selectedSector("All")).toBe("All");
});
it("maps every alias and filter back to exactly one group", () => {
  for (const group of SECTOR_GROUPS) {
    for (const label of [group,...(aliases[group] ?? [])]) expect(sectorGroup(label)).toBe(group);
  }
});

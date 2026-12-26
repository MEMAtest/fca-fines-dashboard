import { expect, it } from "vitest";
import { formatRecordDate } from "./recordDate.js";

it("shows real dates and never the 1900 stand-in for a missing one", () => {
  expect(formatRecordDate("2026-12-07T00:00:00.000Z")).toBe("07 Dec 2026");
  for (const missing of ["1900-01-01", "1900-01-01T00:00:00.000Z", "", null, "not a date"]) {
    expect(formatRecordDate(missing)).toBe("Date not given");
  }
});

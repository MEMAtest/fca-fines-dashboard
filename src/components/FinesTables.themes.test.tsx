import { expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { EnforcementTable } from "./FinesTables.js";
import { EvidenceModalProvider } from "./EvidenceModalProvider.js";
import type { FineRecord } from "../types.js";

it("never leaves an action or theme cell as a bare dash", () => {
  const record = { id: "1", regulator: "BaFin", firm_individual: "A Bank", amount: 1000, date_issued: "2026-12-01", year_issued: 2026, month_issued: 12, breach_categories: ["DEPOSIT_INSURANCE"], breach_type: "x", summary: "s" } as unknown as FineRecord;
  render(<MemoryRouter><EvidenceModalProvider><EnforcementTable records={[record]} themeCounts={new Map()} onCompare={() => {}} /></EvidenceModalProvider></MemoryRouter>);
  const cells = screen.getAllByRole("cell").map((cell) => cell.textContent);
  expect(cells).toContain("Not recorded");
  expect(cells).not.toContain("—");
});

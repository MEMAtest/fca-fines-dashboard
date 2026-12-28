import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { EvidenceModalProvider } from "../components/EvidenceModalProvider.js";
import { FinesWorkspace, type FinesWorkspaceView } from "./FinesWorkspace.js";

const records = [
  { id: "unknown", firm_individual: "Example firm", regulator: "BDI", amount: 0,
    year_issued: 2026, month_issued: 10, date_issued: "2026-10-20", monetary_penalty_status: "unknown",
    breach_categories: ["AML"], firm_category: "Banking", summary: "Example action" },
];
const overview = {
  metrics: { count: 184, total: 0, largest: 0, largestFirm: "Incorrect winner", affectedFirms: 155 },
  yearly: [{ key: "2026", label: "2026", year: 2026, count: 184, amount: 0 }],
  monthly: [{ key: "2026-10", label: "Oct 2026", year: 2026, month: 10, count: 12, amount: 0 }],
  themes: [{ label: "AML", count: 124, amount: 0, share: 0 }],
  regulators: [{ label: "BDI", count: 184, amount: 0, share: 0 }],
  sectors: [], firms: [],
};
vi.mock("../hooks/useUnifiedData.js", () => ({
  useUnifiedData: () => ({ fines: records, loading: false, total: 184 }),
}));
vi.mock("../hooks/useWorkspaceOverview.js", () => ({
  useWorkspaceOverview: () => ({ data: overview, loading: false }),
}));
vi.mock("../utils/fetchWorkspaceRecords.js", () => ({
  fetchWorkspaceRecords: vi.fn(async () => ({ records, total: 184, truncated: true })),
}));
vi.mock("../api.js", async importOriginal => ({
  ...await importOriginal<typeof import("../api.js")>(),
  fetchUnifiedOverview: vi.fn(async () => overview),
  fetchUnifiedActivity: vi.fn(async () => ({
    period: { from: "2026-01-01", to: "2026-12-27", previous: { from: "2025-01-01", to: "2025-12-27" }, grain: "month" },
    buckets: [{ key: "2026-10", group: "financial_crime", count: 12, priced: 0, amount: 0 }],
    themes: [], sectors: [], regulators: 1, previous: { count: 0, amount: 0 }, largestActions: [],
  })),
}));

function openView(view: FinesWorkspaceView) {
  return render(<MemoryRouter initialEntries={[`/fines/${view}?regulator=BDI`]}>
    <EvidenceModalProvider><FinesWorkspace view={view}/></EvidenceModalProvider>
  </MemoryRouter>);
}

describe("Enforcement counts without confirmed fine amounts", () => {
  for (const view of ["overview", "actions", "analytics", "compare"] as const) {
    it(`keeps ${view} usable without inventing a fine or ranking`, async () => {
      const { container } = openView(view);
      expect(screen.getByRole("heading", { name: "184 actions" })).toBeInTheDocument();
      expect(container).toHaveTextContent("Fine amounts are not available");
      if (view === "compare") {
        fireEvent.click(screen.getByRole("button", { name: /2026.*184 actions/ }));
        expect(await screen.findByRole("button", { name: /Year 2026.*184 actions/i })).toBeInTheDocument();
      } else {
        expect(screen.getByText("Example firm")).toBeInTheDocument();
        if (view === "actions") fireEvent.click(await screen.findByRole("tab", { name: "Charts for the last 12 months" }));
        expect(await screen.findByRole("heading", { name: view === "analytics" ? "Actions by year" : "Actions by month" })).toBeInTheDocument();
        expect(screen.queryByRole("group", { name: "Show charts by" })).toBeNull();
        if (view === "actions") {
          fireEvent.click(screen.getByRole("tab", { name: "The cases" }));
          fireEvent.click(screen.getByRole("button", { name: "Example firm" }));
          expect(screen.getByText("Example action")).toBeInTheDocument();
          expect(screen.getByRole("button", { name: "Next" })).toBeEnabled();
        } else {
          fireEvent.click(screen.getByRole("tab", { name: view === "analytics" ? "Latest actions and firms" : "Latest actions" }));
          expect(screen.getByRole("link", { name: "View all" })).toHaveAttribute("href", "/fines/actions?regulator=BDI");
        }
      }
      expect(container).not.toHaveTextContent(/£0|Incorrect winner|Largest fine|How big fines are|Fines by|in fines/i);
    });
  }
});

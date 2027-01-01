import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { FinesWorkspace } from "./FinesWorkspace.js";
import { RegulatorWorkspace } from "./RegulatorWorkspace.js";
import { fetchWorkspaceRecords } from "../utils/fetchWorkspaceRecords.js";
import { EvidenceModalProvider } from "../components/EvidenceModalProvider.js";
import { useSEO } from "../hooks/useSEO.js";
import { useWorkspaceOverview } from "../hooks/useWorkspaceOverview.js";
import { fcaFinesPage } from "../data/fcaFinesPage.js";

/** The records below are older than any year this can run in, so the page is always in its empty January. */
const THIS_YEAR = new Date().getFullYear();

vi.mock("../hooks/useSEO.js", () => ({
  useSEO: vi.fn(),
  injectStructuredData: vi.fn(() => () => undefined),
}));
vi.mock("../hooks/useWorkspaceOverview.js", () => ({
  useWorkspaceOverview: vi.fn(() => ({ data: null, loading: false, error: null })),
}));
vi.mock("../utils/fetchWorkspaceRecords.js", () => ({
  fetchWorkspaceRecords: vi.fn(async () => ({ records, total: records.length, truncated: false })),
}));
vi.mock("../api.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api.js")>();
  return {
    ...actual,
    fetchUnifiedActivity: vi.fn(async () => ({
      period: { from: "2025-01-01", to: "2025-12-27", previous: { from: "2024-01-01", to: "2024-12-27" }, grain: "month" },
      buckets: [{ key: "2025-04", group: "financial_crime", count: 1, priced: 1, amount: 12_000_000 }],
      themes: [{ label: "AML", count: 1, amount: 12_000_000 }],
      sectors: [{ label: "Banking", count: 1, amount: 12_000_000 }],
      regulators: 1,
      previous: { count: 1, amount: 10_000_000 },
      largestActions: [],
    })),
    fetchUnifiedOverview: vi.fn(async (params: {
      year?: number | number[];
      regulator?: string | string[];
      breachCategory?: string | string[];
    }) => {
      const years = params.year == null
        ? []
        : Array.isArray(params.year)
          ? params.year
          : [params.year];
      const regulators = params.regulator == null
        ? []
        : Array.isArray(params.regulator)
          ? params.regulator
          : [params.regulator];
      const themes = params.breachCategory == null
        ? []
        : Array.isArray(params.breachCategory)
          ? params.breachCategory
          : [params.breachCategory];
      const matching = records.filter((record) =>
        (!years.length || years.includes(record.year_issued)) &&
        (!regulators.length || regulators.includes(record.regulator)) &&
        (!themes.length || record.breach_categories.some((item) => themes.includes(item))),
      );
      return {
        metrics: {
          count: matching.length,
          total: matching.reduce((sum, record) => sum + record.amount, 0),
          average: 0,
          median: 0,
          largest: 0,
          largestFirm: "",
          affectedFirms: 0,
          latestDate: null,
        },
        yearly: [],
        monthly: [],
        themes: [],
        regulators: [],
        sectors: [],
        firms: [],
      };
    }),
  };
});

const records = [
  {
    id: "fca-1", canonical_case_id: "b40e17fe-6592-450e-934c-80b4a427f87a", fine_reference: "FCA-1", firm_individual: "Alpha Bank", firm_category: "Banking", regulator: "FCA", final_notice_url: "https://example.com/alpha", summary: "AML systems and controls failures", breach_type: "Financial crime", breach_categories: ["AML"], amount: 12_000_000, date_issued: "2025-04-12", year_issued: 2025, month_issued: 4,
  },
  {
    id: "fca-2", canonical_case_id: "789af44d-c44b-4536-a574-ae10dd6a8d0e", fine_reference: "FCA-2", firm_individual: "Beta Markets", firm_category: "Investment firm", regulator: "FCA", final_notice_url: "https://example.com/beta", summary: "Market conduct failings", breach_type: "Market abuse", breach_categories: ["Market abuse"], amount: 4_000_000, date_issued: "2024-02-10", year_issued: 2024, month_issued: 2,
  },
  {
    id: "sec-1", fine_reference: "SEC-1", firm_individual: "Gamma Securities", firm_category: "Broker", regulator: "SEC", final_notice_url: "https://example.com/gamma", summary: "Disclosure failings", breach_type: "Disclosure", breach_categories: ["Disclosure"], amount: 2_500_000, date_issued: "2025-06-01", year_issued: 2025, month_issued: 6,
  },
];

vi.mock("../hooks/useUnifiedData.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../hooks/useUnifiedData.js")>()),
  useUnifiedData: vi.fn(({ regulator }: { regulator: string }) => ({
    fines: regulator === "All" ? records : records.filter((record) => record.regulator === regulator),
    stats: null,
    loading: false,
    error: null,
  })),
}));

describe("product workspaces", () => {
  it("assigns the broad regulatory-fines intent to the global database route", () => {
    render(<MemoryRouter initialEntries={["/fines"]}><EvidenceModalProvider><FinesWorkspace view="overview" /></EvidenceModalProvider></MemoryRouter>);

    expect(screen.getByRole("heading", { name: "Regulatory Fines Database" })).toBeInTheDocument();
    expect(useSEO).toHaveBeenCalledWith(expect.objectContaining({
      title: "Regulatory Fines Database: Search Global Enforcement Actions",
      canonicalPath: "/fines",
      keywords: expect.stringContaining("regulatory fines database"),
    }));
  });

  it("opens the underlying data when a Command Centre table row is selected", () => {
    render(<MemoryRouter initialEntries={["/fines"]}><EvidenceModalProvider><FinesWorkspace view="overview" /></EvidenceModalProvider></MemoryRouter>);
    expect(screen.getByRole("heading", { name: /Regulatory Fines Database/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open Alpha Bank FCA fine case" })).toHaveAttribute(
      "href",
      "/fca-fines/2025/alpha-bank/b40e17fe-6592-450e-934c-80b4a427f87a",
    );
    const rowLabel = screen.getAllByText("Alpha Bank").find((element) => element.tagName === "STRONG");
    expect(rowLabel).toBeDefined();
    fireEvent.click(rowLabel!);
    expect(screen.getByText("RegActions evidence summary")).toBeInTheDocument();
    expect(screen.queryByText(/Underlying enforcement actions/i)).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Open official source/i })).toHaveAttribute(
      "href",
      "https://example.com/alpha",
    );
    fireEvent.click(screen.getByRole("button", { name: "Return to results" }));
    expect(screen.queryByText("RegActions evidence summary")).not.toBeInTheDocument();
  });

  it("no longer leads with a shortcut row", () => {
    // Removed on purpose. Seven links sat between the heading and any data, and
    // three of them were FCA-specific on a page of global enforcement. They
    // belong on the FCA regulator page, which still carries them.
    render(<MemoryRouter initialEntries={["/fines"]}><EvidenceModalProvider><FinesWorkspace view="overview" /></EvidenceModalProvider></MemoryRouter>);
    expect(screen.queryByRole("navigation", { name: "Enforcement research shortcuts" })).toBeNull();
    expect(screen.queryByRole("link", { name: "FCA fines database" })).toBeNull();
  });

  it("supports guided multi-selection with exact server-side summaries", async () => {
    render(<MemoryRouter initialEntries={["/fines/compare"]}><EvidenceModalProvider><FinesWorkspace view="compare" /></EvidenceModalProvider></MemoryRouter>);
    expect(screen.getByRole("heading", { name: /Compare regulatory fines/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /2025/i }));
    fireEvent.click(screen.getByRole("button", { name: /2024/i }));
    expect(screen.getByRole("button", { name: "Remove year 2025" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Remove year 2024" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Comparison summary" })).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: /Year 2025.*£14\.5m.*2 actions/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Year 2024.*£4m.*1 action/i })).toBeInTheDocument();
  });

  it("loads the complete canonical evidence set when a sector tile is selected", async () => {
    render(<MemoryRouter initialEntries={["/fines/analytics"]}><EvidenceModalProvider><FinesWorkspace view="analytics" /></EvidenceModalProvider></MemoryRouter>);
    fireEvent.click(screen.getByRole("tab", { name: "Regulators, breaches and sectors" }));
    fireEvent.click(screen.getByRole("button", { name: /Banking.*£12m/i }));
    expect(fetchWorkspaceRecords).toHaveBeenCalledWith(expect.objectContaining({ sector: "Banking" }));
  });

  it("charts activity by month and sector, and a month opens its cases", async () => {
    render(<MemoryRouter initialEntries={["/fines/actions"]}><EvidenceModalProvider><FinesWorkspace view="actions" /></EvidenceModalProvider></MemoryRouter>);

    expect(screen.getByRole("columnheader", { name: "Entity" })).toBeInTheDocument();
    fireEvent.click(await screen.findByRole("tab", { name: "Charts for the last 12 months" }));
    expect(await screen.findByRole("heading", { name: "Fines by month" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Fines by sector" })).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Chart series" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /^April 2025/ }));
    expect(fetchWorkspaceRecords).toHaveBeenCalledWith(expect.objectContaining({ year: 2025, month: 4 }));
  });

  it("compares with the year before in words and switches from amounts to counts", async () => {
    render(<MemoryRouter initialEntries={["/fines"]}><EvidenceModalProvider><FinesWorkspace view="overview" /></EvidenceModalProvider></MemoryRouter>);

    expect(await screen.findByText("20% more")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Number of actions" }));
    expect(screen.getByRole("heading", { name: "Actions by month" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Actions by sector" })).toBeInTheDocument();
  });

  it("splits the regulator's action from the subject matter in the table", () => {
    // breach_type holds the raw notice headline, so both columns come from
    // breach_categories via splitBreachCategories.
    render(<MemoryRouter initialEntries={["/fines/actions"]}><EvidenceModalProvider><FinesWorkspace view="actions" /></EvidenceModalProvider></MemoryRouter>);
    const table = screen.getByRole("table", { name: "" }) ?? screen.getAllByRole("table")[0];
    expect(table).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Entity" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Action" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Outcome" })).toBeInTheDocument();
  });

  it("uses the canonical regulator executive-summary layout", () => {
    render(<MemoryRouter initialEntries={["/regulators/fca"]}><EvidenceModalProvider><Routes><Route path="/regulators/:regulatorCode" element={<RegulatorWorkspace view="overview" />} /></Routes></EvidenceModalProvider></MemoryRouter>);
    expect(screen.getByRole("heading", { name: "FCA Fines Database and Enforcement Actions" })).toBeInTheDocument();
    expect(useSEO).toHaveBeenCalledWith(expect.objectContaining({
      title: expect.stringMatching(/^FCA Fines \d{4}: Latest Fines, Total and Full List/),
      canonicalPath: "/regulators/fca",
    }));
    expect(screen.getByRole("heading", { name: "FCA Fines Database and Enforcement Actions" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: `FCA fines in ${THIS_YEAR}` })).toBeInTheDocument();
    expect(screen.getByText("Latest action on record")).toBeInTheDocument();
    expect(screen.queryByText(/last checked|coverage confidence|records last updated/i)).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: `View the ${THIS_YEAR} monthly report and charts` })).toHaveAttribute("href", `/topics/fca-fines-${THIS_YEAR}`);
    expect(screen.getByRole("link", { name: `FCA official ${THIS_YEAR - 1} fines page` })).toHaveAttribute("href", fcaFinesPage(THIS_YEAR, false).url);
    expect(screen.getByText(/You are viewing data for/i)).toBeInTheDocument();
    expect(screen.getByText("FCA · United Kingdom")).toBeInTheDocument();
    expect(screen.getByText("+200.0%")).toBeInTheDocument();
    expect(screen.getByText("2025 vs 2024")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /What matters now/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Top breach themes/i })).toBeInTheDocument();
    expect(screen.getAllByLabelText("Disclosed fine: £12m")[0]).toHaveClass("workspace-fine--disclosed");
    expect(screen.getAllByLabelText("Disclosed fine: £4m")[0]).toHaveClass("workspace-fine--disclosed");
  });

  it("keeps the trend ahead of commentary, with a keyboard route to the selected period and its actions", async () => {
    render(<MemoryRouter initialEntries={["/regulators/fca"]}><EvidenceModalProvider><Routes><Route path="/regulators/:regulatorCode" element={<RegulatorWorkspace view="overview" />} /></Routes></EvidenceModalProvider></MemoryRouter>);
    const chart = screen.getByRole("group", { name: "Chart series" });
    const commentary = screen.getByRole("heading", { name: "What matters now" });
    expect(chart.compareDocumentPosition(commentary) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(chart.compareDocumentPosition(screen.getByLabelText("Email address")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(within(chart).getByRole("button", { name: "Actions" }));
    expect(screen.getByRole("heading", { name: "FCA actions over time" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^2025: / }));
    expect(fetchWorkspaceRecords).toHaveBeenCalledWith(expect.objectContaining({ regulator: "FCA", year: 2025 }));
    expect(await screen.findByRole("dialog", { name: "2025 FCA actions" })).toBeInTheDocument();
  });

  it("renders a regulator-scoped comparison deep link with its canonical path", () => {
    render(<MemoryRouter initialEntries={["/regulators/fca/compare"]}><EvidenceModalProvider><Routes><Route path="/regulators/:regulatorCode/compare" element={<RegulatorWorkspace view="compare" />} /></Routes></EvidenceModalProvider></MemoryRouter>);

    expect(screen.getByRole("heading", { name: "Compare FCA with another regulator" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "FCA largest fines" })).toBeInTheDocument();
    expect(useSEO).toHaveBeenCalledWith(expect.objectContaining({
      canonicalPath: "/regulators/fca/compare",
    }));
  });

  it("takes both regulators' largest fines from the full record, not only the latest rows loaded", () => {
    const old = { ...records[0], id: "old", firm_individual: "Old record bank", date_issued: "2012-11-15", year_issued: 2012, amount_original: 99_000_000, amount_gbp: 99_000_000, amount_eur: 99_000_000, amount: 99_000_000, currency: "GBP", regulator: "SEC" };
    vi.mocked(useWorkspaceOverview).mockReturnValue({ data: {
      metrics: { count: 1822, total: 111_000_000, median: 4_000_000, largest: 99_000_000, largestFirm: "Old record bank", disclosedAmountCount: 900, affectedFirms: 3 },
      yearly: [], monthly: [], themes: [], sectors: [], firms: [], regulators: [], largestActions: [old],
    }, loading: false, error: null } as never);
    try {
      render(<MemoryRouter initialEntries={["/regulators/fca/compare?compare=SEC"]}><EvidenceModalProvider><Routes><Route path="/regulators/:regulatorCode/compare" element={<RegulatorWorkspace view="compare" />} /></Routes></EvidenceModalProvider></MemoryRouter>);
      const list = screen.getByRole("heading", { name: "SEC largest fines" }).closest("section")!;
      expect(within(list).getByRole("button", { name: /Old record bank/ })).toBeInTheDocument();
    } finally {
      vi.mocked(useWorkspaceOverview).mockReturnValue({ data: null, loading: false, error: null } as never);
    }
  });

  it("labels secondary destinations accurately and preserves a return path", () => {
    render(<MemoryRouter initialEntries={["/fines/analytics?year=2025"]}><EvidenceModalProvider><FinesWorkspace view="analytics" /></EvidenceModalProvider></MemoryRouter>);

    expect(screen.queryByRole("link", { name: "Reports" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Data Hub" })).not.toBeInTheDocument();
    // Every secondary destination renders outside ProductWorkspaceShell, so all
    // three carry the return trail that powers their "Back to …" link. Board
    // Pack used to be the only one, leaving the other two as dead ends.
    const trail = "from=%2Ffines%2Fanalytics%3Fyear%3D2025&fromLabel=Fines+workspace";
    expect(screen.getByRole("link", { name: "All regulators" })).toHaveAttribute(
      "href",
      `/regulators?${trail}`,
    );
    expect(screen.getByRole("link", { name: "How we count" })).toHaveAttribute(
      "href",
      `/methodology/enforcement?${trail}`,
    );
    expect(screen.getByRole("link", { name: "Create board pack" })).toHaveAttribute(
      "href",
      "/board-pack?from=%2Ffines%3Fyear%3D2025&fromLabel=Fines%20workspace",
    );
  });

  it("shows the size of fines, the concentration and the unusually large ones", () => {
    render(<MemoryRouter initialEntries={["/fines/analytics"]}><EvidenceModalProvider><FinesWorkspace view="analytics" /></EvidenceModalProvider></MemoryRouter>);
    const tabs = {
      "By year and size": ["How big fines are"],
      "Regulators, breaches and sectors": ["Fines by regulator", "Fines by breach type", "Fines by sector"],
      "Largest fines and firms": ["Largest fines", "Most fined firms"],
    };
    for (const [tab, headings] of Object.entries(tabs)) {
      fireEvent.click(screen.getByRole("tab", { name: tab }));
      for (const name of headings) expect(screen.getByRole("heading", { name })).toBeInTheDocument();
    }
  });
});

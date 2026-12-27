import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { BlogPost } from "./BlogPost.js";
import { formatRevisionDate } from "./articleParts.js";

vi.mock("../hooks/useSEO.js", () => ({
  useSEO: vi.fn(),
  injectStructuredData: vi.fn(() => () => undefined),
}));

vi.mock("../components/YearlyArticleCharts.js", () => ({
  yearlyFCAData: {},
  MonthlyFinesChart: () => <div data-testid="monthly-fines-chart" />,
  BreachCategoryChart: () => <div data-testid="breach-category-chart" />,
  TopFirmsChart: () => <div data-testid="top-firms-chart" />,
  YearOverYearChart: () => <div data-testid="year-over-year-chart" />,
}));

vi.mock("../components/MainArticleCharts.js", () => {
  const MockChart = () => <div data-testid="mock-chart" />;
  return {
    Top20FinesChart: MockChart,
    Top20BreachTypesChart: MockChart,
    AMLFinesChart: MockChart,
    AMLTrendChart: MockChart,
    BankFinesComparisonChart: MockChart,
    AllYearsEnforcementChart: MockChart,
    FinalNoticesBreakdownChart: MockChart,
    SMCREnforcementChart: MockChart,
    Fines2025MonthlyChart: MockChart,
    Fines2025BreachChart: MockChart,
    CumulativeFinesChart: MockChart,
    Q1_2026_EnforcementChart: MockChart,
    Enforcement2026BreakdownChart: MockChart,
    InsuranceFinesChart: MockChart,
    InsuranceBreachChart: MockChart,
    InsuranceTrendChart: MockChart,
    Jan2026EnforcementChart: MockChart,
    HistoricalJanuaryChart: MockChart,
    EnforcementTrendOutlookChart: MockChart,
    EnforcementPriorityChart: MockChart,
    HistoricalFebruaryChart: MockChart,
    Feb2026ThemesChart: MockChart,
    IndividualVsFirmChart: MockChart,
    TopIndividualFinesChart: MockChart,
    IndividualActionTypesChart: MockChart,
  };
});

function renderBlogPost(slug: string) {
  return render(
    <MemoryRouter initialEntries={[`/blog/${slug}`]}>
      <Routes>
        <Route path="/blog/:slug" element={<BlogPost />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("BlogPost", () => {
  it("formats revision timestamps using the UK calendar date", () => {
    expect(formatRevisionDate("2026-10-21T16:59:54.000Z")).toBe("21 October 2026");
  });

  it("renders the revised cyber article with preserved publication date and current sources", () => {
    const { container } = renderBlogPost("cyber-operational-resilience-enforcement");

    expect(screen.getByRole("heading", { level: 1, name: "Cyber incident lessons from Equiniti and ICE" }))
      .toBeInTheDocument();
    expect(screen.getByText("16 September 2026")).toHaveAttribute("datetime", "2026-09-16");
    expect(screen.getByText("21 October 2026")).toHaveAttribute("datetime", "2026-10-21T16:09:58.305Z");
    expect(screen.getByRole("heading", { name: "Official sources cited" })).toBeInTheDocument();

    const sourceLinks = screen.getAllByRole("link", { name: /SEC official notice/ });
    expect(sourceLinks).toHaveLength(2);
    expect(sourceLinks.map((link) => link.getAttribute("href"))).toEqual([
      "https://www.sec.gov/newsroom/press-releases/2024-101",
      "https://www.sec.gov/newsroom/press-releases/2024-63",
    ]);
    // The old cover had headline text baked in; only the wordless illustration may show.
    expect(container.querySelector('.blog-article-hero img[src^="/blog/images/"]')).not.toBeInTheDocument();
    expect(screen.queryByTestId("mock-chart")).not.toBeInTheDocument();
    expect(screen.queryByTestId("monthly-fines-chart")).not.toBeInTheDocument();
  });

  it("renders structured regulator analysis for non-FCA guides", () => {
    renderBlogPost("bafin-fines-enforcement-guide");

    expect(
      screen.getByRole("heading", {
        name: /Federal Financial Supervisory Authority/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Executive Summary" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Signals Worth Tracking" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Questions For Compliance Leaders" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Compliance Takeaways" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Official Sources" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /BaFin Annual Report 2024/i }),
    ).toHaveAttribute(
      "href",
      "https://www.bafin.de/SharedDocs/Downloads/EN/Jahresbericht/dl_jb_2024_en.pdf?__blob=publicationFile&v=2",
    );
    expect(
      screen.getByText(/Governance Under Supervisory Pressure/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        name: /Why does BaFin matter if a firm mainly benchmarks against the FCA\?/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /BaFin regulator hub/i }),
    ).toHaveAttribute("href", "/regulators/bafin");
    expect(
      screen.getByRole("button", { name: /Open Regulator Hub/i }),
    ).toBeInTheDocument();
  });

  it("keeps the FCA regulator guide on the legacy markdown path", () => {
    renderBlogPost("fca-fines-enforcement-guide");

    expect(
      screen.getByRole("heading", {
        name: /Financial Conduct Authority \(FCA\) Fines & Enforcement Guide/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        name: "How To Read FCA Enforcement",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Explore RegActions Data Hub/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Open Regulator Hub/i }),
    ).not.toBeInTheDocument();
  });

  it("renders SFC-specific regulator analysis instead of the generic fallback", () => {
    renderBlogPost("sfc-fines-enforcement-guide");

    expect(
      screen.getByText(/Hong Kong enforcement intelligence/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Why SFC Matters" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Intermediary Standards" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        name: /Why is the SFC guide important for non-Hong-Kong firms\?/i,
      }),
    ).toBeInTheDocument();
  });

  it("publishes the controlled monthly report with its release date and official evidence links", () => {
    renderBlogPost("fca-fines-july-2025");

    expect(screen.getByRole("heading", {
      name: "FCA Final Notices: July 2025 Enforcement Actions Analysed",
    })).toBeInTheDocument();
    expect(screen.getByText("24 July 2026")).toHaveAttribute(
      "datetime",
      "2026-07-24",
    );
    expect(screen.getByRole("heading", { name: "Official sources reviewed" }))
      .toBeInTheDocument();
    expect(screen.getByRole("link", {
      name: /FCA action concerning Markos Theodosi Markou/i,
    })).toHaveAttribute(
      "href",
      "https://www.fca.org.uk/publication/final-notices/markos-theodosi-markou-2025.pdf",
    );
    expect(screen.getAllByRole("link", { name: /FCA action concerning/i }))
      .toHaveLength(9);
  });
});

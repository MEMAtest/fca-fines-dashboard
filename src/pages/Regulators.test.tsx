import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import { fetchUnifiedOverview, fetchUnifiedStats } from "../api.js";
import { LIVE_REGULATOR_NAV_ITEMS } from "../data/regulatorCoverage.js";
import { UPCOMING_COVERAGE } from "../data/regionalCoverage.js";
import { Regulators } from "./Regulators.js";

vi.mock("../api.js", async (original) => ({
  ...(await original<typeof import("../api.js")>()),
  fetchUnifiedStats: vi.fn(),
  fetchUnifiedOverview: vi.fn(),
}));

const overview = {
  metrics: { count: 779, total: 1_000_000, disclosedAmountCount: 3 },
  yearly: [{ year: 2024, count: 5 }, { year: 2025, count: 7 }],
  themes: [{ label: "AML", count: 12, amount: 5 }, { label: "MONETARY_PENALTY", count: 40, amount: 9 }],
  largestActions: [{ id: "a", canonical_case_id: "a", firm_individual: "Example Bank", amount_gbp: 900000, date_issued: "2025-02-01" }],
};

beforeEach(() => {
  vi.mocked(fetchUnifiedStats).mockResolvedValue({
    byRegulator: [
      { regulator: "TWFSC", count: 9000 }, { regulator: "TWFSC", count: "500" }, { regulator: "FCA", count: 779 },
    ],
  } as never);
  vi.mocked(fetchUnifiedOverview).mockReset().mockResolvedValue(overview as never);
});

const page = () => render(<MemoryRouter><Regulators /></MemoryRouter>);
const profileLinks = () => screen.getAllByRole("link", { hidden: true, name: /^Open the .+ profile$/ });

it("routes to annual reports or action lists and clears a regulator when changing country", () => {
  page();
  fireEvent.click(screen.getByRole("tab", { name: "Find by country and year" }));
  const finder = within(screen.getByRole("region", { name: "Find fines by country and year" }));
  const country = finder.getByLabelText("Country or territory");
  const regulator = finder.getByLabelText("Regulator");
  const year = finder.getByLabelText("Year");
  const actions = finder.getByRole("link", { name: "All enforcement actions" });
  fireEvent.change(country, { target: { value: "GB" } });
  fireEvent.change(regulator, { target: { value: "FCA" } });
  fireEvent.change(year, { target: { value: "2025" } });
  expect(finder.getByRole("link", { name: "View FCA fines and charts" })).toHaveAttribute("href", "/topics/fca-fines-2025");
  expect(actions).toHaveAttribute("href", "/regulators/fca/actions?year=2025");
  fireEvent.change(country, { target: { value: "IT" } });
  expect(regulator).toHaveValue("");
  expect(actions).toHaveAttribute("href", "/fines/actions?year=2025&country=IT");
  fireEvent.change(regulator, { target: { value: "BDI" } });
  expect(finder.getByRole("link", { name: "View annual summary" })).toHaveAttribute("href", "/regulators/bdi?year=2025");
  expect(actions).toHaveAttribute("href", "/regulators/bdi/actions?year=2025");
  expect(within(year).queryByRole("option", { name: "2013" })).toBeNull();
});

it("lists the planned regulators once, without showing collection diagnostics", () => {
  page();
  fireEvent.click(screen.getByRole("tab", { name: "Coverage and what is next" }));
  const upcoming = screen.getByRole("region", { name: "Coming next" });
  expect(within(upcoming).getAllByRole("listitem")).toHaveLength(UPCOMING_COVERAGE.length);
  expect(upcoming).toHaveTextContent("Mauritius");
  expect(upcoming).toHaveTextContent("CNBV (Mexico)");
  expect(screen.queryByText(/machine.readable|not machine.accessible|bot.protection/i)).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: /browse by country/i })).toHaveAttribute("href", "/countries");
  fireEvent.click(screen.getByRole("tab", { name: "Find by country and year" }));
  expect(screen.getByRole("link", { name: /FCA fines this year/i })).toHaveAttribute("href", `/topics/fca-fines-${new Date().getUTCFullYear()}`);
});

it("keeps a real link to every live regulator, even before Show all", () => {
  page();
  const hrefs = profileLinks().map((link) => link.getAttribute("href"));
  expect(hrefs.sort()).toEqual(LIVE_REGULATOR_NAV_ITEMS.map((item) => item.overviewPath).sort());
  fireEvent.click(screen.getByRole("button", { name: `Show all ${LIVE_REGULATOR_NAV_ITEMS.length}` }));
  expect(screen.getAllByRole("link", { name: /^Open the .+ profile$/ })).toHaveLength(LIVE_REGULATOR_NAV_ITEMS.length);
});

it("shows live totals, adds up a regulator saved under two names, and sorts by them", async () => {
  const { container } = page();
  await waitFor(() => expect(screen.getByText("9,500 actions")).toBeInTheDocument());
  const asia = [...container.querySelectorAll(".reg-directory__group")].find((group) => group.querySelector("h3")?.textContent?.startsWith("Asia"))!;
  expect(asia.querySelector(".reg-tile")?.textContent).toContain("9,500");
});

it("shows the chosen regulator's own figures and leaves notice types out of its subjects", async () => {
  page();
  expect(screen.getByRole("heading", { level: 2, name: "Financial Conduct Authority" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("tab", { name: "What FCA fines firms for" }));
  const subjects = within(await screen.findByRole("list", { name: "FCA actions by subject" }));
  expect(subjects.getByText("AML")).toBeInTheDocument();
  expect(subjects.queryByText(/monetary penalty/i)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("tab", { name: "Largest cases" }));
  expect(screen.getByRole("link", { name: /Example Bank/ })).toHaveAttribute("href", "/search?regulator=FCA&q=Example%20Bank");
});

it("finds a regulator by country with the keyboard", async () => {
  page();
  const box = screen.getByRole("combobox", { name: "Find a regulator or country" });
  fireEvent.change(box, { target: { value: "japan" } });
  fireEvent.keyDown(box, { key: "Enter" });
  await waitFor(() => expect(fetchUnifiedOverview).toHaveBeenLastCalledWith(expect.objectContaining({ regulator: expect.stringMatching(/SESC|JFSA|FSA/i) })));
});

it("still lists every regulator, and shows no zeros, when the figures cannot be loaded", async () => {
  vi.mocked(fetchUnifiedStats).mockRejectedValue(new Error("offline"));
  vi.mocked(fetchUnifiedOverview).mockRejectedValue(new Error("offline"));
  page();
  await waitFor(() => expect(screen.getAllByText("View records").length).toBeGreaterThan(50));
  expect(await screen.findByText("These figures are not available right now.")).toBeInTheDocument();
  expect(screen.queryByText(/^£0/)).not.toBeInTheDocument();
});

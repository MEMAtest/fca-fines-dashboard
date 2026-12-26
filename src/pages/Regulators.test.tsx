import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import { fetchUnifiedStats } from "../api.js";
import { UPCOMING_COVERAGE } from "../data/regionalCoverage.js";
import { Regulators } from "./Regulators.js";

vi.mock("../api.js", async (original) => ({
  ...(await original<typeof import("../api.js")>()),
  fetchUnifiedStats: vi.fn(),
}));

beforeEach(() => {
  vi.mocked(fetchUnifiedStats).mockResolvedValue({
    byRegulator: [
      { regulator: "TWFSC", count: 9000 }, { regulator: "TWFSC", count: "500" }, { regulator: "FCA", count: 779 },
    ],
  } as never);
});

it("routes to annual reports or action lists and clears a regulator when changing country", () => {
  render(<MemoryRouter><Regulators /></MemoryRouter>);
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
  render(<MemoryRouter><Regulators /></MemoryRouter>);
  const upcoming = screen.getByRole("region", { name: "Coming next" });
  expect(within(upcoming).getAllByRole("listitem")).toHaveLength(UPCOMING_COVERAGE.length);
  expect(upcoming).toHaveTextContent("Mauritius");
  expect(upcoming).toHaveTextContent("CNBV (Mexico)");
  expect(screen.queryByText(/machine.readable|not machine.accessible|bot.protection/i)).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: /FCA fines this year/i })).toHaveAttribute("href", `/topics/fca-fines-${new Date().getUTCFullYear()}`);
  expect(screen.getByRole("link", { name: /browse by country/i })).toHaveAttribute("href", "/countries");
});

it("shows live totals, adds up a regulator saved under two names, and sorts by them", async () => {
  const { container } = render(<MemoryRouter><Regulators /></MemoryRouter>);
  await waitFor(() => expect(screen.getByText("9,500")).toBeInTheDocument());
  const cards = [...container.querySelectorAll(".reg-grid__card")].map((card) => card.textContent ?? "");
  expect(cards.findIndex((text) => text.includes("9,500"))).toBeLessThan(cards.findIndex((text) => text.includes("779")));
});

it("still lists every regulator when the totals cannot be loaded", async () => {
  vi.mocked(fetchUnifiedStats).mockRejectedValue(new Error("offline"));
  render(<MemoryRouter><Regulators /></MemoryRouter>);
  await waitFor(() => expect(screen.getAllByText("View records").length).toBeGreaterThan(50));
});

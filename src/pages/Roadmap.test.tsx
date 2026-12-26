import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { expect, it, vi } from "vitest";
import { LIVE_REGULATOR_NAV_ITEMS } from "../data/regulatorCoverage.js";
import { Roadmap } from "./Roadmap.js";

vi.mock("../hooks/useSEO.js", () => ({ useSEO: vi.fn() }));

it("shows every live regulator as live and none of them as planned", () => {
  render(<MemoryRouter><Roadmap /></MemoryRouter>);
  const live = within(screen.getByTestId("roadmap-live"));
  const upcoming = screen.getByTestId("roadmap-upcoming");
  expect(live.getAllByRole("link")).toHaveLength(LIVE_REGULATOR_NAV_ITEMS.length);
  expect(live.getByRole("link", { name: /Banca d'Italia|Bank of Italy/i })).toHaveAttribute("href", "/regulators/bdi");
  expect(upcoming).toHaveTextContent("Italy");
  for (const item of LIVE_REGULATOR_NAV_ITEMS) expect(upcoming).not.toHaveTextContent(item.fullName);
});

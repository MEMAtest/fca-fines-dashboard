import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { expect, it } from "vitest";
import { Regulators } from "./Regulators.js";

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

it("lists the six upcoming areas without showing collection diagnostics", () => {
  render(<MemoryRouter><Regulators /></MemoryRouter>);
  const upcoming = screen.getByRole("region", { name: "Upcoming coverage" });
  expect(within(upcoming).getAllByRole("listitem")).toHaveLength(6);
  expect(upcoming).toHaveTextContent("FSC Mauritius");
  expect(upcoming).toHaveTextContent("CNBV — additional enforcement notices");
  expect(screen.queryByText(/machine.readable|not machine.accessible|bot.protection/i)).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: /FCA fines this year/i })).toHaveAttribute("href", `/topics/fca-fines-${new Date().getUTCFullYear()}`);
  expect(screen.getByRole("link", { name: /browse by country/i })).toHaveAttribute("href", "/countries");
});

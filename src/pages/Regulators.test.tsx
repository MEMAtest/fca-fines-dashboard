import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { expect, it } from "vitest";
import { Regulators } from "./Regulators.js";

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

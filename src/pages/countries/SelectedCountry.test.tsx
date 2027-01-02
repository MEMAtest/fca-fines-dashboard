import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { buildCountryIndex } from "../../data/countryView.js";
import { OPEN_RENEWALS } from "../../test/euRenewals.js";
import { RECORD_MOMENT } from "../../test/recordMoment.js";
import { SelectedCountry } from "./SelectedCountry.js";

vi.mock("../../hooks/useRegulatorFigures.js", () => ({ useRegulatorFigures: () => null }));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function show(iso2: string) {
  const entry = buildCountryIndex().find(item => item.country.iso2 === iso2)!;
  render(<MemoryRouter><SelectedCountry entry={entry} compared={false} onCompare={vi.fn()} /></MemoryRouter>);
}

it("shows the published rating and the retained checks without another rating", () => {
  show("CY");
  expect(screen.getByText("Lower risk")).toBeVisible();
  expect(screen.getByText(/Keep the existing checks/)).toBeVisible();
  expect(screen.queryByText(/Moderate risk/)).toBeNull();
});

// Burundi, DR Congo, Guinea, Niger and Sudan when this was written: each for as long as the record gives its old end date.
it.each(OPEN_RENEWALS.map(([iso2]) => iso2))("shows the decision and retained checks for %s", iso2 => {
  vi.useFakeTimers();
  vi.setSystemTime(RECORD_MOMENT);
  show(iso2);
  expect(screen.getByText(/extended the measures until .*2027.*screen named parties/)).toBeVisible();
  expect(screen.getByRole("link", { name: "Read the EU decision" })).toHaveAttribute("href", expect.stringContaining("https://eur-lex.europa.eu/eli/dec/"));
});

it("still asks for dates when a renewal was not yet reconciled", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-31T12:00:00Z"));
  show("BI");
  expect(screen.getByText(/Confirm the effective dates/)).toBeVisible();
});

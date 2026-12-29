import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";

const row = (regulator: string, count: number, total: number, maxFine: number) => ({ regulator, count, total, maxFine });
const rows = [
  row("SEBI", 400, 1_000_000, 474_700), row("SEBI", 52, 310_360, 90_000),
  row("CBN", 90, 0, 0), row("NGSEC", 41, 0, 0),
  row("SEC", 1822, 10_258_755_333, 865_800_000), row("FINRA", 20151, 29_700_000, 3_900_000),
];
let answer: () => Promise<unknown>;
vi.mock("../api.js", () => ({ fetchUnifiedStats: () => answer() }));

/** A fresh copy each time, because the figures are read once and kept. */
async function open(code: string) {
  vi.resetModules();
  const { CountryModal } = await import("./CountryModal.js");
  render(<MemoryRouter><CountryModal countryCode={code} onClose={() => {}} /></MemoryRouter>);
  return screen.findByRole("dialog");
}

beforeEach(() => { answer = async () => ({ byRegulator: rows }); });

it("counts live records, adding a regulator saved under two names", async () => {
  const dialog = await open("IN");
  expect(await within(dialog).findAllByText("452")).toHaveLength(3); // the top line, the chart and the detail
  expect(dialog).toHaveTextContent("1 regulator covered");
  expect(dialog).toHaveTextContent("£1.3m");
  expect(dialog).toHaveTextContent("£475k");
  expect(within(dialog).getByRole("link", { name: "View India data" })).toHaveAttribute("href", "/search?country=IN");
});

it("says when a regulator has no fine amounts instead of showing zero", async () => {
  const dialog = await open("NG");
  expect(await within(dialog).findByText("131")).toBeInTheDocument();
  expect(within(dialog).getAllByText("Fine amounts not supplied")).toHaveLength(2);
  expect(dialog).not.toHaveTextContent("£0");
});

it("shows one regulator at a time for a country with many, busiest first, and can show them all", async () => {
  const dialog = await open("US");
  const finra = await within(dialog).findByRole("button", { name: /FINRA/ });
  expect(finra).toHaveAttribute("aria-pressed", "true");
  const details = () => [...dialog.querySelectorAll(".country-ledger__details li")].map((item) => item.querySelector("b")!.textContent);
  expect(details()).toEqual(["FINRA"]);
  fireEvent.click(within(dialog).getByRole("button", { name: /^SEC/ }));
  expect(details()).toEqual(["SEC"]);
  fireEvent.click(within(dialog).getByRole("button", { name: "See all regulator details" }));
  expect(details()).toHaveLength(7);
  expect(dialog.querySelector(".rec-chart")).toBeNull();
  expect(within(dialog).getByRole("link", { name: "View US data" })).toHaveAttribute("href", "/search?country=US");
});

it("never shows an old or made-up count when the live figures fail", async () => {
  answer = async () => { throw new Error("down"); };
  const dialog = await open("IN");
  expect(await within(dialog).findByRole("status")).toHaveTextContent("can’t show the live figures");
  expect(dialog).not.toHaveTextContent(/records in dataset/);
  expect(within(dialog).getByRole("link", { name: /SEBI/ })).toHaveAttribute("href", "/regulators/sebi");
});

it("calls a country by its own name, not its financial centre's", async () => {
  expect(await open("AE")).toHaveTextContent("United Arab Emirates");
});

import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { expect, it, vi } from "vitest";
import { OffshoreCentres } from "./OffshoreCentres.js";

vi.mock("../../account/exportAccess.js", async () => {
  const { mintExportGrant } = await import("../../account/exportGrant.js");
  return { requireExportAccess: async () => mintExportGrant("printed page", "pdf") };
});

it("compares selected centres, distinguishes tax commitments and preserves print scope", async () => {
  const print = vi.spyOn(window, "print").mockImplementation(() => {});
  render(<MemoryRouter initialEntries={["/countries?view=offshore&base=PA"]}><OffshoreCentres /></MemoryRouter>);
  const cards = () => screen.getAllByRole("article");
  expect(cards()).toHaveLength(8);
  expect(within(cards()[0]).getByText(/Annex II/)).toBeTruthy();
  expect(screen.getByText(/9 Oct 2026/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", {name:"British Virgin Islands"}));
  fireEvent.click(screen.getByRole("button", {name:"Cayman Islands"}));
  expect(cards()).toHaveLength(3);
  fireEvent.click(screen.getByText(/Search publications across these 3/));
  fireEvent.change(screen.getByLabelText("Register year"), {target:{value:"2026"}});
  expect(screen.getByText("Panama · 3 matches")).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Search publications"),{target:{value:"Unibank"}});
  expect(screen.getByText("Panama · 1 match")).toBeTruthy();
  fireEvent.click(screen.getByRole("button",{name:"View Panama publications"}));
  expect(screen.getByText(/UNIBANK/i).getAttribute("href")).toMatch(/^https:\/\//);
  fireEvent.click(screen.getByText("Clear search"));
  expect(screen.getAllByText("Annex II · Commitments pending")).toHaveLength(2);
  expect(screen.getAllByRole("link",{name:"Build decision pack"})[0].getAttribute("href")).toBe("/countries/panama/decision-pack");
  fireEvent.change(screen.getByLabelText("Sort other centres"), {target:{value:"score"}});
  expect(cards()[0].textContent).toContain("Panama");
  fireEvent.click(screen.getByText("Print / save PDF"));
  await vi.waitFor(() => expect(print).toHaveBeenCalledOnce());
  print.mockRestore();
  fireEvent.change(screen.getByLabelText("Compare with"), {target:{value:"BM"}});
  expect(cards()).toHaveLength(8);
  expect(cards()[0].textContent).toContain("Bermuda");
});

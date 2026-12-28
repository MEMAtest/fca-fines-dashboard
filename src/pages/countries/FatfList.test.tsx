import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FATF_STATUS } from "../../data/fatfStatus.js";
import { FatfList } from "./FatfList.js";

const countries = () => screen.getAllByRole("listitem").filter((item) => item.closest(".fl-list")).map((item) => item.querySelector("strong")!.textContent);

describe("FATF list page", () => {
  beforeEach(() => { render(<MemoryRouter><FatfList /></MemoryRouter>); });
  afterEach(cleanup);

  it("shows every listed country, on the right list", () => {
    expect(countries()).toHaveLength(FATF_STATUS.length);
    const black = screen.getByRole("region", { name: /Black list/ });
    expect(within(black).getAllByRole("link").map((link) => link.getAttribute("href")).sort())
      .toEqual(["/countries/iran", "/countries/myanmar", "/countries/north-korea"]);
  });

  it("narrows by region and by name", () => {
    const africa = screen.getByRole("button", { name: /Africa/ });
    fireEvent.click(africa);
    expect(countries()).toHaveLength(Number(within(africa).getByText(/^\d+$/).textContent));
    fireEvent.change(screen.getByLabelText("Search listed countries"), { target: { value: "ken" } });
    expect(countries()).toEqual(["Kenya"]);
  });

  it("does not call a country safe when nothing matches", () => {
    fireEvent.change(screen.getByLabelText("Search listed countries"), { target: { value: "zzz" } });
    expect(screen.getByRole("status").textContent).toContain("No listed country matches");
  });

  it("keeps the history of each meeting", () => {
    const history = screen.getByRole("region", { name: "What changed at each meeting" });
    expect(history.textContent).toContain("Burkina Faso");
    expect(within(history).getByRole("link", { name: "Monaco" }).getAttribute("href")).toBe("/countries/monaco");
  });
});

import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { CustomerCheck } from "./CustomerCheck.js";

afterEach(cleanup);
const open = () => render(<MemoryRouter><CustomerCheck /></MemoryRouter>);
const country = (index: number) => screen.getByLabelText(`Link ${index}: country`);

/** The example's own rating moves with the country scores, so any level counts as a result. */
const RATING = /^(Low|Moderate|High|Very high) risk$/;

describe("customer check page", () => {
  it("asks for a country, then explains the result", () => {
    open();
    fireEvent.click(screen.getByRole("button", { name: "Check this customer" }));
    expect(screen.getByRole("alert").textContent).toBe("Choose at least one country.");
    fireEvent.change(country(1), { target: { value: "GB" } });
    fireEvent.change(country(3), { target: { value: "RU" } });
    fireEvent.click(screen.getByRole("button", { name: "Check this customer" }));
    const result = within(screen.getByRole("region", { name: "Result" }));
    expect(result.getByRole("heading", { name: "Very high risk" })).toBeTruthy();
    expect(result.getByText("A person should review this customer before you go ahead.")).toBeTruthy();
    expect(result.getByRole("link", { name: "Russia" }).getAttribute("href")).toBe("/countries/russia");
    expect(result.getByText(/does not screen people or companies/)).toBeTruthy();
  });

  it("clears a result as soon as the countries change", () => {
    open();
    fireEvent.click(screen.getByRole("button", { name: "Try an example" }));
    expect(screen.getByRole("heading", { name: RATING })).toBeTruthy();
    fireEvent.change(country(3), { target: { value: "FR" } });
    expect(screen.queryByRole("heading", { name: RATING })).toBeNull();
    expect(screen.getByRole("heading", { name: "Your result" })).toBeTruthy();
  });

  it("loads nothing that gives away the chosen countries", () => {
    open();
    fireEvent.click(screen.getByRole("button", { name: "Try an example" }));
    expect(document.querySelectorAll("img")).toHaveLength(0);
  });

  it("is still there after opening a country report and going back, until you start again", () => {
    open();
    fireEvent.click(screen.getByRole("button", { name: "Try an example" }));
    cleanup();
    open();
    expect(screen.getByRole("heading", { name: RATING })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Start again" }));
    expect((country(1) as HTMLSelectElement).value).toBe("");
  });

  it("moves the keyboard to the next row when one is removed", async () => {
    open();
    fireEvent.click(screen.getByRole("button", { name: "Remove link 2" }));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText("Link 2: what it is")));
  });
});

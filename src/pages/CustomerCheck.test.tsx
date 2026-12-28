import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { CustomerCheck } from "./CustomerCheck.js";

afterEach(cleanup);
const open = () => render(<MemoryRouter><CustomerCheck /></MemoryRouter>);
const country = (index: number) => screen.getByLabelText(`Link ${index}: country`);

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
    expect(screen.getByRole("heading", { name: "High risk" })).toBeTruthy();
    fireEvent.change(country(3), { target: { value: "FR" } });
    expect(screen.queryByRole("heading", { name: "High risk" })).toBeNull();
    expect(screen.getByRole("heading", { name: "Your result" })).toBeTruthy();
  });
});

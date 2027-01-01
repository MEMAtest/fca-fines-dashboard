import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { expect, it } from "vitest";
import { CountryMethodology } from "./CountryMethodology.js";

it("explains the full rating, provisional exception and independent checks", () => {
  const { container } = render(<MemoryRouter><CountryMethodology /></MemoryRouter>);
  expect(screen.getByText("Methodology 4.3.0 · 2 January 2027")).toBeVisible();
  for (const label of ["AML/CFT effectiveness · 35%", "Technical compliance · 30%", "Governance and institutions · 25%", "Political stability · 10%"]) {
    expect(screen.getByText(label)).toBeVisible();
  }
  expect(container.textContent).toContain("Lower 0–3.7, Moderate 3.8–4.9");
  expect(container.textContent).toContain("A provisional score of 3.7 or less stays Moderate");
  expect(container.textContent).toContain("A lower score alone never reduces checks.");
});

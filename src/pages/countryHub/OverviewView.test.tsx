import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { getCountryBySlug } from "../../data/countries.js";
import { buildCountryView } from "../../data/countryView.js";
import { buildHubModel, type HubModel } from "./model.js";
import { OverviewView } from "./OverviewView.js";

vi.mock("./CountrySketch.js", () => ({ default: () => <span data-testid="sketch" /> }));

describe("OverviewView expandable rating rows", () => {
  it("renders all four Seychelles rating rows collapsed by default and opens detailed explanations on click", () => {
    const country = getCountryBySlug("seychelles")!;
    const view = buildCountryView(country);
    const m: HubModel = { ...buildHubModel(country, view, "seychelles", []), country, view, slug: "seychelles" };
    const go = vi.fn();
    const open = vi.fn();

    const { container } = render(<OverviewView m={m} go={go} open={open} />);

    const detailsList = Array.from(container.querySelectorAll("details.cv-pillar-details"));
    expect(detailsList).toHaveLength(4);

    // Default state: all collapsed (no short preview cluttering closed rows)
    for (const d of detailsList) {
      expect(d.hasAttribute("open")).toBe(false);
      const button = d.querySelector("button")!;
      const pillar = d.querySelector(".cv-pillar-label > span")!.firstChild!.textContent!.trim();
      expect(button.getAttribute("aria-label")).toBe(`${button.textContent!.trim()} for ${pillar}`);
    }

    // Open AML/CFT effectiveness and Technical compliance simultaneously to compare
    const effDetails = container.querySelector('details[data-pillar="effectiveness"]') as HTMLDetailsElement;
    const techDetails = container.querySelector('details[data-pillar="safeguards"]') as HTMLDetailsElement;

    fireEvent.click(effDetails.querySelector("summary")!);
    effDetails.open = true;
    fireEvent.click(techDetails.querySelector("summary")!);
    techDetails.open = true;

    expect(effDetails.open).toBe(true);
    expect(techDetails.open).toBe(true);
    expect(effDetails.textContent).toContain("Seychelles scored Low on 10 of 11 FATF real-world effectiveness tests");
    expect(effDetails.textContent).toContain("What this means:");
    expect(techDetails.textContent).toContain("Terrorism sanctions (R6)");
    expect(techDetails.textContent).toContain("Proliferation sanctions (R7)");

    // Deep-link button opens the full underlying assessment modal for that pillar
    fireEvent.click(screen.getByRole("button", { name: /View all 11 outcomes/i }));
    expect(open).toHaveBeenCalledWith({ kind: "assessment", pillar: "effectiveness" });
  });
});

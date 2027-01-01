import { fireEvent, render } from "@testing-library/react";
import { expect, it } from "vitest";
import { getCountryBySlug } from "../../data/countries.js";
import { buildCountryView } from "../../data/countryView.js";
import { buildHubModel, type HubModel } from "./model.js";
import { useChecklist } from "./useChecklist.js";
import { usePrintReport } from "./usePrintReport.js";

function profile(slug: string): HubModel {
  const country = getCountryBySlug(slug)!;
  const view = buildCountryView(country);
  return { ...buildHubModel(country, view, slug, []), country, view, slug };
}

function Printable({ model }: { model: HubModel }) {
  const Report = usePrintReport();
  const list = useChecklist(""); // Blank local work; no account request.
  return Report && <Report m={model} list={list} />;
}

it("has the complete country report ready inside the first native print event and on repeat", () => {
  const cyprus = profile("cyprus");
  const { container, rerender } = render(<Printable model={cyprus} />);
  const reports = () => container.querySelectorAll("article.pr");

  function print(model: HubModel) {
    expect(reports()).toHaveLength(0);
    // Read synchronously, as the shared print listener does. Checking the DOM
    // after fireEvent returns would miss a late React commit.
    let paper = "";
    window.addEventListener("beforeprint", () => {
      paper = reports()[0]?.textContent ?? "";
    }, { once: true });
    fireEvent(window, new Event("beforeprint"));
    expect(reports()).toHaveLength(1);
    expect(reports()[0].getAttribute("aria-label")).toBe("Country risk report: " + model.country.name);
    expect(paper).toContain(model.publishedScore!.toFixed(1) + " out of 10");
    expect(paper).toContain("Method " + model.riskV3.methodologyVersion);
    expect(paper).toContain(model.decision.treatmentHeadline);
    expect(paper).toContain("Checks to make when taking on a customer");
    expect(paper).toContain("Sources");
    fireEvent(window, new Event("afterprint"));
    expect(reports()).toHaveLength(0);
  }

  print(cyprus);
  const nigeria = profile("nigeria");
  rerender(<Printable model={nigeria} />);
  print(nigeria);
});

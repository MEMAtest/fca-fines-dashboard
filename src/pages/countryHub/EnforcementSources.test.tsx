import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { expect, it } from "vitest";
import { getCountryBySlug } from "../../data/countries.js";
import { EnforcementSources } from "./EnforcementSources.js";

function page(slug: string) {
  const iso2 = getCountryBySlug(slug)!.iso2;
  return renderToStaticMarkup(<MemoryRouter><EnforcementSources iso2={iso2} /></MemoryRouter>);
}

it.each([
  ["panama", "www.superbancos.gob.pa/sanciones"],
  ["bahamas", "scb.gov.bs/enforcement/settlements/"],
  ["british-virgin-islands", "www.bvifsc.vg/alerts/enforcement-actions"],
  ["mauritius", "www.fscmauritius.org/enforcement/enforcement-actions"],
  ["seychelles", "fsaseychelles.sc/media-corner/regulatory-updates"],
  ["belize", "www.belizefsc.org.bz/suspension-revocation-notice/"],
  ["bermuda", "www.bma.bm/enforcement-action"],
  ["cayman-islands", "www.cima.ky/administrative-fines"],
])("links %s to its own authority", (slug, path) => {
  const html = page(slug);
  expect(html).toContain('href="https://' + path + '"');
  expect(html.includes('href="/regulators/')).toBe(slug === "cayman-islands");
});

it("preserves Panama’s disclosure threshold and finality", () => {
  expect(page("panama")).toContain("above B/.5,000");
});

it("does not change unrelated country reports", () => {
  expect(page("france")).toBe("");
});

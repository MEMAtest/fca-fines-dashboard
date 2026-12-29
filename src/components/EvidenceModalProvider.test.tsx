import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { buildEvidenceCase, type EvidenceCase } from "../utils/evidenceCase.js";
import { EvidenceModalProvider, useEvidenceModal } from "./EvidenceModalProvider.js";

vi.mock("../utils/analytics.js", () => ({ trackEvent: vi.fn() }));

const verifiedEvidence: EvidenceCase = {
  id: "fca-alpha",
  entity: "Alpha Bank plc",
  regulator: "FCA",
  regulatorFullName: "Financial Conduct Authority",
  country: "United Kingdom",
  dateIssued: "2025-04-12",
  amount: 12_000_000,
  currency: "GBP",
  breachType: "Financial crime",
  categories: ["AML", "Systems and controls"],
  summary: "The FCA identified weaknesses in financial crime controls.",
  sourceStatus: "verified_detail",
  sourceLabel: "View notice",
  directSourceUrl: "https://www.fca.org.uk/news/news-stories/alpha-bank",
  listingSourceUrl: null,
  surface: "uk_enforcement",
};

function OpenEvidence({ evidence = verifiedEvidence }: { evidence?: EvidenceCase }) {
  const { openEvidence } = useEvidenceModal();
  return (
    <button type="button" onClick={() => openEvidence(evidence)}>
      Open Alpha evidence
    </button>
  );
}

function renderEvidence(evidence = verifiedEvidence) {
  return render(
    <EvidenceModalProvider>
      <OpenEvidence evidence={evidence} />
    </EvidenceModalProvider>,
  );
}

describe("EvidenceModalProvider", () => {
  it("shows English and original wording without turning an unknown fine into a non-financial action", () => {
    const evidence: EvidenceCase = {...verifiedEvidence, regulator:"BaFin", amount:null, penaltyStatus:"unknown",
      summary:"Die Volksbank BRAWO eG mit Sitz in Wolfsburg muss sicherstellen, dass die Geschäftsorganisation ordnungsgemäß ist. Das hat die Finanzaufsicht Bafin angeordnet."};
    render(<EvidenceModalProvider><OpenEvidence evidence={evidence}/></EvidenceModalProvider>);
    fireEvent.click(screen.getByText("Open Alpha evidence"));
    expect(screen.getByText("Fine details unavailable")).toBeVisible();
    expect(screen.getByText(/BaFin ordered Volksbank/)).toBeVisible();
    fireEvent.click(screen.getByText("View original text"));
    expect(screen.getByText(/Die Volksbank BRAWO/)).toBeVisible();
  });

  it("keeps the case in RegActions until the official source is explicitly selected", () => {
    const initialUrl = window.location.href;
    renderEvidence();

    fireEvent.click(screen.getByRole("button", { name: "Open Alpha evidence" }));

    expect(screen.getByRole("dialog", { name: "Alpha Bank plc" })).toBeInTheDocument();
    expect(screen.getByText("Official regulator notice")).toBeInTheDocument();
    expect(screen.getByText("£12,000,000")).toBeInTheDocument();
    expect(window.location.href).toBe(initialUrl);
    expect(screen.getByRole("link", { name: /Open official source/i })).toHaveAttribute(
      "href",
      verifiedEvidence.directSourceUrl,
    );
    expect(screen.getByRole("link", { name: /Open official source/i })).toHaveAttribute("target", "_blank");
    expect(screen.getByRole("link", { name: /Open official source/i })).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("offers our case study on the case it is about, and on no other", () => {
    const monzo = { ...verifiedEvidence, entity: "Monzo Bank Limited", dateIssued: "2025-07-08" };
    const { unmount } = renderEvidence(monzo);
    fireEvent.click(screen.getByText("Open Alpha evidence"));
    expect(screen.getByRole("link", { name: /Read our case study/ })).toHaveAttribute("href", "/blog/monzo-fca-fine-financial-crime-controls-case-study");
    unmount();
    renderEvidence();
    fireEvent.click(screen.getByText("Open Alpha evidence"));
    expect(screen.queryByRole("link", { name: /Read our case study/ })).toBeNull();
  });

  it("fails closed when no reliable official source is available", () => {
    renderEvidence({
      ...verifiedEvidence,
      sourceStatus: "missing",
      directSourceUrl: null,
      listingSourceUrl: null,
    });

    fireEvent.click(screen.getByRole("button", { name: "Open Alpha evidence" }));

    expect(screen.getByText("No official link yet")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Open official source/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Copy source link/i })).not.toBeInTheDocument();
  });

  it("labels listing-only evidence honestly", () => {
    renderEvidence({
      ...verifiedEvidence,
      sourceStatus: "listing_only",
      directSourceUrl: null,
      listingSourceUrl: "https://www.fca.org.uk/news/search-results?category=news%20stories",
    });

    fireEvent.click(screen.getByRole("button", { name: "Open Alpha evidence" }));

    expect(screen.getByText("Regulator’s list of notices")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Open regulator source list/i })).toHaveAttribute(
      "href",
      "https://www.fca.org.uk/news/search-results?category=news%20stories",
    );
  });

  it("does not render a full notice narrative as a breach-theme badge", () => {
    const narrative = "Breach of paragraph 7.21 of the Guidelines on Technology Risk Management; failure to implement effective measures and procedures across the complete control framework.";
    renderEvidence({
      ...verifiedEvidence,
      breachType: narrative,
      categories: ["SUPERVISORY_SANCTION"],
    });

    fireEvent.click(screen.getByRole("button", { name: "Open Alpha evidence" }));

    expect(screen.queryByText(narrative)).not.toBeInTheDocument();
    expect(screen.getByLabelText("Breach themes")).toHaveTextContent("Supervisory Sanction");
  });

  it("keeps control passages and raw provenance behind an accessible disclosure", () => {
    const passage = "The firm did not maintain adequate cash monitoring controls across its high-risk customer portfolio.";
    renderEvidence({
      ...verifiedEvidence,
      controlMatches: [{
        code: "AML_CASH_CONTROLS",
        label: "AML cash controls",
        basis: "official_passage",
        passage,
        sourceUrl: "https://www.fca.org.uk/example/notice",
        contentHash: `sha256:${"b".repeat(64)}`,
        locator: "paragraph 27",
        respondent: "Alpha Bank plc",
        attributionMethod: "named respondent",
        date: "2025-05-01T00:00:00.000Z",
      }],
    });
    fireEvent.click(screen.getByRole("button", { name: "Open Alpha evidence" }));

    expect(screen.getAllByText(/AML cash controls, in the official notice/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(passage)).toHaveLength(1);
    const disclosure = screen.getByText("Why this matched:");
    expect(disclosure.closest("details")).not.toHaveAttribute("open");
    fireEvent.click(disclosure);
    expect(screen.getByRole("link", { name: /Open source document/i })).toHaveAttribute("href", "https://www.fca.org.uk/example/notice");
  });

  it("sends the reader to the regulator's list when the notice's own page has gone", () => {
    const evidence = buildEvidenceCase({
      entity: "Alpha", regulator: "AMF", dateIssued: "2025-05-01", amount: 1,
      detail_url: "https://www.amf-france.org/en/gone", source_url: "https://www.amf-france.org/en/gone",
      source_link_status: "official_unverified", sourceHttpStatus: 404,
    }, "enforcement_search");
    expect(evidence.directSourceUrl).toBeNull();
    expect(evidence.listingSourceUrl).toMatch(/^https:\/\/www\.amf-france\.org\//);
    expect(evidence.listingSourceUrl).not.toBe("https://www.amf-france.org/en/gone");
    renderEvidence(evidence);
    fireEvent.click(screen.getByRole("button", { name: "Open Alpha evidence" }));
    expect(screen.getByText("The regulator has moved or removed this page")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Open regulator source list/ })).toHaveAttribute("href", evidence.listingSourceUrl);
  });

  it("closes with Escape and restores focus to the trigger", async () => {
    renderEvidence();
    const trigger = screen.getByRole("button", { name: "Open Alpha evidence" });
    trigger.focus();
    fireEvent.click(trigger);
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    fireEvent.keyDown(document, { key: "Escape" });

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await waitFor(() => expect(trigger).toHaveFocus());
  });
});

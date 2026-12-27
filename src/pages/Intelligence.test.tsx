import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Intelligence } from "./Intelligence.js";

const fetchEnforcementBriefing = vi.fn();
const fetchAgenticWorkbench = vi.fn();
vi.mock("../api.js", () => ({
  fetchEnforcementBriefing: (...args: unknown[]) => fetchEnforcementBriefing(...args),
  fetchAgenticWorkbench: (...args: unknown[]) => fetchAgenticWorkbench(...args),
}));
vi.mock("../components/EvidenceModalProvider.js", () => ({ useEvidenceModal: () => ({ openEvidence: vi.fn() }) }));
vi.mock("../hooks/useSEO.js", () => ({ useSEO: vi.fn() }));

const briefing = (matched: number) => ({
  success: true,
  generatedAt: "2026-12-27T10:00:00Z",
  fallbackUsed: true,
  cached: false,
  evidenceHash: "abc",
  model: "none",
  briefing: {
    executiveSummary: "Summary of the cases.",
    keyThemes: [{ title: "Money laundering controls", narrative: "Checks were weak.", implication: "Test yours.", evidenceIds: ["E1"] }],
    notablePrecedents: [],
    mlroWatchPoints: ["Review alerts."],
    confidence: "medium",
    limitations: [],
    disclaimer: "Not legal advice.",
  },
  stats: { totalActions: matched, sampledTotalAmount: 0, totalAmount: 0, topCategories: [] },
  datasetSummary: {
    taxonomy: { name: "Taxonomy" }, scopeLabel: "FCA", filtersApplied: [], matchedActions: matched, sampledActions: matched,
    evidenceActions: matched, topThemes: [], topFirms: [], modelInput: { sentToModel: false, evidenceRowsSent: 0 },
  },
  citations: [{ id: "E1", actionId: "a1", firm: "Firm One", regulator: "FCA", dateIssued: "2026-03-01", title: "Case", url: null }],
  filters: { currency: "GBP" },
});

const show = () => render(<MemoryRouter><Intelligence /></MemoryRouter>);
const press = (name: RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const currentStep = () => within(screen.getByRole("list", { name: "Your progress" })).getAllByRole("listitem").find((item) => item.getAttribute("aria-current") === "step");

afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("Enforcement Briefing", () => {
  it("starts on step 1 with a ready choice and nothing asked of the server", () => {
    show();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Enforcement Briefing");
    expect(currentStep()).toHaveTextContent("Choose cases");
    expect(screen.getByRole("button", { name: /FCA, this year/ })).toHaveAttribute("aria-pressed", "true");
    expect(fetchEnforcementBriefing).not.toHaveBeenCalled();
  });

  it("moves to the briefing, ranks the stories and summarises the choices", async () => {
    fetchEnforcementBriefing.mockResolvedValue(briefing(12));
    show();
    press(/AML failings/);
    press(/Get my briefing/);
    expect(await screen.findByText("Summary of the cases.")).toBeInTheDocument();
    expect(fetchEnforcementBriefing).toHaveBeenCalledWith(expect.objectContaining({ regulator: "FCA", query: "AML, transaction monitoring", limit: 45 }));
    expect(currentStep()).toHaveTextContent("Read your briefing");
    expect(screen.getByRole("heading", { name: "Read your briefing" })).toHaveFocus();
    expect(screen.getByText("Start here")).toBeInTheDocument();
    expect(screen.getByText(/"AML, transaction monitoring"/)).toBeInTheDocument();
    // No money in the sample is not the same as zero.
    expect(screen.getByText("Non-monetary")).toBeInTheDocument();
    press(/^Change$/);
    expect(currentStep()).toHaveTextContent("Choose cases");
  });

  it("says when nothing matched and offers a way back", async () => {
    fetchEnforcementBriefing.mockResolvedValue(briefing(0));
    show();
    press(/Get my briefing/);
    expect(await screen.findByText("No cases matched.")).toBeInTheDocument();
    press(/Change my choices/);
    expect(currentStep()).toHaveTextContent("Choose cases");
  });

  it("keeps the choices and explains when the request fails", async () => {
    fetchEnforcementBriefing.mockRejectedValue(new Error("AI is not configured"));
    show();
    press(/Get my briefing/);
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("We could not prepare your briefing.");
    expect(alert).toHaveTextContent("AI is not configured");
    expect(currentStep()).toHaveTextContent("Choose cases");
  });

  it("can still check a firm without a briefing first", () => {
    show();
    press(/Go straight to the firm check/);
    expect(currentStep()).toHaveTextContent("Check your firm");
    expect(screen.getByRole("button", { name: /Analyse firm impact/ })).toBeEnabled();
  });
});

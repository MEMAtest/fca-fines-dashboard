import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BlogPost } from "./BlogPost.js";

vi.mock("../hooks/useSEO.js", () => ({
  useSEO: vi.fn(),
  injectStructuredData: vi.fn(() => () => undefined),
}));

function open(slug: string) {
  return render(
    <MemoryRouter initialEntries={[`/blog/${slug}`]}>
      <Routes><Route path="/blog/:slug" element={<BlogPost />} /></Routes>
    </MemoryRouter>,
  );
}

const PARTS = ["Executive takeaway", "The evidence", "Why it matters", "What to consider", "Explore further"];

describe("Research article page", () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => void store.set(key, value), removeItem: (key: string) => void store.delete(key), clear: () => store.clear() });
  });

  it("shows the five parts, with links to each", () => {
    open("fca-fines-november-2026");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("FCA Fines November 2026");
    const contents = within(screen.getByRole("navigation", { name: "In this article" }));
    for (const part of PARTS) expect(contents.getByRole("link", { name: part })).toBeInTheDocument();
    expect(screen.getAllByText("See the figures").length).toBeGreaterThanOrEqual(3);
  });

  it("keeps the first publication date and the official sources of a revised article", () => {
    open("cyber-operational-resilience-enforcement");
    expect(screen.getByRole("heading", { level: 1, name: "Cyber incident lessons from Equiniti and ICE" })).toBeInTheDocument();
    expect(screen.getByText("16 September 2026")).toHaveAttribute("datetime", "2026-09-16");
    const sources = screen.getAllByRole("link").map((link) => link.getAttribute("href"));
    expect(sources).toContain("https://www.sec.gov/newsroom/press-releases/2024-101");
    expect(sources).toContain("https://www.sec.gov/newsroom/press-releases/2024-63");
  });

  it("puts a regulator guide in the same layout, with its sources and questions", () => {
    open("bafin-fines-enforcement-guide");
    for (const part of PARTS) expect(screen.getAllByText(part).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("link").some((link) => link.getAttribute("href") === "/regulators/bafin")).toBe(true);
    expect(screen.getByRole("link", { name: /BaFin Annual Report 2024/i })).toHaveAttribute("href", expect.stringContaining("bafin.de"));
    expect(screen.getByText(/Why does BaFin matter if a firm mainly benchmarks against the FCA\?/i)).toBeInTheDocument();
  });

  it("shows the control journey and timeline of a case study", () => {
    open("monzo-fca-fine-financial-crime-controls-case-study");
    expect(screen.getByRole("heading", { name: "Where the controls failed" })).toBeInTheDocument();
    expect(screen.getAllByText("Gap found").length).toBeGreaterThan(0);
    expect(screen.getByRole("heading", { name: "How the case unfolded" })).toBeInTheDocument();
  });

  it("remembers saved articles and ticked checks on this device", () => {
    const first = open("fca-fines-november-2026");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    fireEvent.click(screen.getAllByRole("checkbox")[0]);
    first.unmount();
    open("fca-fines-november-2026");
    expect(screen.getByRole("button", { name: "Saved" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getAllByRole("checkbox")[0]).toBeChecked();
  });

  it("says so when the address is wrong", () => {
    open("no-such-article");
    expect(screen.getByRole("heading", { level: 1, name: "Article not found" })).toBeInTheDocument();
  });
});

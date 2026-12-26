import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { Developers } from "./Developers.js";

vi.mock("../hooks/useSEO.js", () => ({ useSEO: vi.fn() }));

describe("Developers", () => {
  it("presents registered, measured API access instead of anonymous keyless access", () => {
    render(<MemoryRouter><Developers /></MemoryRouter>);

    expect(screen.getByRole("heading", { name: "RegActions Data API" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Register once, then use the full API" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Tell RegActions who will use the API" })).toBeInTheDocument();
    expect(screen.getByText(/60 requests per minute/i)).toBeInTheDocument();
    expect(screen.getByText(/every accepted external request is associated with the issued key and organisation/i)).toBeInTheDocument();
    expect(screen.queryByText(/keyless/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/no registration/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Veravant/i)).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /start with the api/i })).toHaveAttribute("href", "#quickstart");
    expect(screen.getByRole("link", { name: /discuss a data licence/i })).toHaveAttribute("href", "#access");
    const audience = screen.getByLabelText("Who will see the data?");
    expect(audience).toBeRequired();
    fireEvent.change(audience, { target: { value: "Our customers or partners" } });
    expect(screen.getByText(/what customers will see/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /email the regactions team/i })).toHaveAttribute("href", expect.stringContaining("mailto:contact@memaconsultants.com"));
    fireEvent.change(audience, { target: { value: "Our internal team only" } });
    expect(screen.queryByText(/what customers will see/i)).not.toBeInTheDocument();
  });

  it("goes to the section named in the link, such as the licence form", async () => {
    const seen: string[] = [];
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (this: Element) { seen.push(this.id); };
    try {
      render(<MemoryRouter initialEntries={["/developers#access"]}><Developers /></MemoryRouter>);
      await waitFor(() => expect(seen).toEqual(["access"]));
    } finally {
      Element.prototype.scrollIntoView = original;
    }
  });
});

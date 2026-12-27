import { readFileSync } from "node:fs";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { Terms } from "./Terms.js";

vi.mock("../hooks/useSEO.js", () => ({ useSEO: vi.fn() }));

describe("Terms of use", () => {
  it("says what is free, what needs a licence and how long the free API month is", () => {
    render(<MemoryRouter><Terms /></MemoryRouter>);
    expect(screen.getByRole("heading", { name: "Terms of use" })).toBeInTheDocument();
    expect(screen.getByText(/cannot use it in a product or service for customers/i)).toBeInTheDocument();
    expect(screen.getByText(/one month free/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /ask for a licence/i })).toHaveAttribute("href", "/developers#access");
  });

  it("has no six-month free offer left on the public pages", () => {
    for (const file of ["src/pages/Developers.tsx", "src/pages/Features.tsx", "scripts/prerender-seo.ts", "public/llms.txt"]) {
      expect(readFileSync(file, "utf8")).not.toMatch(/free for six months|six[- ]month tier|for six months/i);
    }
  });
});

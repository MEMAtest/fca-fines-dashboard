import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { expect, it, vi } from "vitest";
import { Features } from "./Features.js";

vi.mock("../hooks/useSEO.js", () => ({ useSEO: vi.fn() }));

it("only describes features that exist, and links to each one", () => {
  const { container } = render(<MemoryRouter><Features /></MemoryRouter>);
  expect(container.textContent).not.toMatch(/widget|instantly|scheduled export|custom branding|customiz|analyze/i);
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: /Search actions/ })).toHaveAttribute("href", "/search");
  expect(screen.getByRole("link", { name: "Build a board pack" })).toHaveAttribute("href", "/board-pack");
});

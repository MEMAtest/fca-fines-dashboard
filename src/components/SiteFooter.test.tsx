import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SiteFooter } from "./SiteFooter.js";

const screenIs = (phone: boolean) =>
  vi.stubGlobal("matchMedia", (media: string) => ({ media, matches: phone, addEventListener() {}, removeEventListener() {} }));
const show = () => render(<MemoryRouter><SiteFooter /></MemoryRouter>);

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("the footer", () => {
  it("shows plain headings and every link on a wide screen", () => {
    screenIs(false);
    show();
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByRole("link", { name: "Country risk reports" })).toBeTruthy();
    expect(document.querySelectorAll(".site-footer__col a")).toHaveLength(37);
  });

  it("folds each group behind its heading on a phone and keeps every link on the page", () => {
    screenIs(true);
    show();
    const explore = screen.getByRole("button", { name: "Explore" });
    expect(explore.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(explore);
    expect(explore.getAttribute("aria-expanded")).toBe("true");
    expect(explore.closest("nav")?.hasAttribute("data-open")).toBe(true);
    expect(document.getElementById(explore.getAttribute("aria-controls")!)?.querySelectorAll("a")).toHaveLength(5);
    expect(document.querySelectorAll(".site-footer__col a")).toHaveLength(37);
  });
});

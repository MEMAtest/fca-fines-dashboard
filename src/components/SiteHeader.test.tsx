import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { SiteHeader } from "./SiteHeader.js";

describe("SiteHeader research navigation", () => {
  it("folds topics into Research and provides a Research breadcrumb", () => {
    render(<MemoryRouter initialEntries={["/topics"]}><SiteHeader /></MemoryRouter>);

    const mainNavigation = screen.getByRole("navigation", { name: "Main navigation" });
    expect(within(mainNavigation).queryByRole("link", { name: "Insights" })).not.toBeInTheDocument();
    expect(within(mainNavigation).getByRole("link", { name: "Research" })).toHaveClass("site-header__link--active");

    const breadcrumbResearch = screen
      .getAllByRole("link", { name: "Research" })
      .find((link) => link.closest(".site-header__breadcrumbs"));
    expect(breadcrumbResearch).toHaveAttribute("href", "/blog");
    expect(screen.getByText("Topics", { selector: ".site-header__crumb-current" })).toBeInTheDocument();
  });

  it("does not link the page trail to addresses that have no page", () => {
    for (const path of ["/methodology/enforcement", "/guide/fca-enforcement", "/countries/compare/uk-vs-france"]) {
      const { unmount } = render(<MemoryRouter initialEntries={[path]}><SiteHeader /></MemoryRouter>);
      const trail = [...document.querySelectorAll(".site-header__breadcrumbs a")].map((link) => link.getAttribute("href"));
      expect(trail).toContain("/");
      for (const missing of ["/methodology", "/guide", "/countries/compare"]) expect(trail).not.toContain(missing);
      unmount();
    }
  });

  it("uses product labels that describe each destination", () => {
    render(<MemoryRouter initialEntries={["/fines"]}><SiteHeader /></MemoryRouter>);
    const mainNavigation = screen.getByRole("navigation", { name: "Main navigation" });
    expect(within(mainNavigation).getByRole("link", { name: "Fines" })).toHaveAttribute("href", "/fines");
    expect(within(mainNavigation).getByRole("link", { name: "Enforcement Explorer" })).toHaveAttribute("href", "/search");
    expect(within(mainNavigation).queryByRole("link", { name: "Enforcement Briefing" })).toBeNull();
  });

  it("leaves individual FCA case breadcrumbs to the evidence page", () => {
    render(
      <MemoryRouter initialEntries={[
        "/fca-fines/2026/example-firm/b40e17fe-6592-450e-934c-80b4a427f87a",
      ]}>
        <SiteHeader />
      </MemoryRouter>,
    );

    expect(document.querySelector(".site-header__breadcrumbs")).not.toBeInTheDocument();
    expect(screen.queryByText(/b40e17fe/i)).not.toBeInTheDocument();
  });

  it("does not expose a Board Pack share token in the visible breadcrumb", () => {
    const shareToken = "S".repeat(43);
    render(
      <MemoryRouter initialEntries={[`/board-pack/shared/${shareToken}`]}>
        <SiteHeader />
      </MemoryRouter>,
    );

    expect(screen.getByText("Snapshot", { selector: ".site-header__crumb-current" }))
      .toBeInTheDocument();
    expect(screen.queryByText(shareToken)).not.toBeInTheDocument();
  });

  it("groups the More menu in plain words and lights up one row at a time", () => {
    render(<MemoryRouter initialEntries={["/topics/cyber-operational-resilience"]}><SiteHeader /></MemoryRouter>);
    fireEvent.click(screen.getByRole("button", { name: "More" }));

    const browse = screen.getByRole("group", { name: "Browse" });
    expect(within(browse).getByRole("link", { name: /^Topics/ })).toHaveAttribute("aria-current", "page");
    const menu = browse.parentElement!;
    expect(menu.querySelectorAll("[aria-current]")).toHaveLength(1);
    expect(within(menu).getByRole("link", { name: /^Contact/ })).toHaveAttribute("href", "/contact");
    expect(menu).not.toHaveTextContent(/\b(TOOL|HUB|INFO|TOPIC)\b|Ops/);
  });
});

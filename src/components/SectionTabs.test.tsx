import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { revealSection, SectionTabs } from "./SectionTabs.js";

const tabs = [
  { id: "one", label: "One", content: <p>First</p> },
  { id: "two", label: "Two", content: <div id="form">The form</div> },
];

describe("opening the tab that holds something", () => {
  it("opens it straight away when the tabs are on the page", () => {
    render(<SectionTabs label="Parts" tabs={tabs} />);
    const then = vi.fn();
    act(() => revealSection("form", then));
    expect(screen.getByRole("tab", { name: "Two" })).toHaveAttribute("aria-selected", "true");
    expect(then).toHaveBeenCalledWith(document.getElementById("form"));
  });

  it("opens it once the page has loaded when asked too early, and only once", () => {
    vi.useFakeTimers();
    try {
      const then = vi.fn();
      revealSection("form", then);
      expect(then).not.toHaveBeenCalled();
      const first = render(<SectionTabs label="Parts" tabs={tabs} />);
      act(() => { vi.runAllTimers(); });
      expect(screen.getByRole("tab", { name: "Two" })).toHaveAttribute("aria-selected", "true");
      expect(then).toHaveBeenCalledTimes(1);
      fireEvent.click(screen.getByRole("tab", { name: "One" }));
      first.unmount();
      render(<SectionTabs label="Parts" tabs={tabs} />);
      act(() => { vi.runAllTimers(); });
      expect(screen.getByRole("tab", { name: "One" })).toHaveAttribute("aria-selected", "true");
    } finally { vi.useRealTimers(); }
  });

  it("forgets the request when the reader has moved to another page", () => {
    vi.useFakeTimers();
    try {
      revealSection("form");
      window.history.pushState({}, "", "/elsewhere");
      render(<SectionTabs label="Parts" tabs={tabs} />);
      act(() => { vi.runAllTimers(); });
      expect(screen.getByRole("tab", { name: "One" })).toHaveAttribute("aria-selected", "true");
    } finally { vi.useRealTimers(); window.history.pushState({}, "", "/"); }
  });
});

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { VisitStory } from "../../server/services/visitStories.js";
import { OpsStories } from "./OpsStories.js";

const at = Date.parse("2026-12-31T07:55:00Z");
const story = (extra: Partial<VisitStory> = {}): VisitStory => ({
  at, country: "GR", town: null, source: "Google", device: "phone", network: null, minutes: 9, sittings: 2, pages: 2, more: 0, used: true, checked: true,
  steps: [{ at, page: "/regulators/jfsc/compare", did: [] }, { at: at + 3_600_000, page: "/fines", did: ["Downloaded a file (CSV)"], back: true }], ...extra,
});
const short = story({ at: at - 1, country: "GB", town: "London", device: "computer", source: "Typed in, bookmarked or not shared", used: false, sittings: 1, minutes: 0, pages: 1, steps: [{ at, page: "/", did: [] }] });

describe("what each visitor did", () => {
  it("tells a visit in words, with its pages, times and presses", () => {
    render(<OpsStories report={{ visits: [story(), short], left: 3 }} />);
    expect(screen.getByText("Someone in Greece, on a phone")).toBeTruthy();
    expect(screen.getByText("31 Dec, 07:55 \u00b7 came from Google \u00b7 2 pages \u00b7 about 9 minutes \u00b7 came back once", { exact: false })).toBeTruthy();
    expect(screen.getByText("JFSC comparison, Fines")).toBeTruthy();
    expect(screen.getByText("08:55")).toBeTruthy();
    expect(screen.getByText("Downloaded a file (CSV)")).toBeTruthy();
    expect(screen.getByText(/3 older visits left out/)).toBeTruthy();
  });

  it("holds back one-page visits until asked, and filters by country", () => {
    render(<OpsStories report={{ visits: [story(), short], left: 0 }} />);
    expect(screen.queryByText(/London/)).toBeNull();
    fireEvent.change(screen.getByLabelText("Show"), { target: { value: "all" } });
    expect(screen.getByText("Someone in London, United Kingdom, on a computer")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Country"), { target: { value: "GR" } });
    expect(screen.queryByText(/London/)).toBeNull();
    expect(screen.getByText("1 visit")).toBeTruthy();
  });

  it("never links away from this site", () => {
    const odd = ["//evil.example", "/board-pack/shared/:token", ""].map((page, i) => ({ at: at + i, page, did: [] }));
    const { container } = render(<OpsStories report={{ visits: [story({ steps: odd })], left: 0 }} />);
    expect(container.querySelectorAll("a")).toHaveLength(0);
  });

  it("shows more on request and marks visits that could not be checked", () => {
    render(<OpsStories report={{ visits: Array.from({ length: 20 }, (_, i) => story({ at: at - i, checked: false, source: null })), left: 0 }} />);
    expect(screen.getAllByText("Not checked")).toHaveLength(15);
    fireEvent.click(screen.getByRole("button", { name: "Show 5 more" }));
    expect(screen.getAllByText("Not checked")).toHaveLength(20);
  });

  it("tells nothing yet apart from could not be read", () => {
    const { rerender } = render(<OpsStories report={{ visits: [], left: 0 }} />);
    expect(screen.getByText(/Nothing yet/)).toBeTruthy();
    rerender(<OpsStories report={null} />);
    expect(screen.getByText(/could not be read/)).toBeTruthy();
  });
});

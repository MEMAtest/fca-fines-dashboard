// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { isBusy, whileBusy } from "../utils/busy.js";
import { PageProgress, Waiting } from "./Waiting.js";

afterEach(() => { cleanup(); vi.useRealTimers(); });

describe("Waiting", () => {
  it("is announced, and says so when the wait is a long one", () => {
    vi.useFakeTimers();
    render(<Waiting rows={3}>Loading the records…</Waiting>);
    expect(screen.getByRole("status").textContent).toBe("Loading the records…");
    act(() => { vi.advanceTimersByTime(6100); });
    expect(screen.getByRole("status").textContent).toContain("longer than usual");
  });

  it("shows the line across the page until every request has settled, even a failed one", async () => {
    const { container } = render(<PageProgress />);
    const line = container.firstElementChild!;
    let done!: () => void;
    let fail!: (reason: Error) => void;
    const first = whileBusy(new Promise<void>((resolve) => { done = resolve; }));
    const second = whileBusy(new Promise<void>((_, reject) => { fail = reject; })).catch(() => "failed");
    await act(async () => undefined);
    expect(line.className).toContain("is-busy");
    await act(async () => { done(); await first; });
    expect(line.className).toContain("is-busy");
    await act(async () => { fail(new Error("no")); await second; });
    expect(line.className).not.toContain("is-busy");
    expect(isBusy()).toBe(false);
  });

  it("is the only way a page says it is loading", () => {
    const files = (dir: string): string[] => readdirSync(dir).flatMap((name) => {
      const path = join(dir, name);
      return statSync(path).isDirectory() ? files(path) : /(?<!\.test)\.tsx$/.test(name) ? [path] : [];
    });
    const bare = files("src").filter((path) => /<(?:p|div)(?: className="[^"]*")?(?: role="status")?>\s*Loading[^<{]*(?:\.\.\.|…)\s*<\/(?:p|div)>/.test(readFileSync(path, "utf8")));
    expect(bare.filter((path) => !/OpsDashboard|GlobeHero|Homepage/.test(path))).toEqual([]);
  });
});

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { describeAction, startSiteActionTracking, trackDownload } from "./siteActions.js";

vi.mock("@vercel/analytics", () => ({ track: vi.fn() }));

const bodies = () => (fetch as unknown as { mock: { calls: [string, { body: string }][] } }).mock.calls.map(([, init]) => JSON.parse(init.body));
const press = (html: string, page = "/countries") => {
  document.body.innerHTML = html;
  return describeAction(document.querySelector("[data-hit]") ?? document.querySelector("a,button"), page);
};

describe("site action tracking", () => {
  beforeEach(() => { vi.stubGlobal("fetch", vi.fn(async () => new Response())); });
  afterEach(() => { vi.unstubAllGlobals(); document.body.innerHTML = ""; });

  it("records a download with the file, format and page", () => {
    trackDownload("fatf list", "csv");
    expect(bodies()[0]).toMatchObject({ eventName: "file_downloaded", dimensions: { surface: "fatf_list", format: "csv", page: window.location.pathname } });
  });

  it("records presses and prints until it is stopped", () => {
    const stop = startSiteActionTracking();
    document.body.innerHTML = "<button>Compare countries</button>";
    document.querySelector("button")!.click();
    window.dispatchEvent(new Event("beforeprint"));
    expect(bodies()).toEqual([
      expect.objectContaining({ eventName: "site_action", dimensions: expect.objectContaining({ kind: "button", label: "Compare countries" }) }),
      expect.objectContaining({ eventName: "file_downloaded", dimensions: expect.objectContaining({ format: "print" }) }),
    ]);
    stop();
    document.querySelector("button")!.click();
    expect(bodies()).toHaveLength(2);
  });

  it("describes links without query text, tokens or addresses", () => {
    expect(press('<a href="/search?q=private+name">Go</a>')).toEqual({ kind: "link", label: "/search" });
    expect(press('<a href="/board-pack/shared/secret-token">Go</a>')?.label).toBe("/board-pack/shared/:token");
    expect(press('<a href="https://www.fca.org.uk/x?y=1">Go</a>')).toEqual({ kind: "outbound", label: "www.fca.org.uk" });
    expect(press('<a href="mailto:someone@example.com">Go</a>')).toEqual({ kind: "contact", label: "mailto" });
  });

  it("never records what somebody typed", () => {
    expect(press('<input value="Jane Private"><button data-hit>Search for Jane Private</button>')?.label).toBe("button");
    expect(press("<button>Email jane@example.com</button>")?.label).toBe("button");
    expect(press("<button>Remove Northstar Payments</button>", "/board-pack")?.label).toBe("button");
    expect(press("<button>Hold exposure for Acme</button>", "/countries/iran/decision-pack")?.label).toBe("button");
  });

  it("has no download on the site that is not counted", () => {
    const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory() ? files(join(dir, entry.name)) : /\.tsx?$/.test(entry.name) && !/\.test\./.test(entry.name) ? [join(dir, entry.name)] : []);
    // csvFile.ts only writes the file; its caller, export.ts, does the counting.
    const uncounted = files("src").filter((file) => !file.endsWith("utils/csvFile.ts")).filter((file) => {
      const source = readFileSync(file, "utf8");
      return /createObjectURL|\.download\s*=|setAttribute\("download"|<a[^>]*\sdownload[\s=>]|downloadCsvFile\(/.test(source) && !source.includes("trackDownload(");
    });
    expect(uncounted).toEqual([]);
  });
});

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

  it("keeps the parts of a card apart, and still hides what somebody typed when a highlight splits it", () => {
    expect(press("<button><b>AMMC</b><span>Morocco</span><i>9 actions</i></button>", "/regulators")).toEqual({ kind: "button", label: "AMMC Morocco 9 actions" });
    expect(press('<input value="Secretname"><button data-hit><mark>Secret</mark>name Ltd</button>', "/fines")).toEqual({ kind: "button", label: "button" });
  });

  it("does not split a phrase built from side-by-side text", () => {
    document.body.innerHTML = "<button></button>";
    const button = document.querySelector("button")!;
    for (const part of ["3", " case", "s (", "12", "%)"]) button.append(document.createTextNode(part));
    expect(describeAction(button, "/fines")?.label).toBe("3 cases (12%)");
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

  const sources = () => {
    const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory() ? files(join(dir, entry.name)) : /\.tsx?$/.test(entry.name) && !/\.test\./.test(entry.name) ? [join(dir, entry.name)] : []);
    return files("src").map((file) => ({ file, source: readFileSync(file, "utf8") }));
  };
  const where = (pattern: RegExp, except: string[] = []) => sources()
    .filter(({ file, source }) => !except.some((name) => file.endsWith(name)) && pattern.test(source))
    .map(({ file }) => file);

  // fileDownload.ts needs a sign-up grant and does the counting, so a download made anywhere else is neither.
  it("creates downloads in one place only, so none can skip the sign-up or the count", () => {
    expect(where(/createObjectURL|\.download\s*=|setAttribute\(["']download["']|<a[^>]*\sdownload[\s=>/]|\bwriteFile(Xlsx)?\(|\b(doc|pdf)\.save\(|saveAs\(|msSaveBlob/, ["utils/fileDownload.ts"])).toEqual([]);
    const helper = readFileSync("src/utils/fileDownload.ts", "utf8");
    expect(helper.indexOf("spendExportGrant(grant)")).toBeGreaterThan(-1);
    expect(helper.indexOf("spendExportGrant(grant)")).toBeLessThan(helper.indexOf("createObjectURL("));
    expect(helper).toContain("trackDownload(");
  });

  it("lets only requireExportAccess hand out permission", () => {
    expect(where(/mintExportGrant/, ["account/exportGrant.ts", "account/exportAccess.ts"])).toEqual([]);
    expect(where(/as (unknown as )?ExportGrant\b/, ["account/exportGrant.ts"])).toEqual([]);
  });

  // The browser's own print menu stays open to everyone; our "Print / save PDF" buttons do not.
  it("opens the print window only after the sign-up", () => {
    expect(where(/window\??\.print\b|\.print\(\)|\[["']print["']\]/, ["utils/fileDownload.ts", "utils/exportPdf.ts"])).toEqual([]);
    const helper = readFileSync("src/utils/fileDownload.ts", "utf8");
    expect(helper.indexOf("window.print()")).toBeGreaterThan(helper.indexOf("export function printPage(grant: ExportGrant) {\n  spendExportGrant(grant);"));
  });

  // The one other route to a file is the print window used for the records PDF.
  it("opens the export print window only from the gated exporter", () => {
    expect(where(/exportPdfDocument|["']\.\/exportPdf\.js["']/, ["utils/export.ts", "utils/exportPdf.ts"])).toEqual([]);
    expect(where(/href=\{?[^>\n]*\/api\/(country-risk|regulatory-signal)\/evidence/)).toEqual([]);
  });
});

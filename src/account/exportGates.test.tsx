/** Every export button: no file and no heavy load when the answer is no, one file when it is yes. */
import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FineRecord } from "../types.js";
import { ActionDrawer } from "../components/ActionDrawer.js";
import { ExportMenu } from "../components/ExportMenu.js";
import { PrintButton } from "../components/PrintBrand.js";
import { FineTotalsModal } from "../components/FineTotalsModal.js";
import { CountryDecisionPack } from "../pages/CountryDecisionPack.js";
import { FatfList } from "../pages/countries/FatfList.js";
import { exportData } from "../utils/export.js";
import type { ExportGrant } from "./exportAccess.js";
import { mintExportGrant } from "./exportGrant.js";

const access = vi.hoisted(() => ({ allow: false, asked: [] as Array<{ what: string; format: string; rows: number }> }));
vi.mock("./exportAccess.js", async () => {
  const { mintExportGrant } = await import("./exportGrant.js");
  return {
    requireExportAccess: async (request: { what: string; format: string; rows: number }) => {
      access.asked.push(request);
      return access.allow ? mintExportGrant(request.what, request.format) : null;
    },
  };
});
vi.mock("@react-pdf/renderer", () => ({ pdf: () => ({ toBlob: async () => new Blob(["%PDF"]) }) }));
vi.mock("../components/CountryDecisionPackPdf.js", () => ({ CountryDecisionPackPdf: () => null }));
vi.mock("../components/EvidenceModalProvider.js", () => ({ useEvidenceModal: () => ({ openEvidence: vi.fn() }) }));

const record = {
  fine_reference: "case-1", firm_individual: "Example firm", firm_category: "Bank", regulator: "FCA",
  final_notice_url: null, summary: "Enforcement action", breach_type: "Conduct", breach_categories: [],
  amount: 100, date_issued: "2026-01-02", year_issued: 2026, month_issued: 1,
} satisfies FineRecord;

let files: string[] = [];
beforeEach(() => {
  files = [];
  access.allow = false;
  access.asked = [];
  Object.defineProperty(URL, "createObjectURL", { configurable: true, value: vi.fn(() => "blob:test") });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    if (this.hasAttribute("download")) files.push(this.getAttribute("download")!);
  });
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 200 })));
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const click = (name: string | RegExp) => act(async () => { fireEvent.click(screen.getByRole("button", { name })); });

/** Press once refused and once allowed. */
async function bothWays(press: () => Promise<unknown>, request: { what: string; format: string; rows?: number }) {
  await press();
  expect(access.asked.slice(-1)[0]).toMatchObject(request);
  expect(files).toEqual([]);
  access.allow = true;
  await press();
  await vi.waitFor(() => expect(files).toHaveLength(1));
}

describe("every export is behind the sign-up", () => {
  it.each([["CSV", "csv"], ["Excel", "xlsx"], ["JSON", "json"]])("export menu: %s", async (label, format) => {
    render(<ExportMenu records={[record]} filename="x" />);
    await bothWays(async () => { await click("Export"); await click(label); }, { what: "fines records", format, rows: 1 });
    expect(files[0]).toBe(`x.${format}`);
  });

  it("case drawer CSV", async () => {
    render(<ActionDrawer open title="Cases" records={[record]} onClose={vi.fn()} />);
    await bothWays(() => click(/export csv/i), { what: "case list", format: "csv", rows: 1 });
  });

  it("fine totals drill-down", async () => {
    render(<MemoryRouter><FineTotalsModal open records={[record]} year={2026} onClose={vi.fn()} /></MemoryRouter>);
    await bothWays(() => click(/^CSV$|export csv/i), { what: "fines records", format: "csv", rows: 1 });
  });

  it("FATF list CSV", async () => {
    render(<MemoryRouter><FatfList /></MemoryRouter>);
    await bothWays(() => click(/csv|download/i), { what: "fatf list", format: "csv" });
    expect(files[0]).toMatch(/^fatf-monitoring-.*\.csv$/);
  });

  it.each([["Download PDF", "pdf"], ["Download JSON", "json"]])("country decision pack: %s", async (label, format) => {
    render(
      <MemoryRouter initialEntries={["/countries/iran/decision-pack"]}>
        <Routes><Route path="/countries/:slug/decision-pack" element={<CountryDecisionPack />} /></Routes>
      </MemoryRouter>,
    );
    const fill = (name: RegExp, value: string) => fireEvent.change(screen.getByLabelText(name), { target: { value } });
    fill(/Exposure description/, "Corridor");
    fill(/^Rationale/, "Reason");
    fill(/Decision owner/, "MLRO");
    fill(/Next review date/, "2099-01-01");
    await act(async () => { fireEvent.submit(document.querySelector("form")!); });
    await bothWays(() => click(label), { what: "country decision pack", format });
    expect(files[0]).toMatch(new RegExp(`\\.${format}$`));
  });

  it("Print / save PDF", async () => {
    const print = vi.fn();
    vi.stubGlobal("print", print);
    render(<PrintButton />);
    await click(/print \/ save pdf/i);
    expect(access.asked.slice(-1)[0]).toMatchObject({ what: "printed page", format: "pdf" });
    expect(print).not.toHaveBeenCalled();
    access.allow = true;
    await click(/print \/ save pdf/i);
    expect(print).toHaveBeenCalledTimes(1);
  });

  it("the shared exporter refuses a made-up or used grant", async () => {
    const options = { filename: "x", format: "csv" as const, records: [record] };
    await expect(exportData({ ...options, grant: { what: "a", format: "csv" } as unknown as ExportGrant })).rejects.toThrow("not been allowed");
    const grant = mintExportGrant("fines records", "csv");
    await exportData({ ...options, grant });
    await expect(exportData({ ...options, grant })).rejects.toThrow("not been allowed");
    expect(files).toEqual(["x.csv"]);
  });
});

import { render, screen, waitFor } from "@testing-library/react";
import type { ReactElement } from "react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BreachHub } from "./BreachHub.js";
import { FcaFirmHub } from "./FcaFirmHub.js";
import { FirmPage } from "./FirmPage.js";
import { NotFound } from "./NotFound.js";
import { YearHub } from "./YearHub.js";

const robots = () => document.querySelector('meta[name="robots"]')?.getAttribute("content") ?? "";

function open(path: string, route: string, page: ReactElement, status: number, body: unknown = { success: false }) {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body), { status })));
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes><Route path={route} element={page} /></Routes>
    </MemoryRouter>,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.head.innerHTML = "";
});

/**
 * These addresses are answered by the same shell as real ones, so the page itself has to say when there is nothing
 * there. Until January 2027 it said "please try again" and stayed open to Google, which then listed blank pages.
 */
describe("pages for something that does not exist", () => {
  it.each([
    ["firm", "/firms/nobody", "/firms/:slug", <FirmPage />],
    ["topic", "/breaches/nothing", "/breaches/:slug", <BreachHub />],
    ["fined firm", "/fca-fines/firms/nobody", "/fca-fines/firms/:slug", <FcaFirmHub />],
  ])("says not found for a made-up %s, and asks not to be listed", async (_name, path, route, page) => {
    open(path, route, page, 404);
    expect(await screen.findByRole("heading", { name: "Page not found" })).toBeInTheDocument();
    await waitFor(() => expect(robots()).toBe("noindex, follow"));
  });

  it("does the same for a year with no fines", async () => {
    open("/years/1850", "/years/:year", <YearHub />, 200, { data: [] });
    expect(await screen.findByRole("heading", { name: "Page not found" })).toBeInTheDocument();
    await waitFor(() => expect(robots()).toBe("noindex, follow"));
  });

  it("keeps a real page listed when our own service is down", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    open("/firms/barclays", "/firms/:slug", <FirmPage />, 500);
    expect(await screen.findByText(/unable to load this firm/i)).toBeInTheDocument();
    await waitFor(() => expect(robots()).toMatch(/^index, follow/));
  });

  it("asks not to be listed on the general not-found page", async () => {
    render(<MemoryRouter><NotFound /></MemoryRouter>);
    await waitFor(() => expect(robots()).toBe("noindex, follow"));
  });
});

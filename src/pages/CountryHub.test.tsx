import { act, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { expect, it, vi } from "vitest";
import { siteFetch } from "../utils/siteFetch.js";
import { CountryHub } from "./CountryHub.js";

// Isolate the first-publication fallback from future weekly snapshots.
vi.mock("../data/scoreMovers.js", async importOriginal => ({
  ...await importOriginal<typeof import("../data/scoreMovers.js")>(),
  snapshotSeries: () => [],
}));
vi.mock("../utils/siteFetch.js", () => ({ siteFetch: vi.fn() }));
vi.mock("./countryHub/HubHeader.js", () => ({ HubHeader: () => null, HubLinks: () => null }));
vi.mock("./countryHub/useChecklist.js", () => ({ useChecklist: () => ({}) }));
vi.mock("./countryHub/OverviewView.js", () => ({ OverviewView: () => null }));
vi.mock("./countryHub/TreatmentView.js", () => ({ TreatmentView: () => null }));
vi.mock("./countryHub/EvidenceView.js", () => ({ EvidenceView: () => null }));

const path = (slug: string) => `/countries/${slug}?tab=drivers&view=trend`;
const fallback = /one score on record so far/;

function response(iso2: string, methodologyVersion = "4.1.0") {
  return Response.json({
    country: { iso2 }, result: { iso2, methodologyVersion }, methodologyVersion,
    history: [
      { completed_at: "2027-01-02T00:00:00Z", published_date: "2026-12-31", score: "7.2" },
      { completed_at: "2026-12-30T00:00:00Z", published_date: "2026-02-30", score: 7.1 },
      { completed_at: "2026-12-29T00:00:00Z", score: 7 },
      { completed_at: "2026-12-29T00:00:00Z", score: null },
      { completed_at: "invalid", published_date: "2026-12-25", score: 9 },
      { completed_at: "2026-02-30T00:00:00Z", published_date: "2026-02-20", score: 8 },
      { completed_at: null, published_date: "2026-12-25", score: 4 },
    ],
  });
}

it("keeps only the current profile's same-method history, including during navigation", async () => {
  let finish!: (value: Response) => void;
  vi.mocked(siteFetch)
    .mockResolvedValueOnce(response("BY"))
    .mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
    .mockResolvedValueOnce(response("BY", "4.0.0"))
    .mockResolvedValueOnce(response("NG"));
  const router = createMemoryRouter([{ path: "/countries/:slug", element: <CountryHub /> }], {
    initialEntries: [path("belarus")],
  });
  render(<RouterProvider router={router} />);
  expect(await screen.findByText(/7\.0 then, 7\.2 on 31 Dec 2026\. 3 readings/)).toBeInTheDocument();
  expect(screen.getByText(/Up 0\.2 since 29 Dec 2026/)).toBeInTheDocument();
  await act(() => router.navigate(path("eswatini")));
  expect(screen.getByText(fallback)).toBeInTheDocument();
  await act(() => router.navigate(path("belarus")));
  await act(async () => { finish(response("SZ")); });
  expect(screen.getByText(fallback)).toBeInTheDocument();
  await act(() => router.navigate(path("eswatini")));
  expect(screen.getByText(fallback)).toBeInTheDocument();
  expect(siteFetch).toHaveBeenCalledTimes(4);
});

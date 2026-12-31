import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { OpsDashboard } from "./OpsDashboard.js";
import { renderToStaticMarkup } from "react-dom/server";
import { OpsOrigins } from "../components/OpsOrigins.js";
import { OpsVisitors } from "../components/OpsVisitors.js";

const summary = {
  generatedAt: "2026-07-18T12:00:00.000Z",
  status: "warning",
  sections: {
    sources: { status: "warning", metrics: { verifiedPercentage: 96.2, needsReview: 2, overdue: 1, criticalFailures: 0 }, regulators: [{ regulator: "FCA", cases: 2, needsReview: 2, overdue: 1, maxFailures: 1 }] },
    scrapers: { status: "healthy", metrics: { quarantined: 0, stale: 0, uncontracted: 0, missingRuns: 0 }, regulators: [] },
    monitors: { status: "healthy", metrics: { active: 3, pending_verification: 0, recent_failures: 0, active_without_baseline: 0 } },
    boardPack: { status: "healthy", metrics: { sent_last_24_hours: 1, pending: 0, overdue: 0, failed: 0 } },
    funnel: { status: "healthy", days: 30, events: [{ event_name: "evidence_opened", event_count: 12 }] },
  },
  configuration: { sourceCron: true, monitorMail: true, boardPackMail: true, opsAlerts: false },
};

const apiOperations = {
  generatedAt: "2026-09-14T12:00:00.000Z",
  days: 7,
  configuration: { operatorMail: true, explicitRecipient: true, abuseFingerprinting: true },
  metrics: { pending_applications: 1, active_clients: 1, active_keys: 1, used_keys: 1, accepted_requests: 42, denied_requests: 2, rate_limited_requests: 1 },
  applications: [{ id: 1, organisationName: "Veravant Assurance Ltd", contactName: "George Petrakis", contactEmail: "gp@example.test", intendedUse: "Internal AML risk assessments", expectedDailyRequests: 100, requestedTermMonths: 6, status: "pending", termsAccepted: true, createdAt: "2026-09-14T10:00:00.000Z" }],
  keys: [{ id: 7, label: "Production", keyPrefix: "ra_live_1234", keyStatus: "active", minuteLimit: 60, dailyLimit: 10000, expiresAt: "2027-03-14T00:00:00.000Z", lastUsedAt: "2026-09-14T11:00:00.000Z", createdAt: "2026-09-14T10:00:00.000Z", clientId: 1, organisationName: "Veravant Assurance Ltd", contactName: "George Petrakis", contactEmail: "gp@example.test", clientStatus: "active", requests: 42, denied: 2 }],
  endpoints: [{ path: "/api/country-risk/CY", requests: 42, accepted: 40, denied: 2 }],
  notifications: [{ id: 3, kind: "first_use", status: "sent", subject: "RegActions API: key used for the first time", attemptedAt: "2026-09-14T11:00:00.000Z", sentAt: "2026-09-14T11:00:01.000Z", error: null }],
};

function readyFetch() {
  return vi.fn(async (input: string | URL | Request) => String(input).includes("developer-api")
    ? { ok: true, status: 200, json: async () => apiOperations }
    : { ok: true, status: 200, json: async () => summary });
}

describe("where people come from", () => {
  const origins = {
    since: "2026-12-31", visits: 4, views: 9, used: 1, hidden: 2,
    countries: [{ code: "GB", visits: 3, views: 8, used: 1, places: [{ name: "London", visits: 2 }, { name: "Elsewhere", visits: 1 }], sources: [{ name: "Google", visits: 3 }], pages: [{ name: "/", visits: 3 }] }, { code: "", visits: 1, views: 1, used: 0, places: [], sources: [], pages: [] }],
    sources: [{ name: "Google", kind: "Search" as const, visits: 3, used: 1 }], first: [{ name: "/", visits: 3 }], devices: [{ name: "phone", visits: 1 }],
    longest: [{ day: "2026-12-31", country: "GB", source: "Google", device: "phone", minutes: 0, views: 3, pages: ["/", "/fines"], did: ["downloaded a file"] }],
  };
  it("shows countries, towns, sources and journeys", () => {
    const html = renderToStaticMarkup(<OpsOrigins report={origins} />);
    for (const text of ["4 visits that could be people, since 31 Dec", "United Kingdom", "Not known", "London", "Google", "Home page \u2192 /fines", "Under a minute", "25%", "2 more page views"]) expect(html).toContain(text);
    expect(html).toContain("<strong>1</strong><small>Most from United Kingdom");
  });
  it("tells nothing yet apart from could not be read", () => {
    expect(renderToStaticMarkup(<OpsOrigins report={{ ...origins, since: null }} />)).toContain("Nothing yet");
    expect(renderToStaticMarkup(<OpsOrigins report={null} />)).toContain("could not be read");
  });
});

describe("who is looking at the site", () => {
  it("shows people, robots and our own testing apart, with every day in the table", () => {
    const html = renderToStaticMarkup(<OpsVisitors report={{ days: 2, totals: { people: 60, robots: 30, ours: 10 }, daily: [{ day: "2026-12-29", people: 40, robots: 10, ours: 10 }, { day: "2026-12-30", people: 20, robots: 20, ours: 0 }], pages: [{ path: "/", views: 12 }] }} />);
    expect(html).toContain("100 page views, last 2 days");
    expect(html).toContain("60%, about 30 a day");
    expect(html).toContain("Home page");
    expect(html.match(/<tr>/g)).toHaveLength(3);
  });

  it("says when the views could not be read, and copes with none", () => {
    expect(renderToStaticMarkup(<OpsVisitors report={null} />)).toContain("could not be read");
    expect(renderToStaticMarkup(<OpsVisitors report={{ days: 30, totals: { people: 0, robots: 0, ours: 0 }, daily: [], pages: [] }} />)).toContain("No views yet");
  });
});

describe("operations dashboard", () => {
  beforeEach(() => vi.restoreAllMocks());

  it("shows the protected credential form for an unauthorised session", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 401 })));
    render(<OpsDashboard/>);
    expect(await screen.findByRole("heading", { name: "Operations control room" })).toBeInTheDocument();
    expect(screen.getByLabelText("Operations credential")).toHaveAttribute("type", "password");
  });

  it("renders trust, delivery, funnel and protected API signals", async () => {
    vi.stubGlobal("fetch", readyFetch());
    render(<OpsDashboard/>);
    expect(await screen.findByRole("heading", { name: "Control room" })).toBeInTheDocument();
    expect(screen.getByText("Official sources")).toBeInTheDocument();
    expect(screen.getByText("Evidence monitors")).toBeInTheDocument();
    expect(screen.getByText("evidence opened")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Applications, keys and usage" })).toBeInTheDocument();
    expect(screen.getAllByText("Veravant Assurance Ltd")).toHaveLength(2);
    expect(screen.getByText("ra_live_1234… · 60/min · 10,000/day")).toBeInTheDocument();
  });

  it("creates a session then reloads the protected summary", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: false, status: 401 })
      .mockResolvedValueOnce({ ok: true, status: 204 })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => summary })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => apiOperations });
    vi.stubGlobal("fetch", fetchMock);
    render(<OpsDashboard/>);
    fireEvent.change(await screen.findByLabelText("Operations credential"), { target: { value: "secret" } });
    fireEvent.click(screen.getByRole("button", { name: "Open control room" }));
    await waitFor(() => expect(screen.getByRole("heading", { name: "Control room" })).toBeInTheDocument());
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });
});

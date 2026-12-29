import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { OwnRatingDialog } from "../components/OwnRatingDialog.js";
import { getCountryByIso2 } from "../data/countries.js";
import { buildCountryIndex } from "../data/countryView.js";
import type { OwnDecision } from "../data/ownRatings.js";
import { seenToday } from "../data/seenToday.js";
import { OwnTab } from "../pages/countries/OwnTab.js";
import { ExportAccessHost } from "./ExportAccessHost.js";
import { resetAccount, signOut } from "./accountApi.js";
import { loadOwnRatings, ownRatingsNow, resetOwnRatings, saveOwnRating } from "./ownRatingsStore.js";

const server = { email: null as string | null, rows: {} as Record<string, OwnDecision[]>, saving: "ok" as "ok" | "down" | "expired", reading: "ok" as "ok" | "down", posts: 0 };
const reply = (status: number, body: object) => new Response(JSON.stringify(body), { status });

beforeEach(() => {
  resetAccount();
  resetOwnRatings();
  Object.assign(server, { email: null, rows: {}, saving: "ok", reading: "ok", posts: 0 });
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: { method?: string; body?: string }) => {
    const path = url.replace("/api/account/", "");
    const body = init?.body ? JSON.parse(init.body) : {};
    if (path === "session") return reply(200, server.email ? { signedIn: true, email: server.email } : { signedIn: false });
    if (path === "sign-out") { server.email = null; return reply(200, { ok: true }); }
    if (path === "start") return reply(200, { ok: true });
    if (path === "verify") { server.email = body.email; server.saving = "ok"; return reply(200, { signedIn: true, email: body.email }); }
    if (path !== "country-ratings") throw new Error(path);
    if (init?.method === "POST") {
      server.posts += 1;
      if (server.saving === "down") return reply(503, { message: "This is not working just now." });
      if (server.saving === "expired" || !server.email) return reply(401, {});
      if (body.account !== server.email) return reply(409, { error: "other_account" });
      const mine = (server.rows[server.email] ??= []);
      const decision = { ...body, id: server.posts, seen: seenToday(body.country), at: "2026-12-29T10:00:00.000Z" };
      mine.unshift(decision);
      return reply(200, { ok: true, decision });
    }
    if (!server.email) return reply(401, {});
    return server.reading === "down" ? reply(503, {}) : reply(200, { email: server.email, decisions: server.rows[server.email] ?? [] });
  }));
});

const panama = getCountryByIso2("PA")!;
const page = (node: React.ReactNode) => render(<MemoryRouter>{node}<ExportAccessHost /></MemoryRouter>);
const fill = () => {
  fireEvent.click(screen.getByLabelText("Very high"));
  fireEvent.change(screen.getByRole("textbox", { name: /Why/ }), { target: { value: "No staff there" } });
  fireEvent.click(screen.getByRole("button", { name: /save/i }));
};

describe("a firm's own ratings on the page", () => {
  it("asks a new reader to sign in, then saves what they had already typed", async () => {
    const onClose = vi.fn();
    page(<OwnRatingDialog country={panama} onClose={onClose} />);
    await screen.findByText("Sign in and save");
    fill();
    const email = await screen.findByRole("textbox", { name: "Email" });
    fireEvent.change(email, { target: { value: "a@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Email me a code" }));
    fireEvent.change(await screen.findByLabelText("6-digit code"), { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(server.rows["a@example.com"]).toMatchObject([{ country: "PA", level: "very-high", reason: "No staff there" }]);
  });

  it("keeps the reason on the page when the save fails, and saves once however often it is pressed", async () => {
    server.email = "a@example.com";
    server.saving = "down";
    const onClose = vi.fn();
    page(<OwnRatingDialog country={panama} onClose={onClose} />);
    await screen.findByText("Save my rating");
    fill();
    expect((await screen.findByRole("alert")).textContent).toContain("not working just now");
    expect((screen.getByRole("textbox", { name: /Why/ }) as HTMLTextAreaElement).value).toBe("No staff there");
    expect(onClose).not.toHaveBeenCalled();
    server.saving = "ok";
    server.posts = 0;
    const button = screen.getByRole("button", { name: "Save my rating" });
    act(() => { button.click(); button.click(); button.click(); });
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(server.posts).toBe(1);
  });

  it("never shows one reader's list to the next", async () => {
    server.email = "a@example.com";
    server.rows["a@example.com"] = [{ id: 1, country: "PA", level: "high", reason: "Secret reason", reviewOn: null, seen: seenToday("PA"), at: "2026-12-29T10:00:00.000Z" }];
    page(<OwnTab index={buildCountryIndex()} />);
    await screen.findByText(/Secret reason/);
    await act(async () => { await signOut(); });
    expect(screen.queryByText(/Secret reason/)).toBeNull();
    expect(ownRatingsNow()).toEqual({ state: "signed-out", decisions: [] });
    server.email = "b@example.com";
    await act(async () => { await loadOwnRatings(); });
    expect(ownRatingsNow()).toEqual({ state: "ready", decisions: [] });
  });

  it("keeps the rest of the list when the read after a save fails", async () => {
    server.email = "a@example.com";
    server.rows["a@example.com"] = [{ id: 90, country: "FR", level: "high", reason: "Kept", reviewOn: null, seen: seenToday("FR"), at: "2026-12-29T10:00:00.000Z" }];
    await loadOwnRatings();
    server.reading = "down";
    expect(await saveOwnRating({ country: "PA", level: "low", reason: "New one", reviewOn: null })).toBeNull();
    expect(ownRatingsNow()).toMatchObject({ state: "ready", decisions: [{ country: "PA" }, { country: "FR" }] });
  });

  it("notices another tab has changed the account: saves nothing and shows nothing under the wrong name", async () => {
    server.email = "a@example.com";
    await loadOwnRatings();
    server.email = "b@example.com";
    expect(await saveOwnRating({ country: "PA", level: "low", reason: "From a", reviewOn: null })).toContain("signed in as b@example.com");
    expect(server.rows["b@example.com"]).toBeUndefined();
  });

  it("does not tell a reader they are signed out when we could not ask", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("offline"); }));
    await loadOwnRatings();
    expect(ownRatingsNow().state).toBe("failed");
  });

  it("stops waiting when the sign-in has run out", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => (url.endsWith("session") ? reply(200, { signedIn: true, email: "a@example.com" }) : reply(401, {}))));
    await loadOwnRatings();
    expect(ownRatingsNow().state).toBe("signed-out");
  });

  it("says a list could not be read, never that it is empty", async () => {
    server.email = "a@example.com";
    server.reading = "down";
    page(<OwnTab index={buildCountryIndex()} />);
    expect((await screen.findByRole("alert")).textContent).toContain("Nothing is lost");
    expect(screen.queryByText(/You have not set any ratings/)).toBeNull();
  });

  it("puts a country that has moved first, and says why", async () => {
    server.email = "a@example.com";
    const at = "2026-12-29T10:00:00.000Z";
    server.rows["a@example.com"] = [
      { id: 2, country: "PA", level: "low", reason: "Fine", reviewOn: null, seen: { score: 2, level: "low", lists: [] }, at },
      { id: 1, country: "FR", level: "low", reason: "Fine", reviewOn: null, seen: seenToday("FR"), at },
    ];
    page(<OwnTab index={buildCountryIndex()} />);
    const rows = (await screen.findAllByRole("row")).slice(1);
    expect(within(rows[0]).getByText(/Now on the US drug list/)).toBeTruthy();
    expect(rows[1].textContent).toContain("France");
    expect(screen.getByText(/1 worth another look/)).toBeTruthy();
  });
});

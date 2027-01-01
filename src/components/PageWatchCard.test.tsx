import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { setWatchState } from "../utils/pageWatchState.js";
import { PageWatchButton, PageWatchCard } from "./PageWatchCard.js";

const page = () => render(<><PageWatchButton path="/countries/lebanon" /><PageWatchCard path="/countries/lebanon" /></>);
const ask = () => {
  fireEvent.change(screen.getByLabelText("Email address"), { target: { value: "a@example.com" } });
  fireEvent.click(screen.getByRole("button", { name: "Email me" }));
};

describe("Watch", () => {
  beforeEach(() => { window.localStorage.clear(); vi.restoreAllMocks(); });

  it("asks for an email and never says Watching before the visitor has confirmed", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 200 }));
    page();
    fireEvent.click(screen.getByRole("button", { name: "Watch" }));
    expect(screen.getByRole("button", { name: "Watch" })).toBeVisible();
    ask();
    expect(await screen.findByRole("status")).toHaveTextContent("We sent a link to a@example.com");
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ kind: "page_watch", email: "a@example.com", scope: { path: "/countries/lebanon", topics: ["fatf", "sanctions", "eu-high-risk", "eu-tax", "due-diligence", "score"] } });
    expect(screen.getByRole("button", { name: "Confirm by email to watch" })).toBeVisible();
    setWatchState("/countries/lebanon", "on");
    expect(await screen.findByRole("button", { name: "Watching" })).toBeVisible();
  });

  it("sends only the topics left ticked, says so in the promise, and always keeps one", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 200 }));
    page();
    for (const name of ["EU high-risk list", "EU tax list", "Recommended due diligence", "Risk score"]) fireEvent.click(screen.getByRole("checkbox", { name }));
    expect(screen.getByText(/only when Lebanon's FATF status or sanctions changes/)).toBeVisible();
    fireEvent.click(screen.getByRole("checkbox", { name: "FATF status" }));
    expect(screen.getByRole("checkbox", { name: "Sanctions" })).toBeDisabled();
    ask();
    await screen.findByRole("status");
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body)).scope).toEqual({ path: "/countries/lebanon", topics: ["sanctions"] });
  });

  it("opens the form in a window while the page's records are still loading, and keeps it when they arrive", () => {
    const view = render(<><PageWatchButton path="/regulators/fca" /><p>Loading</p></>);
    fireEvent.click(screen.getByRole("button", { name: "Watch" }));
    const dialog = screen.getByRole("dialog", { name: "Watch FCA enforcement" });
    fireEvent.change(within(dialog).getByLabelText("Email address"), { target: { value: "a@example.com" } });
    view.rerender(<><PageWatchButton path="/regulators/fca" /><PageWatchCard path="/regulators/fca" /></>);
    expect(within(dialog).getByLabelText("Email address")).toHaveValue("a@example.com");
    expect(document.querySelectorAll("#email-me")).toHaveLength(1);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Watch" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("shows the reason and keeps the form when the request fails", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ error: "Too many monitor requests. Try again later." }), { status: 429 }));
    page();
    ask();
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Too many monitor requests"));
    expect(screen.getByRole("button", { name: "Watch" })).toBeVisible();
    expect(screen.getByLabelText("Email address")).toHaveValue("a@example.com");
  });
});

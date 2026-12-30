import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ExportAccessHost } from "./ExportAccessHost.js";
import { ExportAccountLine } from "./ExportAccountLine.js";
import { RESEND_WAIT_SECONDS, describeFile } from "./ExportAccessDialog.js";
import { resetAccount } from "./accountApi.js";
import { requireExportAccess } from "./exportAccess.js";
import { spendExportGrant } from "./exportGrant.js";

type Reply = [number, object];
const replies = new Map<string, Reply[]>();
const calls: Array<{ path: string; body?: Record<string, unknown> }> = [];
/** Queue answers per endpoint; the last one repeats. */
const answer = (path: string, ...list: Reply[]) => replies.set(path, list);
const bodiesFor = (path: string) => calls.filter((c) => c.path === path).map((c) => c.body);

beforeEach(() => {
  resetAccount();
  replies.clear();
  calls.length = 0;
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: { body?: string }) => {
    const path = url.replace("/api/account/", "");
    calls.push({ path, body: init?.body ? JSON.parse(init.body) : undefined });
    const list = replies.get(path);
    if (!list) throw new TypeError("offline");
    const [status, body] = list.length > 1 ? list.shift()! : list[0];
    return new Response(JSON.stringify(body), { status });
  }));
});
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

const file = { what: "fines records", format: "csv", rows: 1234 };
const signedOut: Reply = [401, { error: "sign_up_required" }];
const yes: Reply = [200, { ok: true, email: "alex@example.test" }];
const type = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const mount = () => render(<MemoryRouter><ExportAccessHost /><ExportAccountLine /></MemoryRouter>);

async function ask() {
  let result!: ReturnType<typeof requireExportAccess>;
  await act(async () => { result = requireExportAccess(file); });
  return { result };
}

async function toCodeStep() {
  type("Email", "alex@example.test");
  press("Email me a code");
  await screen.findByRole("heading", { name: "Check your email" });
}

describe("requireExportAccess", () => {
  it("allows a signed-in visitor straight away, with a grant good for one file", async () => {
    mount();
    answer("export", yes);
    const { result } = await ask();
    const grant = await result;
    expect(grant).toMatchObject({ what: "fines records", format: "csv" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(bodiesFor("export")).toEqual([{ ...file, path: "/" }]);
    spendExportGrant(grant!);
    expect(() => spendExportGrant(grant!)).toThrow();
    expect(screen.getByText("alex@example.test")).toBeInTheDocument();
  });

  it("walks a new person through email, code and details, then allows the export by itself", async () => {
    mount();
    answer("export", signedOut, yes);
    answer("start", [200, { ok: true }]);
    answer("verify", [200, { needsDetails: true }], [200, { signedIn: true, email: "alex@example.test" }]);
    const { result } = await ask();
    expect(screen.getByRole("dialog", { name: "Sign up to export" })).toHaveTextContent("CSV file (1,234 rows)");
    expect(screen.getByRole("link", { name: "Privacy notice" })).toHaveAttribute("href", "/privacy");
    expect(screen.getByRole("checkbox")).not.toBeChecked();
    await waitFor(() => expect(screen.getByLabelText("Email")).toHaveFocus());
    await toCodeStep();
    expect(bodiesFor("start")).toEqual([{ email: "alex@example.test", weeklyDigest: false, website: "" }]);
    const code = screen.getByLabelText("6-digit code");
    expect(code).toHaveAttribute("inputmode", "numeric");
    expect(code).toHaveAttribute("autocomplete", "one-time-code");
    await waitFor(() => expect(code).toHaveFocus());
    type("6-digit code", "123 456");
    expect(code).toHaveValue("123456");
    press("Continue");
    await screen.findByRole("heading", { name: "One last step" });
    type("Your name", "Alex Example");
    type("Organisation", "Example Ltd");
    await act(async () => press("Download my file"));
    expect(await result).not.toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(bodiesFor("verify")[1]).toEqual({ email: "alex@example.test", code: "123456", name: "Alex Example", organisation: "Example Ltd" });
  });

  it("allows nothing when the dialog is closed, by button or Escape", async () => {
    mount();
    answer("export", signedOut);
    const first = await ask();
    await act(async () => press("Close"));
    expect(await first.result).toBeNull();
    const second = await ask();
    await act(async () => { fireEvent.keyDown(document.body, { key: "Escape" }); });
    expect(await second.result).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("allows nothing when the check fails, and offers a retry", async () => {
    mount();
    const { result } = await ask();
    expect(screen.getByRole("dialog", { name: "Your export did not start" })).toHaveTextContent("Nothing was exported");
    await act(async () => press("Try again"));
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
    answer("export", yes);
    await act(async () => press("Try again"));
    expect(await result).not.toBeNull();
  });

  it("does not take a 200 that is not from the API as a yes", async () => {
    mount();
    vi.stubGlobal("fetch", vi.fn(async () => new Response("<!doctype html>", { status: 200 })));
    const { result } = await ask();
    expect(screen.getByRole("dialog", { name: "Your export did not start" })).toBeInTheDocument();
    await act(async () => press("Close"));
    expect(await result).toBeNull();
  });

  it("allows nothing when no dialog is mounted", async () => {
    answer("export", signedOut);
    expect(await requireExportAccess(file)).toBeNull();
  });

  it("shows a wrong-code message, offers resend after a wait and lets the email be changed", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    mount();
    answer("export", signedOut);
    answer("start", [200, { ok: true }]);
    answer("verify", [400, { error: "wrong_code", message: "That code is not right." }]);
    await ask();
    await toCodeStep();
    type("6-digit code", "000000");
    press("Continue");
    expect(await screen.findByRole("alert")).toHaveTextContent("That code is not right.");
    expect(screen.getByRole("button", { name: /Send a new code in/ })).toBeDisabled();
    for (let i = 0; i < RESEND_WAIT_SECONDS; i += 1) await act(async () => { await vi.advanceTimersByTimeAsync(1_000); });
    press("Send a new code");
    expect(await screen.findByRole("status")).toHaveTextContent("A new code is on its way");
    expect(bodiesFor("start")).toHaveLength(2);
    press("Change email");
    expect(screen.getByLabelText("Email")).toHaveValue("alex@example.test");
  });

  it("sends the digest choice only as ticked, and shows the server's limit message", async () => {
    mount();
    answer("export", signedOut);
    answer("start", [429, { error: "too_many_codes", message: "Please try again in an hour." }]);
    await ask();
    fireEvent.click(screen.getByRole("checkbox"));
    type("Email", "alex@example.test");
    press("Email me a code");
    expect(await screen.findByRole("alert")).toHaveTextContent("Please try again in an hour.");
    expect(bodiesFor("start")[0]).toMatchObject({ weeklyDigest: true });
  });

  it("signs out from the account line", async () => {
    mount();
    answer("export", yes);
    answer("sign-out", [200, { ok: true }]);
    await (await ask()).result;
    await act(async () => press("Sign out"));
    await waitFor(() => expect(screen.queryByText("alex@example.test")).toBeNull());
  });

  it("asks who is signed in only when told to, and remembers the answer", async () => {
    answer("session", [200, { signedIn: true, email: "alex@example.test" }]);
    render(<><ExportAccountLine check /><ExportAccountLine check /></>);
    await waitFor(() => expect(screen.getAllByText("alex@example.test")).toHaveLength(2));
    expect(calls).toHaveLength(1);
  });

  it("names the file in plain words", () => {
    expect(describeFile({ what: "x", format: "xlsx", rows: 2 })).toBe("Excel file (2 rows)");
    expect(describeFile({ what: "x", format: "pdf", rows: 7 })).toBe("PDF");
  });
});

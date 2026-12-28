import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { checkSession, resetAccount, signedInEmail, signOut } from "../../account/accountApi.js";
import { mergeWork, type Kept } from "./checklistCopies.js";
import { checklistKey, useChecklist } from "./useChecklist.js";

vi.mock("../../account/exportAccess.js", () => ({
  requireSignIn: async () => { account.signedIn = true; resetAccount(); await checkSession(); return true; },
}));

const item = (key: string) => ({ answers: {}, done: [key], points: {}, notes: {} });
const T0 = "2026-12-27T00:00:00.000Z";
/** An account server that, like the real one, refuses a save made from a copy that is no longer the latest. */
const account = { signedIn: true, email: "a@example.test", saved: null as Kept | null, up: true, expired: false, wait: undefined as Promise<void> | undefined, posts: [] as Array<{ base?: string | null; work: Kept["work"] }>, clock: 0 };
function start(options: Partial<typeof account> = {}) {
  Object.assign(account, { signedIn: true, email: "a@example.test", saved: null, up: true, expired: false, wait: undefined, posts: [], clock: 0 }, options);
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const reply = (body: object, status = 200) => new Response(JSON.stringify(body), { status });
    if (url.endsWith("/session")) return reply(account.signedIn ? { signedIn: true, email: account.email } : { signedIn: false });
    if (url.endsWith("/sign-out")) { account.signedIn = false; return reply({ ok: true }); }
    if (account.expired) return reply({ error: "sign_in_required" }, 401);
    if (!account.up) return reply({ error: "unavailable" }, 503);
    if (init?.method !== "POST") {
      const answer = account.saved;
      await account.wait;
      return reply({ saved: answer });
    }
    const sent = JSON.parse(String(init.body));
    account.posts.push(sent);
    if (account.saved && account.saved.savedAt !== (sent.base ?? null)) return reply({ error: "newer_copy", saved: account.saved }, 409);
    const savedAt = `2026-12-28T12:00:0${(account.clock += 1)}.000Z`;
    account.saved = Object.keys(sent.work).length ? { savedAt, work: sent.work } : null;
    return reply({ ok: true, savedAt: account.saved ? savedAt : null });
  }));
}
type List = ReturnType<typeof useChecklist>;
const tick = (list: List, key: string) => list.update("onboarding", (now) => ({ done: [...now.done, key] }));
const open = (iso2 = "IR") => renderHook(() => useChecklist(iso2));
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 20)));
const onDevice = () => JSON.parse(window.localStorage.getItem(checklistKey("IR")) ?? "null");
const done = (list: List) => list.workFor("onboarding").done;

describe("useChecklist", () => {
  beforeEach(() => { window.localStorage.removeItem(checklistKey("IR")); vi.unstubAllGlobals(); resetAccount(); });

  it("signed out: saves on this device and sends nothing", async () => {
    start({ signedIn: false });
    const { result } = open();
    act(() => tick(result.current, "a"));
    await act(() => result.current.save());
    expect(result.current).toMatchObject({ savedIn: "device", state: "clean", signedIn: false });
    expect(onDevice().work.onboarding.done).toEqual(["a"]);
    expect(account.posts).toEqual([]);
  });

  it("signed in: opens the account copy on a new device, and saves back to it", async () => {
    start({ saved: { savedAt: T0, work: { onboarding: item("a") } } });
    const { result } = open();
    await waitFor(() => expect(result.current.savedIn).toBe("account"));
    act(() => tick(result.current, "b"));
    await act(() => result.current.save());
    expect(account.posts).toEqual([{ country: "IR", base: T0, work: { onboarding: { ...item("a"), done: ["a", "b"] } } }]);
    expect(result.current).toMatchObject({ savedIn: "account", state: "clean" });
    act(() => tick(result.current, "c"));
    await act(() => result.current.save());
    expect(account.posts).toHaveLength(2);
    expect(account.saved!.work.onboarding!.done).toEqual(["a", "b", "c"]);
  });

  it("never shows one reader's work to the next one on the same computer", async () => {
    start();
    const first = open();
    await waitFor(() => expect(first.result.current.signedIn).toBe(true));
    act(() => first.result.current.update("onboarding", () => ({ done: ["a"], notes: { a: "About a client" } })));
    await act(() => first.result.current.save());
    expect(onDevice().owner).toBe("a@example.test");
    await act(async () => { await signOut(); });
    expect(done(first.result.current)).toEqual([]);
    expect(onDevice()).toBeNull();
    first.unmount();

    // The same, when the first reader's save never reached their account.
    start({ up: false });
    resetAccount();
    const again = open();
    await waitFor(() => expect(again.result.current.signedIn).toBe(true));
    act(() => tick(again.result.current, "private"));
    await act(() => again.result.current.save());
    await act(async () => { await signOut(); });
    again.unmount();
    start({ email: "b@example.test" });
    resetAccount();
    const second = open();
    await waitFor(() => expect(second.result.current.signedIn).toBe(true));
    await settle();
    expect(done(second.result.current)).toEqual([]);
    act(() => tick(second.result.current, "mine"));
    await act(() => second.result.current.save());
    expect(JSON.stringify(account.posts)).not.toContain("private");
  });

  it("adds to the account copy when signing in to keep it everywhere", async () => {
    start({ signedIn: false, saved: { savedAt: T0, work: { onboarding: item("laptop"), payments: item("p") } } });
    const { result } = open();
    act(() => tick(result.current, "phone"));
    await act(() => result.current.save());
    await act(() => result.current.keepEverywhere());
    await settle();
    expect(account.saved!.work.onboarding!.done).toEqual(["phone", "laptop"]);
    expect(account.saved!.work.payments!.done).toEqual(["p"]);
    expect(done(result.current)).toEqual(["phone", "laptop"]);
    expect(result.current.savedIn).toBe("account");
  });

  it("keeps both when the account answers late", async () => {
    let answer = () => {};
    start({ wait: new Promise<void>((resolve) => { answer = resolve; }), saved: { savedAt: T0, work: { onboarding: item("old") } } });
    const { result } = open();
    await waitFor(() => expect(result.current.signedIn).toBe(true));
    act(() => tick(result.current, "mine"));
    await act(async () => { answer(); });
    await settle();
    expect(done(result.current)).toEqual(["mine", "old"]);
    expect(result.current.state).toBe("changed");
  });

  it("keeps both when another tab saved first, or the first answer never came", async () => {
    start({ saved: { savedAt: T0, work: { onboarding: item("a") } } });
    const { result } = open();
    await waitFor(() => expect(result.current.savedIn).toBe("account"));
    account.saved = { savedAt: "2026-12-28T09:00:00.000Z", work: { onboarding: { ...item("a"), done: ["a", "other-tab"] }, trade: item("t") } };
    act(() => tick(result.current, "b"));
    await act(() => result.current.save());
    expect(account.saved!.work.onboarding!.done).toEqual(["a", "b", "other-tab"]);
    expect(account.saved!.work.trade!.done).toEqual(["t"]);
    expect(result.current).toMatchObject({ savedIn: "account", state: "clean" });
  });

  it("says it is only on this device when the account cannot be reached, then catches up", async () => {
    start({ up: false });
    const first = open();
    await waitFor(() => expect(first.result.current.signedIn).toBe(true));
    act(() => tick(first.result.current, "a"));
    await act(() => first.result.current.save());
    expect(first.result.current).toMatchObject({ savedIn: "device", state: "clean" });
    first.unmount();
    account.up = true;
    const { result } = open();
    await settle();
    expect(done(result.current)).toEqual(["a"]);
    await act(() => result.current.save());
    expect(result.current.savedIn).toBe("account");
  });

  it("clearing and saving removes both copies", async () => {
    start({ saved: { savedAt: T0, work: { onboarding: item("a") } } });
    const { result } = open();
    await waitFor(() => expect(result.current.savedIn).toBe("account"));
    act(() => result.current.clear("onboarding"));
    await act(() => result.current.save());
    expect(account.saved).toBeNull();
    expect(onDevice()).toBeNull();
    expect(result.current.savedAt).toBeNull();
  });

  it("does not bring cleared notes back when the account could not be reached", async () => {
    start({ saved: { savedAt: T0, work: { onboarding: item("customer"), trade: item("t") } } });
    const first = open();
    await waitFor(() => expect(first.result.current.savedIn).toBe("account"));
    account.up = false;
    act(() => { first.result.current.clear("onboarding"); first.result.current.clear("trade"); });
    await act(() => first.result.current.save());
    expect(first.result.current).toMatchObject({ savedIn: "device", empty: true });
    expect(first.result.current.savedAt).not.toBeNull();
    first.unmount();
    // Another device changed one of them meanwhile. What was cleared stays cleared.
    account.up = true;
    account.saved = { savedAt: "2026-12-28T09:00:00.000Z", work: { onboarding: item("customer"), payments: item("p") } };
    const { result } = open();
    await settle();
    expect(done(result.current)).toEqual([]);
    expect(result.current.workFor("payments").done).toEqual(["p"]);
    await act(() => result.current.save());
    expect(Object.keys(account.saved!.work)).toEqual(["payments"]);
  });

  it("notices when the sign-in has run out, and keeps the work on screen", async () => {
    start();
    const { result } = open();
    await waitFor(() => expect(result.current.signedIn).toBe(true));
    account.expired = true;
    act(() => tick(result.current, "a"));
    await act(() => result.current.save());
    expect(signedInEmail()).toBeNull();
    expect(result.current).toMatchObject({ signedIn: false, savedIn: "device", state: "clean" });
    expect(done(result.current)).toEqual(["a"]);
    account.expired = false;
    await act(() => result.current.keepEverywhere());
    expect(account.saved!.work.onboarding!.done).toEqual(["a"]);
  });

  it("follows a checklist emptied on another device", async () => {
    window.localStorage.setItem(checklistKey("IR"), JSON.stringify({ savedAt: T0, base: T0, owner: "a@example.test", synced: true, work: { onboarding: item("a") } }));
    start({ saved: null });
    const { result } = open();
    await waitFor(() => expect(result.current.signedIn).toBe(true));
    await settle();
    expect(done(result.current)).toEqual([]);
    expect(onDevice()).toBeNull();
  });
});

describe("putting two copies together", () => {
  it("keeps every tick, point and note, once", () => {
    const mine = { onboarding: { answers: { customer: "trust" }, done: ["a"], points: { a: [2] }, notes: { a: "Mine" } } };
    const theirs = { onboarding: { answers: { customer: "company", link: "owner" }, done: ["a", "b"], points: { a: [0, 2] }, notes: { a: "Theirs", b: "B" } } };
    const both = mergeWork(mine, theirs);
    expect(both.onboarding).toEqual({ answers: { customer: "trust", link: "owner" }, done: ["a", "b"], points: { a: [0, 2] }, notes: { a: "Mine\nTheirs", b: "B" } });
    expect(mergeWork(both, theirs)).toEqual(both);
  });
});

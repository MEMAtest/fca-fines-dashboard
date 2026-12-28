import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetAccount } from "../../account/accountApi.js";
import { checklistKey, useChecklist } from "./useChecklist.js";

const item = (key: string) => ({ answers: {}, done: [key], points: {}, notes: {} });
/** An account server: `saved` is what it holds, `up` whether it answers. */
function server(options: { signedIn: boolean; saved?: unknown; up?: boolean; wait?: Promise<void> }) {
  const posts: Array<Record<string, unknown>> = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const reply = (body: object, status = 200) => new Response(JSON.stringify(body), { status });
    if (url.endsWith("/session")) return reply(options.signedIn ? { signedIn: true, email: "a@example.test" } : { signedIn: false });
    if (options.up === false) return reply({ error: "unavailable" }, 503);
    if (init?.method === "POST") {
      posts.push(JSON.parse(String(init.body)));
      return reply({ ok: true, savedAt: "2026-12-28T12:00:00.000Z" });
    }
    await options.wait;
    return reply({ saved: options.saved ?? null });
  }));
  return posts;
}
const tick = (list: ReturnType<typeof useChecklist>, key: string) => list.update("onboarding", (now) => ({ done: [...now.done, key] }));

describe("useChecklist", () => {
  beforeEach(() => { window.localStorage.removeItem(checklistKey("IR")); vi.unstubAllGlobals(); resetAccount(); });

  it("signed out: saves on this device and sends nothing", async () => {
    const posts = server({ signedIn: false });
    const { result } = renderHook(() => useChecklist("IR"));
    act(() => tick(result.current, "a"));
    await act(() => result.current.save());
    expect(result.current).toMatchObject({ savedIn: "device", state: "clean", signedIn: false });
    expect(JSON.parse(window.localStorage.getItem(checklistKey("IR"))!).work.onboarding.done).toEqual(["a"]);
    expect(posts).toEqual([]);
  });

  it("signed in: opens the account copy on a new device, and saves back to it", async () => {
    const posts = server({ signedIn: true, saved: { savedAt: "2026-12-27T00:00:00.000Z", work: { onboarding: item("a") } } });
    const { result } = renderHook(() => useChecklist("IR"));
    await waitFor(() => expect(result.current.savedIn).toBe("account"));
    expect(result.current.workFor("onboarding").done).toEqual(["a"]);
    act(() => tick(result.current, "b"));
    await act(() => result.current.save());
    expect(posts).toEqual([{ country: "IR", work: { onboarding: { ...item("a"), done: ["a", "b"] } } }]);
    expect(result.current).toMatchObject({ savedIn: "account", state: "clean" });
  });

  it("keeps a newer copy on this device", async () => {
    window.localStorage.setItem(checklistKey("IR"), JSON.stringify({ savedAt: "2026-12-28T00:00:00.000Z", work: { onboarding: item("new") } }));
    server({ signedIn: true, saved: { savedAt: "2026-12-01T00:00:00.000Z", work: { onboarding: item("old") } } });
    const { result } = renderHook(() => useChecklist("IR"));
    await waitFor(() => expect(result.current.signedIn).toBe(true));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(result.current.workFor("onboarding").done).toEqual(["new"]);
    expect(result.current.savedIn).toBe("device");
  });

  it("never replaces what the reader is doing when the account answers late", async () => {
    let answer = () => {};
    server({ signedIn: true, wait: new Promise<void>((resolve) => { answer = resolve; }), saved: { savedAt: "2026-12-27T00:00:00.000Z", work: { onboarding: item("old") } } });
    const { result } = renderHook(() => useChecklist("IR"));
    await waitFor(() => expect(result.current.signedIn).toBe(true));
    act(() => tick(result.current, "mine"));
    await act(async () => { answer(); await new Promise((resolve) => setTimeout(resolve, 20)); });
    expect(result.current.workFor("onboarding").done).toEqual(["mine"]);
  });

  it("says it is only on this device when the account cannot be reached", async () => {
    server({ signedIn: true, up: false });
    const { result } = renderHook(() => useChecklist("IR"));
    await waitFor(() => expect(result.current.signedIn).toBe(true));
    act(() => tick(result.current, "a"));
    await act(() => result.current.save());
    expect(result.current).toMatchObject({ savedIn: "device", state: "clean" });
  });

  it("clearing and saving removes both copies", async () => {
    const posts = server({ signedIn: true, saved: { savedAt: "2026-12-27T00:00:00.000Z", work: { onboarding: item("a") } } });
    const { result } = renderHook(() => useChecklist("IR"));
    await waitFor(() => expect(result.current.savedIn).toBe("account"));
    act(() => result.current.clear("onboarding"));
    await act(() => result.current.save());
    expect(posts).toEqual([{ country: "IR", work: {} }]);
    expect(window.localStorage.getItem(checklistKey("IR"))).toBeNull();
    expect(result.current.savedAt).toBeNull();
  });
});

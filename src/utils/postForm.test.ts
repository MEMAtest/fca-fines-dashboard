import { afterEach, describe, expect, it, vi } from "vitest";
import { postForm } from "./postForm.js";

const answer = (body: string, status = 200) => vi.stubGlobal("fetch", vi.fn(async () => new Response(body, { status })));
const send = () => postForm("/api/x", { email: "a@example.test" }, "That did not work. Please try again.");

describe("postForm", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("returns the answer", async () => {
    answer('{"success":true}');
    await expect(send()).resolves.toEqual({ success: true });
  });

  it("passes on what the site said", async () => {
    answer('{"error":"Valid email is required"}', 400);
    await expect(send()).rejects.toThrow("Valid email is required");
  });

  it("never shows a reader a parsing error or a browser error", async () => {
    for (const status of [200, 500]) {
      answer("<!DOCTYPE html><p>Crash</p>", status);
      await expect(send()).rejects.toThrow("That did not work. Please try again.");
    }
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("Failed to fetch"); }));
    await expect(send()).rejects.toThrow("We could not reach RegActions.");
  });
});

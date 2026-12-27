import { afterEach, describe, expect, it, vi } from "vitest";
import { describeVisit, isRobot, isTrustedProductEventRequest } from "./product-events.js";

describe("product event request boundary", () => {
  it("allows same-site browser events", () => {
    expect(isTrustedProductEventRequest({ origin: "https://regactions.com", "sec-fetch-site": "same-origin" })).toBe(true);
  });

  it("rejects cross-site event pollution", () => {
    expect(isTrustedProductEventRequest({ origin: "https://attacker.example", "sec-fetch-site": "cross-site" })).toBe(false);
    expect(isTrustedProductEventRequest({ origin: "https://attacker.example", "sec-fetch-site": "same-site" })).toBe(false);
  });
});

describe("who an event came from", () => {
  afterEach(() => vi.unstubAllEnvs());
  const headers = { "user-agent": "Mozilla/5.0 Safari", "x-forwarded-for": "203.0.113.9, 10.0.0.1", "x-vercel-ip-country": "gb" };

  it("ignores crawlers and scripted browsers but not people", () => {
    expect(isRobot({ "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1)" })).toBe(true);
    expect(isRobot({ "user-agent": "HeadlessChrome/140" })).toBe(true);
    expect(isRobot(headers)).toBe(false);
  });

  it("keeps the country and a code that changes daily, never the address", () => {
    vi.stubEnv("API_USAGE_HASH_SALT", "test-salt");
    const first = describeVisit(headers, new Date("2026-12-27T09:00:00Z"));
    expect(first).toEqual({ country: "GB", visitorDay: expect.stringMatching(/^[0-9a-f]{16}$/) });
    expect(describeVisit(headers, new Date("2026-12-27T23:00:00Z"))).toEqual(first);
    expect(describeVisit(headers, new Date("2026-12-28T09:00:00Z")).visitorDay).not.toBe(first.visitorDay);
    vi.stubEnv("API_USAGE_HASH_SALT", "");
    expect(describeVisit(headers).visitorDay).toBeNull();
  });
});

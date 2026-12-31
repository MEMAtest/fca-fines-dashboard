import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { describePageVisit, describeVisit } from "./visitDetails.js";

const headers = {
  "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) Mobile/15E148 Safari/604.1",
  "x-forwarded-for": "203.0.113.9", "x-vercel-ip-country": "BR", "x-vercel-ip-city": "S%C3%A3o%20Paulo",
};

describe("what is kept about a visit", () => {
  beforeEach(() => vi.stubEnv("API_USAGE_HASH_SALT", "test-salt"));
  afterEach(() => vi.unstubAllEnvs());

  it("keeps country, town, device, linking site and a daily code, never the address", () => {
    const visit = describePageVisit(headers, { from: "www.Google.com", campaign: "Email" });
    expect(visit).toEqual({ country: "BR", city: "S\u00e3o Paulo", device: "phone", source: "google.com", campaign: "email", visitorDay: expect.stringMatching(/^[0-9a-f]{16}$/) });
    expect(visit.visitorDay).toBe(describeVisit(headers).visitorDay);
    expect(JSON.stringify(visit)).not.toContain("203.0.113.9");
  });

  it.each(["sec-gpc", "dnt"])("keeps nothing about the visit when the browser sends %s", (name) => {
    expect(describePageVisit({ ...headers, [name]: "1" }, { from: "google.com", campaign: "email" }))
      .toEqual({ country: null, visitorDay: null, city: null, source: null, campaign: null, device: null });
    expect(describeVisit({ ...headers, [name]: "1" })).toEqual({ country: null, visitorDay: null });
  });

  it("drops anything that is not a site name, our own pages and bare addresses", () => {
    for (const from of ["https://a.com/x", "<b>", "10.1.2.3", "localhost", "regactions.com", "www.regactions.com", "a".repeat(120) + ".com", ["google.com"], undefined]) {
      expect(describePageVisit(headers, { from }).source, String(from)).toBeNull();
    }
    expect(describePageVisit(headers, { from: "fastcheck.int.bank.com" }).source).toBe("fastcheck.int.bank.com");
    for (const campaign of ["jo@bank.com", "07700900123"]) expect(describePageVisit(headers, { campaign }).campaign).toBeNull();
  });

  it("survives a broken town and tells devices apart", () => {
    expect(describePageVisit({ ...headers, "x-vercel-ip-city": "%E0%A4%A" }).city).toBeNull();
    const device = (name: string) => describePageVisit({ "user-agent": name }).device;
    expect(device("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/159.0.0.0 Safari/537.36")).toBe("computer");
    expect(device("Mozilla/5.0 (Linux; Android 10; K) Chrome/159.0.0.0 Mobile Safari/537.36")).toBe("phone");
    expect(device("Mozilla/5.0 (Linux; Android 10; K) Chrome/159.0.0.0 Safari/537.36")).toBe("tablet");
  });
});

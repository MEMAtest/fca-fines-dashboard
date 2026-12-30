import { describe, expect, it } from "vitest";
import {
  analyticsUrl,
  canonicalizeAnalyticsPath,
  isSensitiveAnalyticsPath,
  REDACTED_BOARD_PACK_SHARE_PATH,
  arrivalQuery,
} from "./analyticsPath.js";

describe("analytics path privacy", () => {
  it("redacts Board Pack share credentials", () => {
    const path = "/board-pack/shared/secret-token-value";
    expect(isSensitiveAnalyticsPath(path)).toBe(true);
    expect(canonicalizeAnalyticsPath(path)).toBe(REDACTED_BOARD_PACK_SHARE_PATH);
  });

  it("preserves ordinary paths while removing query and hash data", () => {
    expect(canonicalizeAnalyticsPath("/fines?firm=Example#results")).toBe("/fines");
  });
});

describe("how a visit arrived", () => {
  const here = { hostname: "regactions.com", search: "" };
  it("sends only the name of the linking site and the label on our own links", () => {
    expect(arrivalQuery("https://www.google.com/search?q=secret", here)).toBe("&from=www.google.com");
    expect(arrivalQuery("https://regactions.com/fines", here)).toBe("");
    expect(arrivalQuery("", { ...here, search: "?q=private&utm_source=email" })).toBe("&campaign=email");
    expect(arrivalQuery("not an address", here)).toBe("");
  });
});

describe("the address given to visitor statistics", () => {
  it("leaves out questions, searches and lists, and keeps the campaign", () => {
    expect(analyticsUrl("https://regactions.com/search?q=has+jo+bloggs+been+fined&kind=fines")).toBe("https://regactions.com/search");
    expect(analyticsUrl("https://regactions.com/watchlist?utm_source=email&country=IR#IR,KP")).toBe("https://regactions.com/watchlist?utm_source=email");
  });
});

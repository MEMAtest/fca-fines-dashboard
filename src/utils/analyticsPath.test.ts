import { describe, expect, it } from "vitest";
import {
  analyticsUrl,
  canonicalizeAnalyticsPath,
  isSensitiveAnalyticsPath,
  REDACTED_BOARD_PACK_SHARE_PATH,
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

describe("the address given to visitor statistics", () => {
  it("leaves out questions, searches and lists, and keeps the campaign", () => {
    expect(analyticsUrl("https://regactions.com/search?q=has+jo+bloggs+been+fined&kind=fines")).toBe("https://regactions.com/search");
    expect(analyticsUrl("https://regactions.com/watchlist?utm_source=email&country=IR#IR,KP")).toBe("https://regactions.com/watchlist?utm_source=email");
  });
});

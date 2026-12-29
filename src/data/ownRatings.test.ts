import { describe, expect, it } from "vitest";
import { historyFor, inForce, reasonsToLook, type OwnDecision } from "./ownRatings.js";

const seen = { score: 5.2, level: "moderate" as const, lists: ["FATF grey list"] };
const decision = (id: number, country: string, level: OwnDecision["level"], more: Partial<OwnDecision> = {}): OwnDecision =>
  ({ id, country, level, reason: "Because", reviewOn: null, seen, at: "2026-12-29T10:00:00.000Z", ...more });

describe("own ratings", () => {
  it("uses the newest decision and drops one that was taken back, whatever order they arrive in", () => {
    const all = [decision(1, "PA", "high"), decision(4, "IN", null), decision(3, "PA", "low"), decision(2, "IN", "high")];
    expect([...inForce(all)].map(([iso2, item]) => [iso2, item.level])).toEqual([["PA", "low"]]);
    expect(historyFor(all, "IN").map((item) => item.id)).toEqual([4, 2]);
  });

  it("asks for another look only when something moved", () => {
    const made = decision(1, "PA", "high", { reviewOn: "2027-01-10" });
    expect(reasonsToLook(made, { ...seen, score: 5.3 }, "2027-01-09")).toEqual([]);
    expect(reasonsToLook(made, { score: 7, level: "high", lists: ["US drug list"] }, "2027-01-10")).toEqual([
      "Your review date has passed", "Our rating went from moderate to high", "Now on the US drug list", "No longer on the FATF grey list",
    ]);
    expect(reasonsToLook(made, { ...seen, level: null, score: null }, "2027-01-01")).toEqual(["Our rating went from moderate to not scored"]);
  });
});

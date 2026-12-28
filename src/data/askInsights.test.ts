import { expect, it } from "vitest";
import type { Answer } from "./ask.js";
import { followUps, keyInsights, lessons, shortMoney } from "./askInsights.js";
import { focusFor } from "./askDialogue.js";

const base: Answer = {
  n: 45, priced: 41, total: 1000, held: 0, latest: "2026-11-12", unthemed: 12,
  regulators: [{ label: "CNBV", n: 27, total: 4 }, { label: "FRB", n: 6, total: 200 }],
  years: [{ label: "2022", n: 16, total: 1 }, { label: "2015", n: 5, total: 900 }, { label: "1900", n: 24, total: 0 }],
  themes: [{ label: "PRINCIPLES", n: 20, total: 0 }, { label: "AML", n: 12, total: 100 }],
  names: [{ label: "Deutsche Bank Mexico", n: 25, total: 4 }, { label: "Deutsche Bank AG", n: 5, total: 900 }],
  largest: { day: "2015-04-23", regulator: "FCA", firm: "Deutsche Bank AG", amount: 350, url: null }, records: [],
};
const plan = { firm: "Deutsche Bank AG", topics: [] as string[] };

it("reports findings from the figures, each with the records behind it", () => {
  const found = keyInsights(base, plan);
  expect(found.map((item) => item.title)).toEqual([
    "One record is 35% of the disclosed total", "CNBV accounts for 27 of the 45 records", "Most common subject: money laundering controls",
    "2022 was the busiest year, with 16 records", "Deutsche Bank Mexico is on 25 of the 45 records",
  ]);
  expect(found.map((item) => item.pick)).toEqual([{ sort: "amount" }, { regulator: "CNBV" }, { theme: "AML" }, { year: "2022" }, { name: "Deutsche Bank Mexico" }]);
  expect(found[4].detail).toContain("under 1% of the disclosed total");
});
it("does not turn a tie, an undated record or the question itself into a finding", () => {
  const tied = { ...base, regulators: [{ label: "FCA", n: 3, total: 0 }, { label: "SEC", n: 3, total: 0 }], years: [{ label: "2022", n: 5, total: 1 }, { label: "2015", n: 5, total: 9 }] };
  const titles = keyInsights(tied, { firm: "", topics: ["AML"] }).map((item) => item.title).join(" | ");
  expect(titles).toContain("FCA and SEC have the most records, 3 each");
  expect(titles).toContain("No single year stands out");
  expect(titles).not.toContain("Money laundering");
  expect(titles).not.toContain("1900");
  expect(keyInsights({ ...base, n: 1 }, plan)).toEqual([]);
});
it("offers follow-ups that this answer can support", () => {
  const labels = (a: Answer, want = "") => followUps(a, { firm: "Monzo", years: [] }, { year: "", group: false, want }).map((item) => item.label);
  expect(labels(base)).toEqual(expect.arrayContaining(["Which regulator has taken the most actions?", "What are the recurring control failures?", "Show the largest penalties", "What could compliance teams learn from these cases?"]));
  const one = { ...base, n: 1, priced: 1, regulators: base.regulators.slice(0, 1) };
  expect(labels(one)).toContain("Why?");
  expect(labels(one, "why")).not.toContain("Why?");
  expect(labels({ ...base, n: 0 })).toEqual([]);
});
it("answers typed versions of the same follow-ups on the page", () => {
  expect(focusFor("Which regulator has taken the most actions?")).toBe("ask-comparison");
  expect(focusFor("What are the recurring control failures?")).toBe("ask-themes");
  expect(focusFor("What could compliance teams learn from these cases?")).toBe("ask-lessons");
});
it("draws lessons only from recorded subjects, without repeating one", () => {
  expect(lessons({ ...base, themes: [{ label: "AML", n: 3, total: 0 }, { label: "AML_CFT", n: 2, total: 0 }, { label: "PRINCIPLES", n: 2, total: 0 }] })).toHaveLength(1);
  expect(shortMoney(226800000)).toBe("£227m");
  expect(shortMoney(1950000)).toBe("£2m");
});
it("counts an amount shared by several firms, and names every regulator in a tie", () => {
  const shared = { ...base, highest: 500, regulators: ["FCA", "SEC", "SFC"].map((label) => ({ label, n: 4, total: 0 })) };
  const found = keyInsights(shared, plan);
  expect(found[0].title).toBe("One record is 50% of the disclosed total");
  expect(found[0].detail).toBe("£500, on a record that does not name one firm. The largest against a named firm is £350, Deutsche Bank AG, FCA, 23 April 2015.");
  expect(found[1].title).toBe("FCA, SEC and SFC have the most records, 4 each");
});

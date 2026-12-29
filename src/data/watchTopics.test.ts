import { describe, expect, it } from "vitest";
import { countryWatchResult } from "../../api/cron/process-monitors.js";
import { getCountryBySlug } from "./countries.js";
import { countrySnapshot } from "./countryWatchSnapshot.js";
import { resolvePageWatch, watchTopics } from "./pageWatch.js";

const watch = resolvePageWatch("/countries/lebanon")!;
const today = countrySnapshot(getCountryBySlug("lebanon")!);
const before = { LB: { ...today, fatf: "Not currently listed", score: today.score! - 1 } };

describe("alert topics", () => {
  it("treats all, none and nonsense as every topic", () => {
    for (const value of [undefined, null, "fatf", [], ["nonsense"], ["fatf", "sanctions", "eu-high-risk", "eu-tax", "due-diligence", "score"]]) expect(watchTopics(value)).toBeNull();
    expect(watchTopics(["score", "x", "fatf", "fatf"])).toEqual(["fatf", "score"]);
  });

  it("reports only chosen topics", () => {
    const topics = (chosen: Parameters<typeof countryWatchResult>[2]) => countryWatchResult(watch, before, chosen).changes.map((change) => change.topic);
    expect(topics(null)).toEqual(["fatf", "score"]);
    expect(topics(["fatf"])).toEqual(["fatf"]);
    expect(topics(["sanctions"])).toEqual([]);
  });

  it("moves the baseline for topics not chosen, so adding one later never sends old news", () => {
    const quiet = countryWatchResult(watch, before, ["sanctions"]);
    expect(countryWatchResult(watch, quiet.baseline, null).changes).toEqual([]);
  });

  it("promises exactly what was chosen", () => {
    expect(resolvePageWatch("/countries/lebanon", ["score"])!.promise).toBe("We check every day and email you only when Lebanon's risk score changes.");
    expect(watch.promise).toContain("FATF status, sanctions, EU high-risk list status, EU tax list status, recommended due diligence or risk score changes");
  });
});

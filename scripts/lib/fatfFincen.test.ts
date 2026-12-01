import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { resolveCountry } from "../../src/data/countries.js";
import type { FatfStatus } from "../../src/data/fatfStatus.js";
import { parseFatfPage, planFatfUpdate } from "./fatfAutoUpdate.js";
import { diffFatfStatus } from "./fatfVerify.js";
import { findLatestFincenReleaseUrl, parseFincenRelease, releaseToLists, releaseToParsedPage, splitNames } from "./fatfFincen.js";

const fx = (n: string) => readFileSync(`scripts/ops/fixtures/${n}`, "utf8");
// Pinned to the Oct 2026 plenary so the tests keep working after live data moves on.
const basePage = parseFatfPage(fx("fatf-page-base.txt"));
const curated: FatfStatus[] = [
  ...basePage.blackNames.map((n) => ({ iso2: resolveCountry(n)!.iso2, listing: "call-for-action" as const, lastReviewed: "2026-10-30" })),
  ...basePage.greyNames.map((n) => ({ iso2: resolveCountry(n)!.iso2, listing: "increased-monitoring" as const, lastReviewed: "2026-10-30" })),
];
const set = (l: FatfStatus["listing"]) => new Set(curated.filter((c) => c.listing === l).map((c) => c.iso2));

function check(html: string) {
  const release = parseFincenRelease(html);
  const lists = releaseToLists(release, set("increased-monitoring"), set("call-for-action"));
  const diff = diffFatfStatus(lists.black, lists.grey, curated);
  return { release, lists, diff };
}

describe("FinCEN FATF release source", () => {
  it("finds the newest FATF release on the news index", () => {
    expect(findLatestFincenReleaseUrl(fx("fincen-news-index.html"))).toBe(
      "https://www.fincen.gov/news/news-releases/financial-action-task-force-identifies-jurisdictions-anti-money-laundering-6",
    );
    expect(findLatestFincenReleaseUrl("<html>nothing</html>")).toBeNull();
  });

  it("reads the latest release (Oct 2026) and is in sync with the curated lists", () => {
    const { release, lists, diff } = check(fx("fincen-release-2026-10.html"));
    expect(release.plenary).toBe("2026-10-30");
    expect(release.removedNames).toEqual(["Bulgaria", "Cote d’Ivoire", "Democratic Republic of the Congo", "Monaco"]);
    expect(release.addedNames).toEqual([]);
    expect([...lists.black].sort()).toEqual(["IR", "KP", "MM"]);
    expect(lists.unmatched).toEqual([]);
    expect(release.problems).toEqual([]);
    expect(diff.inSync).toBe(true);
  });

  it("reads the previous release (Feb 2026 plenary) and is in sync", () => {
    const { release, lists, diff } = check(fx("fincen-release-2026-02.html"));
    expect(release.plenary).toBe("2026-02-13");
    expect(release.addedNames).toEqual(["Kuwait", "Papua New Guinea"]);
    expect(lists.unmatched).toEqual([]);
    expect(diff.inSync).toBe(true);
  });

  it("plans a small drift (new plenary, one country added) with no guardrail", () => {
    const html = fx("fincen-release-2026-10.html")
      .replace("On October 30, 2026, the FATF removed", "On February 13, 2027, the FATF added Philippines and removed")
      .replace("Bulgaria, Cote d", "Kuwait, Cote d");
    const { release, lists } = check(html);
    expect(release.plenary).toBe("2027-02-13");
    const plan = planFatfUpdate("", curated, "2026-10-30", releaseToParsedPage(release, lists));
    expect(plan.plenaryChanged).toBe(true);
    expect(plan.changes.map((c) => `${c.iso2}:${c.from}>${c.to}`)).toEqual(["KW:increased-monitoring>none", "PH:none>increased-monitoring"]);
    expect(plan.guardrails).toEqual([]);
  });

  it("trips the guardrails on a black-list change and on too many changes", () => {
    const base = fx("fincen-release-2026-10.html").replace("On October 30, 2026", "On February 13, 2027");
    const black = base.replace("Iran, the Democratic People", "Iran, Syria, the Democratic People");
    const b = check(black);
    const planBlack = planFatfUpdate("", curated, "2026-10-30", releaseToParsedPage(b.release, b.lists));
    expect(planBlack.guardrails.join(" ")).toMatch(/black list changed/);
    const many = base.replace("removed Bulgaria, Cote", "added Peru, Chile, Norway, Japan, Egypt, Ghana and removed Bulgaria, Cote");
    const m = check(many);
    const planMany = planFatfUpdate("", curated, "2026-10-30", releaseToParsedPage(m.release, m.lists));
    expect(planMany.guardrails.join(" ")).toMatch(/countries changed at once/);
  });

  it("flags a broken release: no change sentence, unrecognised black-list sentence, unknown country", () => {
    const noSentence = parseFincenRelease(fx("fincen-release-2026-10.html").replace(/On October 30, 2026, the FATF removed/, "Nothing was changed by the FATF removed"));
    expect(noSentence.plenary).toBeNull();
    expect(noSentence.problems.length).toBeGreaterThan(0);
    const noBlack = parseFincenRelease(fx("fincen-release-2026-10.html").replace("remains the same, with", "was rewritten, with"));
    expect(noBlack.blackNames).toBeNull();
    expect(noBlack.problems.join(" ")).toMatch(/call-for-action/);
    const unknown = check(fx("fincen-release-2026-10.html").replace("and Monaco from", "and Atlantis from"));
    expect(unknown.lists.unmatched).toEqual(["Atlantis"]);
    expect(parseFincenRelease("<html><body>Please verify you are human</body></html>").problems.length).toBeGreaterThan(0);
  });

  it("keeps country names that contain 'and' whole", () => {
    expect(splitNames("Bosnia and Herzegovina, Haiti, and Kenya")).toEqual(["Bosnia and Herzegovina", "Haiti", "Kenya"]);
    expect(splitNames("Iran, the Democratic People's Republic of Korea (DPRK), and Burma")).toHaveLength(3);
  });
});

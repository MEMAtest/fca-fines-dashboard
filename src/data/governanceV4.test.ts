import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { COUNTRIES } from "./countries.js";
import {
  getCurrentGovernanceDimensions, getGovernanceVintage, usesV4Governance, v4GovernanceRisk,
} from "./governanceV4.js";

describe("v4 governance", () => {
  it("matches every governance pillar in the 29 December review, without re-scoring provisional jurisdictions", () => {
    const codes = COUNTRIES.map(c => c.iso2);
    const reviewed = codes.filter(usesV4Governance);
    const unreviewed = codes.filter(code => !usesV4Governance(code));
    expect(reviewed).toHaveLength(191);
    expect(unreviewed).toHaveLength(27);
    const supplement = unreviewed.filter(code => getCurrentGovernanceDimensions(code));
    expect(supplement.sort().join(" ")).toBe("AF AS FM GU IR KI KP LY PR PS SD SO SS SY TV VI XK YE");
    expect(supplement.every(code => getGovernanceVintage(code) === "2025")).toBe(true);
    for (const code of ["AS", "GU", "VI"]) {
      expect(v4GovernanceRisk(getCurrentGovernanceDimensions(code)).evidenceCount, code).toBe(5);
    }
    expect(getCurrentGovernanceDimensions("VA")).toBeUndefined();
    // Independently calculated from [iso, governance] for each nonblank model
    // in the 214-calibration.csv supplied for release, sorted by ISO code.
    const rows = reviewed.sort().map(code => [code, v4GovernanceRisk(getCurrentGovernanceDimensions(code)).score]);
    expect(createHash("sha256").update(JSON.stringify(rows)).digest("hex"))
      .toBe("92bb02ff58b6c9b702baa4830b68f73a4cc434fe71b0976802e5d0353d0f7e62");
  });

  it("keeps stability at 35/6 points even when one other dimension is missing", () => {
    const d = { cc: 100, rl: 100, rq: 100, ge: 100, pv: 0 };
    expect(v4GovernanceRisk(d)).toEqual({ score: 1.9, evidenceCount: 5 });
    expect(v4GovernanceRisk({ ...d, va: 100 })).toEqual({ score: 1.9, evidenceCount: 6 });
    expect(v4GovernanceRisk({ ...d, va: 100, pv: undefined }).score).toBeNull();
    expect(v4GovernanceRisk({ ...d, ge: undefined }).score).toBeNull();
    expect(v4GovernanceRisk({ ...d, va: Number.NaN }).score).toBeNull();
    expect(v4GovernanceRisk({ ...d, va: -1 }).score).toBeNull();
  });
});

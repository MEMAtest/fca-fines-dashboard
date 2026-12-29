import { describe, expect, it, vi } from "vitest";
import type { EditorialDraftArtifact } from "./editorialWorkflow.js";
import { cutUnsupportedClaims, excerptFromArticle } from "./unsupportedClaims.js";

const claim = (text: string, verdict: "verified" | "unsupported") => ({
  id: text, text, verdict, kind: "date" as const, sourceIds: ["s"], recordIds: ["r"], notes: "", verifier: "regulatory-verifier-agent" as const,
});
const good = "DNB fined CCV Group B.V. EUR 2,650,000 in July 2026.";
const bad = "The Suri-Change decision was published on 30 May 2025.";
const draftWith = (content: string) => ({ title: "T", excerpt: "E", content, keywords: [], editorialManifest: { contentHash: "" } }) as unknown as EditorialDraftArtifact;
const failed = { passed: false, issues: [bad], claims: [claim(good, "verified"), claim(bad, "unsupported")] };

describe("cutting what nobody can support", () => {
  it("removes the sentence and has the article read again", async () => {
    const draft = draftWith(`${good} ${bad}`);
    const verify = vi.fn(async () => ({ passed: true, issues: [], claims: [claim(good, "verified")] }));
    const review = await cutUnsupportedClaims({ draft, review: failed, verify, passesQuality: () => true, log: () => {} });
    expect(review.passed).toBe(true);
    expect(draft.content).toBe(good);
    expect(draft.editorialManifest.repairHistory).toHaveLength(1);
    expect(verify).toHaveBeenCalledTimes(1);
  });

  it("leaves the article rejected when a cut would ruin it, or the verifier still objects", async () => {
    const draft = draftWith(`${good} ${bad}`);
    const verify = vi.fn(async () => failed);
    expect((await cutUnsupportedClaims({ draft, review: failed, verify, passesQuality: () => false, log: () => {} })).passed).toBe(false);
    expect(draft.content).toContain(bad);
    expect(verify).not.toHaveBeenCalled();
    expect((await cutUnsupportedClaims({ draft, review: failed, verify, passesQuality: () => true, log: () => {} })).passed).toBe(false);
    expect(verify).toHaveBeenCalledTimes(1);
  });

  it("leaves another firm's nearly identical sentence alone, and tells the verifier what was rejected", async () => {
    const alpha = "The FCA fined Alpha Capital Ltd GBP 5 million for weak AML controls.";
    const draft = draftWith(`${alpha} The FCA fined Beta Markets Ltd GBP 2 million for weak AML controls.`);
    draft.sourceRecords = [{ firm_individual: "Alpha Capital Ltd" }, { firm_individual: "Beta Markets Ltd" }] as typeof draft.sourceRecords;
    const rejected = { passed: false, issues: [], claims: [claim("The FCA fined Beta Markets Ltd GBP 2 million for weak AML controls.", "unsupported")] };
    const verify = vi.fn(async (_prior: unknown) => ({ passed: true, issues: [], claims: [] }));
    await cutUnsupportedClaims({ draft, review: rejected, verify, passesQuality: () => true, log: () => {} });
    expect(draft.content).toBe(alpha);
    expect(verify).toHaveBeenCalledWith(rejected.claims);
  });

  it("replaces an excerpt the verifier rejects with the article's own words", async () => {
    const opening = "FinCEN fined Binance Holdings Limited USD 3,400,000,000 in November 2023 for failures in its anti-money laundering programme at a money services business.";
    const draft = draftWith(`## Overview\n\n${good}\n\n${opening}`);
    const rejected = { passed: false, issues: [], claims: [claim("Excerpt: three regulators sanctioned payment firms for everything.", "unsupported")] };
    const review = await cutUnsupportedClaims({ draft, review: rejected, passesQuality: () => true, log: () => {}, verify: async () => ({ passed: true, issues: [], claims: [] }) });
    expect(review.passed).toBe(true);
    expect(draft.excerpt).toBe(opening);
    expect(draft.content).toContain(good);
    expect(excerptFromArticle("## Overview\n\nToo short.")).toBeNull();
  });
});

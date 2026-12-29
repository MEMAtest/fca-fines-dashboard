import { describe, expect, it, vi } from "vitest";
import type { EditorialDraftArtifact } from "./editorialWorkflow.js";
import { cutUnsupportedClaims } from "./unsupportedClaims.js";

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
});

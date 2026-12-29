import type { RegulatoryReview } from "./editorialSchemas.js";
import { removeClaims } from "./articleSentences.js";
import { contentHash, type EditorialDraftArtifact } from "./editorialWorkflow.js";

type Review = Pick<RegulatoryReview, "passed" | "issues" | "claims">;

/**
 * Cut what the verifier still cannot support after its repairs, and have the shorter article read again.
 * It stops as soon as everything is verified, when nothing more can be matched, or when a cut would leave
 * an article that fails its quality checks. The verifier always has the last word.
 */
export async function cutUnsupportedClaims<R extends Review>({ draft, review, verify, passesQuality, log, maxRounds = 3 }: {
  draft: EditorialDraftArtifact;
  review: R;
  verify: () => Promise<R>;
  passesQuality: (content: string) => boolean;
  log: (message: string) => void;
  maxRounds?: number;
}): Promise<R> {
  for (let round = 1; round <= maxRounds; round++) {
    const unsupported = review.claims.filter((claim) => claim.verdict !== "verified").map((claim) => claim.text);
    if (unsupported.length === 0) break;
    const shorter = removeClaims(draft.content, unsupported);
    if (shorter === draft.content || !passesQuality(shorter)) {
      log(`stage=cut-unsupported round=${round} stopped reason=${shorter === draft.content ? "no-matching-sentence" : "article-would-fail-quality"}`);
      break;
    }
    const beforeHash = contentHash(draft);
    draft.content = shorter;
    draft.readTime = `${Math.ceil(shorter.split(/\s+/).filter(Boolean).length / 200)} min read`;
    draft.editorialManifest.contentHash = contentHash(draft);
    draft.editorialManifest.repairHistory ||= [];
    draft.editorialManifest.repairHistory.push({
      completedAt: new Date().toISOString(),
      model: "rule-check",
      issues: unsupported.map((text) => `Cut, no support found: ${text}`),
      affectedSections: [],
      beforeHash,
      afterHash: draft.editorialManifest.contentHash,
    });
    review = await verify();
    log(`stage=cut-unsupported round=${round} cut=${unsupported.length} passed=${review.passed}`);
  }
  return review;
}

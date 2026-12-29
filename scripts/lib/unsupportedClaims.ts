import type { RegulatoryReview } from "./editorialSchemas.js";
import { removeClaims, splitSentences } from "./articleSentences.js";
import { metadataIssues, splitArticleSections } from "./editorialSections.js";
import { contentHash, type EditorialDraftArtifact } from "./editorialWorkflow.js";

type Review = Pick<RegulatoryReview, "passed" | "issues" | "claims">;

/** One or two sentences of the checked Overview that fit the space an excerpt has. */
export function excerptFromArticle(content: string): string | null {
  const overview = splitArticleSections(content).find((section) => section.key === "overview")?.markdown ?? "";
  for (const paragraph of overview.split(/\n+/)) {
    const sentences = splitSentences(paragraph.trim()).filter(Boolean);
    for (let start = 0; start < sentences.length; start++) {
      for (let end = start + 1; end <= sentences.length; end++) {
        const text = sentences.slice(start, end).join(" ");
        if (text.length >= 120 && text.length <= 200 && !/[*|#[]/.test(text)) return text;
      }
    }
  }
  return null;
}

/**
 * Cut what the verifier still cannot support after its repairs, and have the shorter article read again.
 * It stops as soon as everything is verified, when nothing more can be matched, or when a cut would leave
 * an article that fails its quality checks. An excerpt it objects to is replaced with the article's own words. The verifier always has the last word.
 */
export async function cutUnsupportedClaims<R extends Review>({ draft, review, verify, passesQuality, log, maxRounds = 3 }: {
  draft: EditorialDraftArtifact;
  review: R;
  verify: () => Promise<R>;
  passesQuality: (article: { content: string; excerpt: string }) => boolean;
  log: (message: string) => void;
  maxRounds?: number;
}): Promise<R> {
  for (let round = 1; round <= maxRounds; round++) {
    const unsupported = review.claims.filter((claim) => claim.verdict !== "verified").map((claim) => claim.text);
    if (unsupported.length === 0) break;
    const shorter = removeClaims(draft.content, unsupported);
    const excerpt = (metadataIssues(draft, review).length > 0 && excerptFromArticle(shorter)) || draft.excerpt;
    const unchanged = shorter === draft.content && excerpt === draft.excerpt;
    if (unchanged || !passesQuality({ content: shorter, excerpt })) {
      log(`stage=cut-unsupported round=${round} stopped reason=${unchanged ? "no-matching-sentence" : "article-would-fail-quality"}`);
      break;
    }
    const beforeHash = contentHash(draft);
    draft.content = shorter;
    draft.excerpt = excerpt;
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

import { z } from "zod";

export const EditorialSectionKeySchema = z.enum([
  "overview",
  "actions",
  "analysis",
  "implications",
  "takeaways",
  "data",
]);

export const ArticleOutlineSchema = z.object({
  title: z.string().min(10).max(70),
  excerpt: z.string().min(120).max(220),
  keywords: z.array(z.string().min(2)).min(5).max(8),
  sections: z.array(z.object({
    key: EditorialSectionKeySchema,
    angle: z.string().min(20).max(320),
    sourceRecordIds: z.array(z.string().min(1)).min(1).max(30),
  })).length(6),
});

export const DraftedSectionSchema = z.object({
  key: EditorialSectionKeySchema,
  markdown: z.string().min(300),
});

export const ArticleMetadataSchema = z.object({
  title: z.string().min(10).max(70),
  excerpt: z.string().min(120).max(220),
  keywords: z.array(z.string().min(2)).min(5).max(8),
});

export const GeneratedArticleSchema = z.object({
  title: z.string().min(10).max(70),
  excerpt: z.string().min(120).max(220),
  keywords: z.array(z.string().min(2)).min(5).max(8),
  content: z.string().min(1_000),
});

export const SourceEvidenceSchema = z.object({
  id: z.string().min(1),
  url: z.string().url(),
  title: z.string().min(1),
  publisher: z.string().min(1),
  sourceType: z.enum([
    "official_notice",
    "official_register",
    "legislation",
    "company_filing",
    "secondary_context",
  ]),
  retrievedAt: z.string().datetime(),
  official: z.boolean(),
  excerpt: z.string().min(1),
});

export const EvidenceClaimSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(1),
  kind: z.enum(["action_type", "amount", "date", "finding", "entity", "context", "analysis"]),
  sourceIds: z.array(z.string()),
  recordIds: z.array(z.string()),
  verdict: z.enum(["verified", "ambiguous", "unsupported"]),
  verifier: z.enum(["regulatory-verifier-agent", "deterministic-source-gate"]),
  notes: z.string(),
});

const RegulatoryEvidenceClaimSchema = EvidenceClaimSchema.extend({
  verifier: z.literal("regulatory-verifier-agent"),
});

export const RegulatoryReviewSchema = z.object({
  passed: z.boolean(),
  issues: z.array(z.string()),
  claims: z.array(RegulatoryEvidenceClaimSchema).min(1),
});

/** What the copy editor returns. copyReview.ts turns it into a verdict. */
export const CopyEditSchema = z.object({
  revisedTitle: z.string().min(10).max(70),
  revisedExcerpt: z.string().min(120).max(220),
  revisedContent: z.string().min(1_000),
  findings: z.array(z.object({
    articleWords: z.string(),
    problem: z.string(),
    verdict: z.enum(["still_wrong", "put_right", "not_a_fault"]),
  })),
});

export const VisualReviewSchema = z.object({
  passed: z.boolean(),
  issues: z.array(z.string()),
  approvedImageIds: z.array(z.string()),
  approvedChartIds: z.array(z.string()),
});

export const HeadEditorialDecisionSchema = z.object({
  status: z.enum(["approved", "rejected"]),
  rationale: z.string().min(20),
  blockingIssues: z.array(z.string()),
});

export type GeneratedArticle = z.infer<typeof GeneratedArticleSchema>;
export type ArticleOutline = z.infer<typeof ArticleOutlineSchema>;
export type DraftedSection = z.infer<typeof DraftedSectionSchema>;
export type ArticleMetadata = z.infer<typeof ArticleMetadataSchema>;
export type RegulatoryReview = z.infer<typeof RegulatoryReviewSchema>;
export type CopyEdit = z.infer<typeof CopyEditSchema>;
export type CopyReview = Omit<CopyEdit, "findings"> & { passed: boolean; issues: string[]; wordsAtFault: string[] };
export type VisualReview = z.infer<typeof VisualReviewSchema>;
export type HeadEditorialDecision = z.infer<typeof HeadEditorialDecisionSchema>;

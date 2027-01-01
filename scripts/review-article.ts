#!/usr/bin/env npx tsx
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";
import { confirmedFactsFor, removeFalseUnverifiedRemarks } from "./lib/articleAmountStatus.js";
import { runBriefAgent } from "./lib/articleBrief.js";
import { decideWithCorrections } from "./lib/headCorrection.js";
import type { CopyReview } from "./lib/editorialSchemas.js";
import { courtOrderIssues, retoldCases, withoutWordsAtFault } from "./lib/copyReview.js";
import { cutUnsupportedClaims, excerptFromArticle } from "./lib/unsupportedClaims.js";
import { getArticleQualityWordRange, runQualityGate } from "./lib/articleQuality.js";
import {
  EDITORIAL_MODELS,
  EDITORIAL_PROMPT_VERSION,
  normaliseEditorialExcerpt,
  repairArticleFromRegulatoryReview,
  runCopyEditorAgent,
  runHeadEditorialAgent,
  runRegulatoryVerifierAgent,
} from "./lib/editorialAgents.js";
import {
  contentHash,
  getDeterministicEditorialIssues,
  makeAgentReview,
  makeHeadApproval,
  normaliseToHouseStyle,
  preserveAboutDataContract,
  reviewGeneratedVisuals,
  type EditorialDraftArtifact,
} from "./lib/editorialWorkflow.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: join(__dirname, "..", ".env") });
config({ path: join(__dirname, "..", ".env.local"), override: false });
const draftPathArgument = process.argv.find((arg) => arg.startsWith("--draft-path="))?.split("=").slice(1).join("=");
const requestedSlug = process.argv.slice(2).find((arg) => !arg.startsWith("--"));
const dryRun = process.argv.includes("--dry-run");
const textOnly = process.argv.includes("--text-only");
const noWebSearch = process.argv.includes("--no-web-search");

if (!requestedSlug && !draftPathArgument) {
  throw new Error("Usage: npx tsx scripts/review-article.ts <slug> [--dry-run] [--text-only] [--no-web-search] [--draft-path=/absolute/draft.json]");
}

const draftPath = draftPathArgument
  ? resolve(draftPathArgument)
  : join(__dirname, "data", "drafts", `${requestedSlug}.json`);
if (!existsSync(draftPath)) throw new Error(`Draft not found: ${draftPath}`);

const draft = JSON.parse(readFileSync(draftPath, "utf8")) as EditorialDraftArtifact & {
  qualityReport?: unknown;
};
const slug = draft.slug || requestedSlug || "unknown-draft";
const articleWordRange = getArticleQualityWordRange(draft.articleType);

if (!draft.editorialManifest || !Array.isArray(draft.sourceRecords)) {
  throw new Error("Draft predates Editorial Engine v2 and must be regenerated before review");
}
draft.title = normaliseToHouseStyle(draft.title);
draft.excerpt = normaliseEditorialExcerpt(normaliseToHouseStyle(draft.excerpt));
draft.content = normaliseToHouseStyle(draft.content);
draft.keywords = draft.keywords.map(normaliseToHouseStyle);

const initialHash = contentHash(draft);
const preCopyQuality = runQualityGate(draft, draft.sourceRecords, articleWordRange);
const preCopyRequiredIssues = preCopyQuality.checks
  .filter((check) => check.weight === "required" && !check.passed)
  .map((check) => `${check.name}: ${check.message}`);
if (preCopyRequiredIssues.length > 0) {
  draft.editorialManifest.status = "blocked";
  draft.editorialManifest.reviews.push(makeAgentReview({
    role: "regulatory-verifier-agent",
    model: EDITORIAL_MODELS.regulatoryInitial,
    promptVersion: EDITORIAL_PROMPT_VERSION,
    passed: false,
    issues: preCopyRequiredIssues,
    hash: initialHash,
  }));
  draft.editorialManifest.headApproval = makeHeadApproval({
    approved: false,
    hash: initialHash,
    model: EDITORIAL_MODELS.head,
    promptVersion: EDITORIAL_PROMPT_VERSION,
    rationale: `Pre-copy deterministic evidence gates failed: ${preCopyRequiredIssues.join("; ")}`,
  });
  if (!dryRun) writeFileSync(draftPath, `${JSON.stringify(draft, null, 2)}\n`, "utf8");
  console.log(JSON.stringify({ slug, approved: false, stage: "pre-copy-quality", issues: preCopyRequiredIssues }, null, 2));
  process.exit(2);
}

console.log(`[review:${slug}] stage=initial-regulatory start`);
let initialRegulatoryReview = await runRegulatoryVerifierAgent({
  title: draft.title,
  excerpt: draft.excerpt,
  content: draft.content,
  sources: draft.editorialManifest.sources,
  webSearch: !noWebSearch,
  stage: "initial",
});
console.log(`[review:${slug}] stage=initial-regulatory complete passed=${initialRegulatoryReview.passed} claims=${initialRegulatoryReview.claims.length}`);

const MAX_EVIDENCE_REPAIRS = 3;
for (let attempt = 1; attempt <= MAX_EVIDENCE_REPAIRS; attempt++) {
  const fullyVerified = initialRegulatoryReview.passed
    && initialRegulatoryReview.claims.every((claim) => claim.verdict === "verified");
  if (fullyVerified) break;
  console.log(`[review:${slug}] stage=evidence-repair attempt=${attempt} start`);
  const beforeHash = contentHash(draft);
  const repaired = await repairArticleFromRegulatoryReview({
    article: draft,
    review: initialRegulatoryReview,
    records: draft.sourceRecords,
    outline: draft.editorialManifest.outline,
    minimumWords: articleWordRange.minimumWords,
  });
  if (repaired.article === draft) break;
  draft.title = repaired.article.title;
  draft.seoTitle = `${repaired.article.title} | RegActions`;
  draft.excerpt = repaired.article.excerpt;
  draft.keywords = repaired.article.keywords;
  draft.content = repaired.article.content;
  draft.title = normaliseToHouseStyle(draft.title);
  draft.excerpt = normaliseToHouseStyle(draft.excerpt);
  draft.content = normaliseToHouseStyle(draft.content);
  draft.keywords = draft.keywords.map(normaliseToHouseStyle);
  draft.readTime = `${Math.ceil(draft.content.split(/\s+/).filter(Boolean).length / 200)} min read`;
  const afterHash = contentHash(draft);
  draft.editorialManifest.contentHash = afterHash;
  draft.editorialManifest.repairHistory ||= [];
  draft.editorialManifest.repairHistory.push({
    completedAt: new Date().toISOString(),
    model: EDITORIAL_MODELS.copy,
    issues: [
      ...initialRegulatoryReview.issues,
      ...initialRegulatoryReview.claims
        .filter((claim) => claim.verdict !== "verified")
        .map((claim) => `${claim.verdict}: ${claim.text}`),
    ],
    affectedSections: repaired.affectedSections,
    beforeHash,
    afterHash,
  });
  initialRegulatoryReview = await runRegulatoryVerifierAgent({
    title: draft.title,
    excerpt: draft.excerpt,
    content: draft.content,
    sources: draft.editorialManifest.sources,
    priorClaims: initialRegulatoryReview.claims,
    webSearch: false,
    stage: "initial",
  });
  console.log(`[review:${slug}] stage=evidence-repair attempt=${attempt} complete passed=${initialRegulatoryReview.passed}`);
}

const passesQuality = (changed: { content: string; excerpt: string }) => runQualityGate({ ...draft, ...changed }, draft.sourceRecords, articleWordRange).passed;
const log = (message: string) => console.log(`[review:${slug}] ${message}`);
initialRegulatoryReview = await cutUnsupportedClaims({
  draft,
  review: initialRegulatoryReview,
  passesQuality,
  log,
  verify: (priorClaims) => runRegulatoryVerifierAgent({
    title: draft.title,
    excerpt: draft.excerpt,
    content: draft.content,
    sources: draft.editorialManifest.sources,
    priorClaims,
    webSearch: false,
    stage: "initial",
  }),
});

const preCopyVerified = initialRegulatoryReview.passed
  && initialRegulatoryReview.claims.every((claim) => claim.verdict === "verified");
if (!preCopyVerified) {
  const hash = contentHash(draft);
  const issues = [
    ...initialRegulatoryReview.issues,
    ...initialRegulatoryReview.claims
      .filter((claim) => claim.verdict !== "verified")
      .map((claim) => `${claim.verdict}: ${claim.text}`),
  ];
  draft.editorialManifest.status = "blocked";
  draft.editorialManifest.claims = initialRegulatoryReview.claims;
  draft.editorialManifest.reviews.push(makeAgentReview({
    role: "regulatory-verifier-agent",
    model: EDITORIAL_MODELS.regulatoryInitial,
    promptVersion: EDITORIAL_PROMPT_VERSION,
    passed: false,
    issues,
    hash,
  }));
  draft.editorialManifest.headApproval = makeHeadApproval({
    approved: false,
    hash,
    model: EDITORIAL_MODELS.head,
    promptVersion: EDITORIAL_PROMPT_VERSION,
    rationale: `Evidence repair exhausted without full verification: ${issues.slice(0, 3).join("; ")}`,
  });
  if (!dryRun) writeFileSync(draftPath, `${JSON.stringify(draft, null, 2)}\n`, "utf8");
  console.log(JSON.stringify({ slug, approved: false, stage: "evidence-repair", issues, repairHistory: draft.editorialManifest.repairHistory }, null, 2));
  process.exit(2);
}

const preCopyHash = contentHash(draft);
console.log(`[review:${slug}] stage=copy-editor start`);
const preCopySnapshot = {
  title: draft.title,
  seoTitle: draft.seoTitle,
  excerpt: draft.excerpt,
  content: draft.content,
  readTime: draft.readTime,
};
const protectedEntityNames = [...new Set(draft.sourceRecords.map((record) => record.firm_individual).filter(Boolean))];
const confirmedFacts = confirmedFactsFor(draft.sourceRecords);
const applyCopyReview = (review: { revisedTitle: string; revisedExcerpt: string; revisedContent: string }) => {
  draft.title = normaliseToHouseStyle(review.revisedTitle);
  draft.excerpt = normaliseToHouseStyle(review.revisedExcerpt);
  draft.content = preserveAboutDataContract(removeFalseUnverifiedRemarks(normaliseToHouseStyle(review.revisedContent), draft.sourceRecords), draft.sourceRecords);
  draft.seoTitle = `${draft.title} | RegActions`;
  draft.readTime = `${Math.ceil(draft.content.split(/\s+/).filter(Boolean).length / 200)} min read`;
};
const editCopy = (text: { title: string; excerpt: string; content: string }, mandatoryCorrections: string[], earlier?: Pick<CopyReview, "issues" | "wordsAtFault">) => runCopyEditorAgent({
  title: text.title, excerpt: text.excerpt, content: text.content,
  minimumWords: articleWordRange.minimumWords, protectedEntityNames, confirmedFacts, mandatoryCorrections, earlier,
});
/** Faults that rules can find in the text, for the copy editor to put right. */
const knownFaults = (content: string) => [...courtOrderIssues(content, draft.sourceRecords), ...retoldCases(content, draft.sourceRecords)];
const startingFaults = knownFaults(draft.content);
if (startingFaults.length > 0) log(`stage=copy-editor corrections=${startingFaults.length}`);
let copyReview = await editCopy(draft, startingFaults);
console.log(`[review:${slug}] stage=copy-editor complete passed=${copyReview.passed}`);
const leftOver = [...copyReview.issues, ...knownFaults(copyReview.revisedContent)];
if (leftOver.length > 0) {
  // Whatever it could not settle goes back once, in its own revision. The verifier reads the result either way.
  log(`stage=copy-editor second-pass reason=${leftOver.join("; ")}`);
  const revision = { title: copyReview.revisedTitle, excerpt: copyReview.revisedExcerpt, content: copyReview.revisedContent };
  copyReview = withoutWordsAtFault(await editCopy(revision, leftOver, copyReview), excerptFromArticle);
  log(`stage=copy-editor second-pass complete passed=${copyReview.passed}`);
}
if (copyReview.passed) {
  applyCopyReview(copyReview);
  const copySafetyReport = runQualityGate(draft, draft.sourceRecords, articleWordRange);
  if (!copySafetyReport.passed) {
    const safetyIssues = copySafetyReport.checks
      .filter((check) => !check.passed)
      .map((check) => `Copy safety gate: ${check.name}: ${check.message}`);
    Object.assign(draft, preCopySnapshot);
    console.log(`[review:${slug}] stage=copy-editor safety-retry start`);
    copyReview = withoutWordsAtFault(await editCopy(draft, [...safetyIssues, ...startingFaults]), excerptFromArticle);
    console.log(`[review:${slug}] stage=copy-editor safety-retry complete passed=${copyReview.passed}`);
    if (copyReview.passed) {
      applyCopyReview(copyReview);
      const retrySafetyReport = runQualityGate(draft, draft.sourceRecords, articleWordRange);
      if (!retrySafetyReport.passed) {
        const retryIssues = retrySafetyReport.checks
          .filter((check) => !check.passed)
          .map((check) => `Copy safety gate after retry: ${check.name}: ${check.message}`);
        Object.assign(draft, preCopySnapshot);
        const restoredSafetyReport = runQualityGate(draft, draft.sourceRecords, articleWordRange);
        if (restoredSafetyReport.passed) {
          copyReview = {
            passed: true,
            issues: [],
            wordsAtFault: [],
            revisedTitle: draft.title,
            revisedExcerpt: draft.excerpt,
            revisedContent: draft.content,
          };
          console.log(`[review:${slug}] stage=copy-editor fallback=verified-original reason=${retryIssues.join("; ")}`);
        } else {
          copyReview = {
            ...copyReview,
            passed: false,
            issues: retryIssues,
          };
        }
      }
    }
  }
}
if (!copyReview.passed) Object.assign(draft, preCopySnapshot);

let hash = contentHash(draft);
draft.editorialManifest.contentHash = hash;

let regulatoryReview = initialRegulatoryReview;
const verifyFinalText = async () => {
  console.log(`[review:${slug}] stage=post-copy-regulatory start`);
  const readFinalText = (priorClaims = initialRegulatoryReview.claims) => runRegulatoryVerifierAgent({
    title: draft.title,
    excerpt: draft.excerpt,
    content: draft.content,
    sources: draft.editorialManifest.sources,
    priorClaims,
    webSearch: false,
    stage: "post-copy",
  });
  regulatoryReview = await cutUnsupportedClaims({
    draft, passesQuality, log, verify: readFinalText, maxRounds: 2, review: await readFinalText(),
  });
  hash = contentHash(draft);
  console.log(`[review:${slug}] stage=post-copy-regulatory complete passed=${regulatoryReview.passed} claims=${regulatoryReview.claims.length}`);
};
if (copyReview.passed) {
  await verifyFinalText();
} else {
  console.log(`[review:${slug}] stage=post-copy-regulatory skipped reason=copy-rejected`);
}
draft.editorialManifest.claims = regulatoryReview.claims;

if (textOnly) {
  const textQualityReport = runQualityGate(draft, draft.sourceRecords, articleWordRange);
  const textDeterministicIssues = getDeterministicEditorialIssues({
    article: draft,
    sources: draft.editorialManifest.sources,
    claims: draft.editorialManifest.claims,
    charts: draft.editorialManifest.charts,
    images: draft.editorialManifest.images,
    articleType: draft.articleType,
    records: draft.sourceRecords,
    requireImageApproval: false,
  });
  const initialPassed = initialRegulatoryReview.passed
    && initialRegulatoryReview.claims.every((claim) => claim.verdict === "verified");
  const postCopyPassed = regulatoryReview.passed
    && regulatoryReview.claims.every((claim) => claim.verdict === "verified");
  const textApproved = initialPassed
    && copyReview.passed
    && postCopyPassed
    && textQualityReport.passed
    && textDeterministicIssues.length === 0;
  draft.editorialManifest.reviews = [
    makeAgentReview({
      role: "regulatory-verifier-agent",
      model: EDITORIAL_MODELS.regulatoryInitial,
      promptVersion: EDITORIAL_PROMPT_VERSION,
      passed: initialPassed,
      issues: initialRegulatoryReview.issues.map((issue) => `Initial review: ${issue}`),
      hash: preCopyHash,
    }),
    makeAgentReview({
      role: "copy-editor-agent",
      model: EDITORIAL_MODELS.copy,
      promptVersion: EDITORIAL_PROMPT_VERSION,
      passed: copyReview.passed,
      issues: copyReview.issues,
      hash,
    }),
    makeAgentReview({
      role: "regulatory-verifier-agent",
      model: EDITORIAL_MODELS.regulatoryFinal,
      promptVersion: EDITORIAL_PROMPT_VERSION,
      passed: postCopyPassed,
      issues: regulatoryReview.issues.map((issue) => `Post-copy review: ${issue}`),
      hash,
    }),
  ];
  draft.editorialManifest.status = textApproved ? "quality_passed" : "blocked";
  draft.qualityReport = textQualityReport;
  if (!dryRun) writeFileSync(draftPath, `${JSON.stringify(draft, null, 2)}\n`, "utf8");
  console.log(JSON.stringify({
    slug,
    textApproved,
    dryRun,
    qualityScore: textQualityReport.score,
    deterministicIssues: textDeterministicIssues,
    repairs: draft.editorialManifest.repairHistory || [],
    reviews: draft.editorialManifest.reviews,
  }, null, 2));
  process.exit(textApproved ? 0 : 2);
}

/** Everything after the text is settled: pictures, brief, quality checks and the head editor. */
const decide = async (corrections: string[]) => {
  const visualReview = reviewGeneratedVisuals(draft.editorialManifest.charts, draft.editorialManifest.images, draft.sourceRecords);

  console.log(`[review:${slug}] stage=brief start`);
  const { brief, issues: briefIssues } = await runBriefAgent(draft, draft.sourceRecords, { corrections, previous: corrections.length > 0 ? draft.brief : undefined });
  draft.brief = brief;
  console.log(`[review:${slug}] stage=brief complete passed=${briefIssues.length === 0}`);

  const qualityReport = runQualityGate(draft, draft.sourceRecords, articleWordRange);
  const deterministicIssues = getDeterministicEditorialIssues({
    article: draft,
    sources: draft.editorialManifest.sources,
    claims: draft.editorialManifest.claims,
    charts: draft.editorialManifest.charts,
    images: draft.editorialManifest.images,
    articleType: draft.articleType,
    records: draft.sourceRecords,
  });
  if (!initialRegulatoryReview.passed || initialRegulatoryReview.claims.some((claim) => claim.verdict !== "verified")) {
    deterministicIssues.push("Initial Regulatory Verifier review did not fully pass before copy editing");
  }
  deterministicIssues.push(...visualReview.issues, ...courtOrderIssues(draft.content, draft.sourceRecords), ...briefIssues.map((issue) => `Brief: ${issue}`));
  if (!qualityReport.passed) {
    deterministicIssues.push(
      ...qualityReport.checks.filter((check) => !check.passed).map((check) => `${check.name}: ${check.message}`),
    );
  }

  const reviews = [
    makeAgentReview({
      role: "regulatory-verifier-agent",
      model: EDITORIAL_MODELS.regulatoryInitial,
      promptVersion: EDITORIAL_PROMPT_VERSION,
      passed: initialRegulatoryReview.passed && initialRegulatoryReview.claims.every((claim) => claim.verdict === "verified"),
      issues: initialRegulatoryReview.issues.map((issue) => `Initial review: ${issue}`),
      hash: preCopyHash,
    }),
    makeAgentReview({
      role: "regulatory-verifier-agent",
      model: EDITORIAL_MODELS.regulatoryFinal,
      promptVersion: EDITORIAL_PROMPT_VERSION,
      passed: regulatoryReview.passed && regulatoryReview.claims.every((claim) => claim.verdict === "verified"),
      issues: regulatoryReview.issues.map((issue) => `Post-copy review: ${issue}`),
      hash,
    }),
    makeAgentReview({
      role: "copy-editor-agent",
      model: EDITORIAL_MODELS.copy,
      promptVersion: EDITORIAL_PROMPT_VERSION,
      passed: copyReview.passed,
      issues: copyReview.issues,
      hash,
    }),
    makeAgentReview({
      role: "visual-editor-agent",
      model: "rule-check",
      promptVersion: EDITORIAL_PROMPT_VERSION,
      passed: visualReview.passed,
      issues: visualReview.issues,
      hash,
    }),
  ];
  draft.editorialManifest.reviews = reviews;

  const headDecision = await runHeadEditorialAgent({
    article: draft,
    regulatoryReview,
    copyReview,
    visualReview,
    brief,
    officialRecords: confirmedFacts,
    deterministicIssues,
  });
  const allGatesPass = deterministicIssues.length === 0 && reviews.every((review) => review.passed);
  const approved = allGatesPass && headDecision.status === "approved" && headDecision.blockingIssues.length === 0;

  draft.editorialManifest.headApproval = makeHeadApproval({
    approved,
    hash,
    model: EDITORIAL_MODELS.head,
    promptVersion: EDITORIAL_PROMPT_VERSION,
    rationale: headDecision.rationale,
  });
  draft.editorialManifest.reviews.push(makeAgentReview({
    role: "head-editorial-agent",
    model: EDITORIAL_MODELS.head,
    promptVersion: EDITORIAL_PROMPT_VERSION,
    passed: approved,
    issues: [...headDecision.blockingIssues, ...deterministicIssues],
    hash,
  }));
  draft.editorialManifest.status = approved ? "head_approved" : "blocked";
  draft.qualityReport = qualityReport;
  // A refusal always says why, if only in its rationale.
  const blockingIssues = headDecision.blockingIssues.length > 0 || approved ? headDecision.blockingIssues : [headDecision.rationale];
  return { approved, gatesPass: allGatesPass, blockingIssues, deterministicIssues };
};

const correctFromHead = async (issues: string[]) => {
  const before = { title: draft.title, seoTitle: draft.seoTitle, excerpt: draft.excerpt, content: draft.content, readTime: draft.readTime };
  const standing = { copyReview, regulatoryReview, hash };
  const corrected = withoutWordsAtFault(await editCopy(draft, issues), excerptFromArticle);
  if (corrected.passed) {
    applyCopyReview(corrected);
    if (runQualityGate(draft, draft.sourceRecords, articleWordRange).passed) {
      copyReview = corrected;
      await verifyFinalText();
      draft.editorialManifest.contentHash = hash;
      draft.editorialManifest.claims = regulatoryReview.claims;
      if (regulatoryReview.passed && regulatoryReview.claims.every((claim) => claim.verdict === "verified")) return true;
    }
  }
  Object.assign(draft, before);
  ({ copyReview, regulatoryReview, hash } = standing);
  draft.editorialManifest.contentHash = hash;
  draft.editorialManifest.claims = regulatoryReview.claims;
  return false;
};

const { approved, deterministicIssues } = await decideWithCorrections({ decide, correct: correctFromHead, log });

if (!dryRun) {
  writeFileSync(draftPath, `${JSON.stringify(draft, null, 2)}\n`, "utf8");
}

console.log(JSON.stringify({
  slug,
  approved,
  dryRun,
  contentHash: hash,
  deterministicIssues,
  reviews: draft.editorialManifest.reviews,
  headApproval: draft.editorialManifest.headApproval,
}, null, 2));

if (!approved) process.exitCode = 2;

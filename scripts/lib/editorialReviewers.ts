/** The copy editor, visual editor and head editor. Drafting and evidence checks are in editorialAgents.ts. */
import OpenAI from "openai";
import { zodResponseFormat, zodTextFormat } from "openai/helpers/zod";
import type { ChartSpec, ImageSpec } from "../../src/types/editorial.js";
import {
  CopyReviewSchema,
  HeadEditorialDecisionSchema,
  VisualReviewSchema,
  type CopyReview,
  type GeneratedArticle,
  type HeadEditorialDecision,
  type RegulatoryReview,
  type VisualReview,
} from "./editorialSchemas.js";
import { EDITORIAL_MODELS, getClient, getEditorialProvider, retryStructured, runStructured, samplingFor } from "./editorialRuntime.js";

export async function runCopyEditorAgent({
  title,
  excerpt,
  content,
  protectedEntityNames = [],
  mandatoryCorrections = [],
}: {
  title: string;
  excerpt: string;
  content: string;
  protectedEntityNames?: string[];
  mandatoryCorrections?: string[];
}): Promise<CopyReview> {
  return retryStructured(() => runStructured({
    model: EDITORIAL_MODELS.copy,
    name: "regactions_copy_review",
    schema: CopyReviewSchema,
    maxTokens: 4_000,
    temperature: 0.1,
    reasoningEffort: "none",
    developer: `You are the independent RegActions Copy Editor. Use UK English. Never use an em dash. The revised title must be no more than 70 characters and the revised excerpt must be 120 to 220 characters and end as a complete sentence. The voice is 60% senior-regulator restraint and 40% strategy-consulting clarity: precise, sober and evidence-led, with answer-first synthesis, clear structure and actionable implications. Do not add, remove or reinterpret facts, amounts, dates, entities or source claims. Preserve every protected firm or individual name verbatim, including long formal entity labels. Preserve the six section headings and five or six Markdown bullets under Key Takeaways. Remove filler, generic advice, hype, first person, hedging and American spelling. Revise until every safely fixable style issue has been corrected. The passed field and issues list must assess the revised output, not the input. Return passed=true and an empty issues list when the revised output meets this contract. Return passed=false only for an issue that cannot be fixed without changing evidence, and explain only those remaining blockers.`,
    user: JSON.stringify({ title, excerpt, content, protectedEntityNames, mandatoryCorrections }),
  }), 4);
}

export async function runVisualEditorAgent({
  charts,
  images,
  sourceIds,
  candidateImages = [],
}: {
  charts: ChartSpec[];
  images: ImageSpec[];
  sourceIds: string[];
  candidateImages?: Array<{ id: string; dataUrl: string }>;
}): Promise<VisualReview> {
  const developer = `You are the RegActions Visual Editor. Approve only visuals that are accurate, useful and accessible. Numerical charts must be code-generated from verified record IDs. Review every supplied AI candidate image itself, not only its prompt. The no-text rule applies only to images whose generatedBy value is openrouter-image. Satori covers are deterministic branded title cards and are intentionally permitted to display the article title. AI illustrations must be non-factual, must not imitate official notices, and must not contain regulator logos, firm photographs, embedded text or numerical claims. Every visual requires useful alt text. Return the exact IDs of every image and chart you approve.`;
  if (candidateImages.length === 0) {
    return retryStructured(() => runStructured({
      model: EDITORIAL_MODELS.visual,
      name: "regactions_visual_review",
      schema: VisualReviewSchema,
      developer,
      user: JSON.stringify({ charts, images, sourceIds }),
    }));
  }

  if (getEditorialProvider() === "openrouter") {
    return retryStructured(async () => {
      const response = await getClient().chat.completions.parse({
        model: EDITORIAL_MODELS.visual,
        messages: [
          { role: "system", content: `${developer}\n\nReturn a JSON object that exactly matches the supplied JSON schema.` },
          {
            role: "user",
            content: [
              { type: "text", text: JSON.stringify({ charts, images, sourceIds, candidateImageIds: candidateImages.map((image) => image.id) }) },
              ...candidateImages.map((image) => ({ type: "image_url" as const, image_url: { url: image.dataUrl, detail: "high" as const } })),
            ],
          },
        ],
        response_format: zodResponseFormat(VisualReviewSchema, "regactions_visual_review"),
        ...samplingFor(EDITORIAL_MODELS.visual, 0.1),
        max_tokens: 4_000,
        plugins: [{ id: "response-healing" }],
      } as unknown as Parameters<OpenAI["chat"]["completions"]["parse"]>[0]);
      if (!response.choices[0]?.message.parsed) throw new Error("regactions_visual_review returned no structured output");
      return response.choices[0].message.parsed as VisualReview;
    });
  }

  return retryStructured(async () => {
    const response = await getClient().responses.parse({
      model: EDITORIAL_MODELS.visual,
      input: [
        { role: "developer", content: developer },
        {
          role: "user",
          content: [
            { type: "input_text", text: JSON.stringify({ charts, images, sourceIds, candidateImageIds: candidateImages.map((image) => image.id) }) },
            ...candidateImages.map((image) => ({ type: "input_image" as const, image_url: image.dataUrl, detail: "high" as const })),
          ],
        },
      ],
      text: { format: zodTextFormat(VisualReviewSchema, "regactions_visual_review") },
    });
    if (!response.output_parsed) throw new Error("regactions_visual_review returned no structured output");
    return response.output_parsed;
  });
}

export async function runHeadEditorialAgent({
  article,
  regulatoryReview,
  copyReview,
  visualReview,
  deterministicIssues,
}: {
  article: GeneratedArticle;
  regulatoryReview: RegulatoryReview;
  copyReview: CopyReview;
  visualReview: VisualReview;
  deterministicIssues: string[];
}): Promise<HeadEditorialDecision> {
  return retryStructured(() => runStructured({
    model: EDITORIAL_MODELS.head,
    name: "regactions_head_editorial_decision",
    schema: HeadEditorialDecisionSchema,
    developer: `You are the Head Editorial Agent and final editorial authority for RegActions. Approve only when the regulatory verifier, copy editor, visual editor and deterministic gates all pass. Treat those supplied reviews and deterministic issues as the authoritative gate results; do not invent a new evidence-coverage failure merely because the final regulatory review does not repeat every article sentence as a separate claim. You cannot waive unsupported evidence, ambiguous action types, publication of unverified monetary figures, UK-English failures, em dashes, visual provenance failures or content-hash mismatches when a supplied review or deterministic gate identifies them. A statement that an amount is unavailable or not verified is a transparent missing-data disclosure, not publication of an unverified monetary figure, provided no unverified number is stated. If any genuine supplied issue exists, reject and identify the blockers.`,
    user: JSON.stringify({
      article: headEditorialArticlePayload(article),
      regulatoryReview,
      copyReview,
      visualReview,
      deterministicIssues,
    }),
  }));
}

export function headEditorialArticlePayload(article: GeneratedArticle) {
  return {
    title: article.title,
    excerpt: article.excerpt,
    keywords: article.keywords,
    content: article.content,
  };
}

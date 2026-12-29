/** The models the editorial engine calls, and one way of calling them that always returns checked JSON. */
import OpenAI from "openai";
import { zodResponseFormat, zodTextFormat } from "openai/helpers/zod";
import type { ZodType } from "zod";

export const EDITORIAL_PROMPT_VERSION = "regactions-editorial-v2.1";

export type EditorialProvider = "openai" | "openrouter";

export function getEditorialProvider(): EditorialProvider {
  const configured = process.env.EDITORIAL_PROVIDER?.trim().toLowerCase();
  if (configured === "openai" || configured === "openrouter") return configured;
  if (process.env.OPENROUTER_API_KEY?.trim()) return "openrouter";
  return "openai";
}

const OPENAI_DEFAULT_MODELS = {
  drafting: "gpt-5.5",
  regulatoryInitial: "gpt-5.5",
  regulatoryFinal: "gpt-5.5",
  copy: "gpt-5.4-mini",
  visual: "gpt-5.4-mini",
  head: "gpt-5.5",
} as const;

const OPENROUTER_DEFAULT_MODELS = {
  drafting: "deepseek/deepseek-v3.2",
  regulatoryInitial: "mistralai/mistral-small-3.2-24b-instruct",
  regulatoryFinal: "openai/gpt-4.1-mini",
  copy: "anthropic/claude-haiku-5.5",
  visual: "anthropic/claude-haiku-5.5",
  head: "anthropic/claude-haiku-5.5",
} as const;

function defaultModel(role: keyof typeof OPENAI_DEFAULT_MODELS): string {
  return getEditorialProvider() === "openrouter"
    ? OPENROUTER_DEFAULT_MODELS[role]
    : OPENAI_DEFAULT_MODELS[role];
}

export const EDITORIAL_MODELS = {
  get drafting() { return process.env.EDITORIAL_DRAFT_MODEL?.trim() || defaultModel("drafting"); },
  get regulatoryInitial() {
    return process.env.EDITORIAL_INITIAL_REGULATORY_MODEL?.trim()
      || process.env.EDITORIAL_REGULATORY_MODEL?.trim()
      || defaultModel("regulatoryInitial");
  },
  get regulatoryFinal() {
    return process.env.EDITORIAL_FINAL_REGULATORY_MODEL?.trim()
      || process.env.EDITORIAL_REGULATORY_MODEL?.trim()
      || defaultModel("regulatoryFinal");
  },
  get copy() { return process.env.EDITORIAL_COPY_MODEL?.trim() || defaultModel("copy"); },
  get visual() { return process.env.EDITORIAL_VISUAL_MODEL?.trim() || defaultModel("visual"); },
  get head() { return process.env.EDITORIAL_HEAD_MODEL?.trim() || defaultModel("head"); },
} as const;

let openAiClient: OpenAI | null = null;
let openRouterClient: OpenAI | null = null;

export function normaliseEditorialExcerpt(value: string, maxLength = 220) {
  const excerpt = value.trim();
  const currencyFragment = /\b(?:GBP|USD|EUR|AUD|NZD|CAD|CHF|SGD|HKD)\s+\d+\.$/.test(excerpt);
  if (excerpt.length <= maxLength && /[.!?]$/.test(excerpt) && !/\.\.\.$/.test(excerpt) && !currencyFragment) return excerpt;
  const bounded = excerpt.slice(0, maxLength);
  let sentenceEnd = -1;
  for (let index = 0; index < bounded.length; index++) {
    const character = bounded[index];
    if (character === "!" || character === "?") sentenceEnd = index;
    const endsCurrencyFragment = /\b(?:GBP|USD|EUR|AUD|NZD|CAD|CHF|SGD|HKD)\s+\d+\.$/.test(excerpt.slice(0, index + 1));
    const partOfEllipsis = excerpt[index - 1] === "." || excerpt[index + 1] === ".";
    if (character === "."
      && !(/\d/.test(excerpt[index - 1] || "") && /\d/.test(excerpt[index + 1] || ""))
      && !endsCurrencyFragment
      && !partOfEllipsis) {
      sentenceEnd = index;
    }
  }
  if (sentenceEnd >= 119) return bounded.slice(0, sentenceEnd + 1);
  const clauseEnd = Math.max(bounded.lastIndexOf(","), bounded.lastIndexOf(";"));
  if (clauseEnd >= 119) return `${bounded.slice(0, clauseEnd).replace(/[,:;\s.]+$/, "")}.`;
  return `${bounded.slice(0, maxLength - 1).replace(/\s+\S*$/, "").replace(/[,:;\s.]+$/, "")}.`;
}

export function getClient() {
  const provider = getEditorialProvider();
  if (provider === "openrouter") {
    const trialMode = process.env.EDITORIAL_TRIAL_MODE?.trim().toLowerCase() === "true";
    const approved = process.env.EDITORIAL_OPENROUTER_APPROVED?.trim().toLowerCase() === "true";
    if (!trialMode && !approved) {
      throw new Error("OpenRouter editorial generation is not approved; use --trial or set EDITORIAL_OPENROUTER_APPROVED=true after model acceptance");
    }
    const apiKey = process.env.OPENROUTER_API_KEY?.trim();
    if (!apiKey) throw new Error("OPENROUTER_API_KEY is required when EDITORIAL_PROVIDER=openrouter");
    openRouterClient ??= new OpenAI({
      apiKey,
      baseURL: "https://openrouter.ai/api/v1",
      timeout: 180_000,
      defaultHeaders: {
        "HTTP-Referer": "https://regactions.com",
        "X-Title": "RegActions Editorial Engine",
      },
    });
    return openRouterClient;
  }

  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) throw new Error("OPENAI_API_KEY is required when EDITORIAL_PROVIDER=openai");
  openAiClient ??= new OpenAI({ apiKey });
  return openAiClient;
}

type RejectedMetadata = {
  title?: string;
  excerpt?: string;
  keywords?: string[];
};

export class MetadataRepairSchemaError extends Error {
  readonly metadata: RejectedMetadata;
  readonly observedLengths: { title: number | null; excerpt: number | null; keywords: number | null };

  constructor(candidate: unknown, validationSummary: string) {
    super(`regactions_metadata_repair returned invalid metadata (${validationSummary || "schema mismatch"})`);
    this.name = "MetadataRepairSchemaError";
    const source = candidate && typeof candidate === "object" && !Array.isArray(candidate)
      ? candidate as Record<string, unknown>
      : {};
    const title = typeof source.title === "string" ? source.title : undefined;
    const excerpt = typeof source.excerpt === "string" ? source.excerpt : undefined;
    const rawKeywords = Array.isArray(source.keywords)
      ? source.keywords
      : typeof source.keywords === "string"
        ? source.keywords.split(",")
        : undefined;
    const keywords = rawKeywords?.slice(0, 8).map((keyword) => String(keyword).slice(0, 120));
    this.metadata = {
      ...(title === undefined ? {} : { title: title.slice(0, 250) }),
      ...(excerpt === undefined ? {} : { excerpt: excerpt.slice(0, 500) }),
      ...(keywords === undefined ? {} : { keywords }),
    };
    this.observedLengths = {
      title: title?.length ?? null,
      excerpt: excerpt?.length ?? null,
      keywords: rawKeywords?.length ?? null,
    };
  }
}

function metadataValidationSummary(error: { issues: Array<{ path: PropertyKey[]; message: string }> }) {
  return error.issues
    .slice(0, 5)
    .map((issue) => `${issue.path.join(".") || "root"}: ${issue.message}`)
    .join("; ");
}

/** Claude Haiku 5.5 does not take a temperature. */
export function samplingFor(model: string, temperature: number) {
  return model.startsWith("anthropic/") ? {} : { temperature };
}

export async function runStructured<T>({
  model,
  name,
  schema,
  developer,
  user,
  webSearch = false,
  maxTokens = 12_000,
  temperature = 0.1,
  reasoningEffort = "low",
}: {
  model: string;
  name: string;
  schema: ZodType<T>;
  developer: string;
  user: string;
  webSearch?: boolean;
  maxTokens?: number;
  temperature?: number;
  reasoningEffort?: "none" | "minimal" | "low" | "medium" | "high";
}): Promise<T> {
  if (getEditorialProvider() === "openrouter") {
    const plugins = [
      ...(webSearch ? [{ id: "web", engine: "exa", max_results: 5 }] : []),
      { id: "response-healing" },
    ];
    const completion = await getClient().chat.completions.create({
      model,
      messages: [
        { role: "system", content: `${developer}\n\nReturn a JSON object that exactly matches the supplied JSON schema.` },
        { role: "user", content: user },
      ],
      response_format: zodResponseFormat(schema, name),
      ...samplingFor(model, temperature),
      max_tokens: maxTokens,
      reasoning: { effort: reasoningEffort },
      plugins,
    } as unknown as Parameters<OpenAI["chat"]["completions"]["create"]>[0]) as unknown as {
      choices: Array<{ message: { content: string | null } }>;
    };
    const raw = completion.choices[0]?.message.content;
    if (!raw) throw new Error(`${name} returned no structured output`);

    let decoded: unknown;
    try {
      decoded = JSON.parse(raw);
    } catch {
      throw new Error(`${name} returned invalid JSON`);
    }

    const object = decoded && typeof decoded === "object" && !Array.isArray(decoded)
      ? decoded as Record<string, unknown>
      : null;
    const candidates = [
      decoded,
      object?.[name],
      object?.article,
      object?.result,
      object?.output,
    ].filter((candidate) => candidate !== undefined);
    if (object) {
      const caseNormalised = Object.fromEntries(
        Object.entries(object).map(([key, value]) => [key.toLowerCase(), value]),
      ) as Record<string, unknown>;
      if (typeof caseNormalised.keywords === "string") {
        caseNormalised.keywords = caseNormalised.keywords
          .split(",")
          .map((keyword) => keyword.trim())
          .filter(Boolean);
      }
      candidates.push(caseNormalised);
      // Metadata repair must rewrite invalid copy rather than silently truncate
      // it: a cut can alter a date, entity name or the meaning of an excerpt.
      if (name !== "regactions_metadata_repair" && typeof object.excerpt === "string") {
        const excerpt = normaliseEditorialExcerpt(object.excerpt);
        if (excerpt !== object.excerpt.trim()) candidates.push({ ...object, excerpt });
      }
      const sectionKey = name.match(/(?:section|repair)_(overview|actions|analysis|implications|takeaways|data)$/)?.[1];
      const sectionText = object.sectionText
        ?? object.section_text
        ?? object.sectionContent
        ?? object.section_content
        ?? object.markdown
        ?? object.content
        ?? object.text;
      if (sectionKey && typeof sectionText === "string") {
        candidates.push({ key: sectionKey, markdown: sectionText });
      }
      if (name === "regactions_regulatory_review") {
        const rawClaims = Array.isArray(object.claims) ? object.claims : [];
        const rawIssues = Array.isArray(object.issues)
          ? object.issues.filter((issue): issue is string => typeof issue === "string")
          : [];
        candidates.push({
          ...object,
          passed: rawClaims.length > 0 ? object.passed : false,
          issues: rawClaims.length > 0 ? rawIssues : [...rawIssues, "Verifier returned no material claims; targeted evidence repair is required."],
          claims: rawClaims.map((claim) => {
            if (!claim || typeof claim !== "object") return claim;
            const rawClaim = claim as Record<string, unknown>;
            const lowerClaim = Object.fromEntries(
              Object.entries(rawClaim).map(([key, value]) => [key.toLowerCase().replace(/_/g, ""), value]),
            ) as Record<string, unknown>;
            const allowedKinds = ["action_type", "amount", "date", "finding", "entity", "context", "analysis"];
            return {
              id: typeof lowerClaim.id === "string" ? lowerClaim.id : `incomplete_claim_${rawClaims.indexOf(claim)}`,
              text: typeof lowerClaim.text === "string" ? lowerClaim.text : "Verifier returned an incomplete material claim.",
              kind: allowedKinds.includes(String(lowerClaim.kind)) ? lowerClaim.kind : "context",
              sourceIds: Array.isArray(lowerClaim.sourceids) ? lowerClaim.sourceids : [],
              recordIds: Array.isArray(lowerClaim.recordids) ? lowerClaim.recordids : [],
              verdict: ["verified", "ambiguous", "unsupported"].includes(String(lowerClaim.verdict))
                ? lowerClaim.verdict
                : "ambiguous",
              verifier: "regulatory-verifier-agent",
              notes: typeof lowerClaim.notes === "string"
                ? lowerClaim.notes
                : "Verifier returned an incomplete claim; targeted evidence repair is required.",
            };
          }),
        });
      }
      if (name === "regactions_copy_review" && typeof object.revisedExcerpt === "string") {
        const revisedExcerpt = normaliseEditorialExcerpt(object.revisedExcerpt);
        candidates.push({ ...object, revisedExcerpt });
        if (typeof object.revisedTitle === "string") {
          const compactTitle = object.revisedTitle.replace(/\s+/g, " ").trim();
          const revisedTitle = compactTitle.length <= 70
            ? compactTitle
            : compactTitle.slice(0, 70).replace(/\s+\S*$/, "").replace(/[,:;\s]+$/, "");
          candidates.push({ ...object, revisedTitle, revisedExcerpt });
        }
      }
    }
    let validationSummary = "";
    let rejectedCandidate: unknown;
    let fewestValidationIssues = Number.POSITIVE_INFINITY;
    for (const candidate of candidates) {
      const parsed = schema.safeParse(candidate);
      if (parsed.success) return parsed.data;
      if (parsed.error.issues.length < fewestValidationIssues) {
        fewestValidationIssues = parsed.error.issues.length;
        validationSummary = parsed.error.issues
          .slice(0, 5)
          .map((issue) => `${issue.path.join(".") || "root"}: ${issue.message}`)
          .join("; ");
        rejectedCandidate = candidate;
      }
    }

    if (name === "regactions_metadata_repair") {
      throw new MetadataRepairSchemaError(rejectedCandidate ?? object ?? decoded, validationSummary);
    }

    const keys = object ? Object.keys(object).slice(0, 10).join(", ") : typeof decoded;
    const trailingClaimPreview = name === "regactions_regulatory_review" && object && Array.isArray(object.claims)
      ? `; trailing claim: ${JSON.stringify(object.claims[object.claims.length - 1]).slice(0, 500)}`
      : "";
    throw new Error(`${name} returned JSON with the wrong shape (top-level: ${keys || "empty object"}; ${validationSummary || "schema mismatch"}${trailingClaimPreview})`);
  }

  const responseInput: OpenAI.Responses.ResponseCreateParamsNonStreaming = {
    model,
    input: [
      { role: "developer", content: developer },
      { role: "user", content: user },
    ],
    tools: webSearch ? [{ type: "web_search" }] : undefined,
    max_output_tokens: maxTokens,
    text: { format: zodTextFormat(schema, name) },
    stream: false,
  };

  if (name === "regactions_metadata_repair") {
    const response = await getClient().responses.create({ ...responseInput, stream: false });
    let decoded: unknown;
    try {
      decoded = JSON.parse(response.output_text || "");
    } catch {
      throw new MetadataRepairSchemaError(undefined, "invalid JSON");
    }
    const parsed = schema.safeParse(decoded);
    if (!parsed.success) {
      throw new MetadataRepairSchemaError(decoded, metadataValidationSummary(parsed.error));
    }
    return parsed.data;
  }

  const response = await getClient().responses.parse(responseInput);

  if (!response.output_parsed) {
    throw new Error(`${name} returned no structured output`);
  }
  return response.output_parsed;
}

export async function retryStructured<T>(operation: () => Promise<T>, attempts = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

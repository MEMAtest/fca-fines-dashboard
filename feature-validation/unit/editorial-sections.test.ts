import { describe, expect, test } from "vitest";
import type { ArticleOutline, DraftedSection, RegulatoryReview } from "../../scripts/lib/editorialSchemas.js";
import {
  SECTION_BLUEPRINTS,
  composeDraftedSections,
  getArticleLengthRepairPlan,
  metadataIssues,
  normaliseEditorialOutline,
  replaceArticleSections,
  routeRegulatoryIssuesToSections,
  splitArticleSections,
} from "../../scripts/lib/editorialSections.js";

const records = Array.from({ length: 8 }, (_, index) => ({
  id: `record-${index + 1}`,
  regulator: index % 2 === 0 ? "FCA" : "SEC",
  firm_individual: `Example Firm ${index + 1}`,
  amount_verified: index < 4,
}));

function outline(): ArticleOutline {
  return {
    title: "Evidence-Led Enforcement Analysis for Senior Boards",
    excerpt: "A source-backed analysis of recent regulatory actions, their verified findings and the practical control questions they raise for senior leaders.",
    keywords: ["enforcement", "governance", "controls", "boards", "regulation"],
    sections: SECTION_BLUEPRINTS.map((section, index) => ({
      key: section.key,
      angle: `Use official evidence to explain the ${section.heading.toLowerCase()} without unsupported predictions.`,
      sourceRecordIds: index === 0 ? ["unknown-record"] : [`record-${(index % 8) + 1}`],
    })),
  };
}

describe("section-based editorial pipeline", () => {
  test("plans evidence-checked expansion when repair drops below the article minimum", () => {
    const normalised = normaliseEditorialOutline(outline(), records);
    const content = normalised.sections.map((section) =>
      `## ${section.heading}\n\n${"Evidence sentence. ".repeat(section.key === "data" ? 20 : 80)}`
    ).join("\n\n");
    const plan = getArticleLengthRepairPlan(content, normalised);
    expect(plan).not.toBeNull();
    expect(plan?.key).not.toBe("data");
    expect(plan?.key).not.toBe("takeaways");
    expect(plan!.targetWords).toBeGreaterThan(plan!.currentWords);
  });

  test("normalises an outline to fixed budgets and valid record IDs", () => {
    const normalised = normaliseEditorialOutline(outline(), records);
    expect(normalised.sections.map((section) => section.key)).toEqual(SECTION_BLUEPRINTS.map((section) => section.key));
    expect(normalised.sections.map((section) => section.targetWords)).toEqual(SECTION_BLUEPRINTS.map((section) => section.targetWords));
    expect(normalised.sections.flatMap((section) => section.sourceRecordIds)).not.toContain("unknown-record");
    expect(new Set(normalised.sections.flatMap((section) => section.sourceRecordIds)).size).toBeGreaterThanOrEqual(5);
  });

  test("opens with the largest confirmed penalties", () => {
    const sized = records.map((record, index) => ({ ...record, amount_gbp: [5, 900, 20, 3_000, 9_999][index] ?? 0 }));
    const { sections } = normaliseEditorialOutline(outline(), sized);
    expect(sections.find((section) => section.key === "actions")!.sourceRecordIds.slice(0, 3)).toEqual(["record-4", "record-2", "record-3"]);
    const overview = sections.find((section) => section.key === "overview")!.sourceRecordIds;
    expect(overview.slice(0, 2)).toEqual(["record-4", "record-2"]);
    expect(overview.length).toBeGreaterThan(2);
  });

  test("assembles and parses six bounded Markdown sections", () => {
    const normalised = normaliseEditorialOutline(outline(), records);
    const drafted: DraftedSection[] = normalised.sections.map((section) => ({
      key: section.key,
      markdown: `${section.heading} evidence paragraph. `.repeat(20),
    }));
    const content = composeDraftedSections(normalised, drafted);
    expect(content.match(/^##\s+/gm)).toHaveLength(6);
    expect(splitArticleSections(content).map((section) => section.key)).toEqual(SECTION_BLUEPRINTS.map((section) => section.key));
  });

  test("routes unsupported verifier claims to the closest section", () => {
    const normalised = normaliseEditorialOutline(outline(), records);
    const drafted: DraftedSection[] = normalised.sections.map((section) => ({
      key: section.key,
      markdown: section.key === "actions"
        ? "The FCA imposed a verified penalty on Example Firm 1 for control failings. ".repeat(8)
        : `${section.heading} source-backed discussion. `.repeat(12),
    }));
    const content = composeDraftedSections(normalised, drafted);
    const review: RegulatoryReview = {
      passed: false,
      issues: [],
      claims: [{
        id: "claim-1",
        text: "The FCA imposed a penalty on Example Firm 1 for control failings.",
        kind: "amount",
        sourceIds: ["source:record-1"],
        recordIds: ["record-1"],
        verdict: "unsupported",
        verifier: "regulatory-verifier-agent",
      }],
    };
    const routed = routeRegulatoryIssuesToSections(content, review);
    expect(routed.has("actions")).toBe(true);
    expect(routed.get("actions")?.[0]).toContain("UNSUPPORTED");
  });

  test("sends an objection to every section that makes the claim, and to the section it names", () => {
    const normalised = normaliseEditorialOutline(outline(), records);
    const wrong = "Suri-Change had its licences withdrawn, a decision published on 30 May 2025.";
    const content = composeDraftedSections(normalised, normalised.sections.map((section) => ({
      key: section.key,
      markdown: `${section.heading} source-backed discussion of ${section.key}.${section.key === "takeaways" ? ` ${wrong}` : ""}`,
    })));
    const claim = { id: "c", text: "The Suri-Change decision was published on 30 May 2025.", kind: "date" as const, sourceIds: ["s"], recordIds: ["r"], verdict: "unsupported" as const, verifier: "regulatory-verifier-agent" as const };
    const routed = routeRegulatoryIssuesToSections(content, { passed: false, claims: [claim], issues: ["Overview: the opening is vague."] });
    expect([...routed.keys()].sort()).toEqual(["overview", "takeaways"]);
    expect(routed.get("takeaways")![0]).toContain(wrong);
  });

  test("keeps an objection to the excerpt away from the sections", () => {
    const normalised = normaliseEditorialOutline(outline(), records);
    const content = composeDraftedSections(normalised, normalised.sections.map((section) => ({ key: section.key, markdown: `${section.heading} discussion of ${section.key}.` })));
    const review = { passed: false, claims: [], issues: ["Excerpt states that FinCEN sanctioned payment institutions."] };
    expect(routeRegulatoryIssuesToSections(content, review).size).toBe(0);
    expect(metadataIssues({ title: "Payment firms", excerpt: "Three regulators acted." }, review)).toHaveLength(1);
    expect(metadataIssues({ title: "Payment firms", excerpt: "Three regulators acted." }, { claims: [], issues: ["Overview: the opening is vague."] })).toHaveLength(0);
  });

  test("replaces only the repaired section", () => {
    const normalised = normaliseEditorialOutline(outline(), records);
    const drafted: DraftedSection[] = normalised.sections.map((section) => ({
      key: section.key,
      markdown: `${section.key} original evidence. `.repeat(20),
    }));
    const content = composeDraftedSections(normalised, drafted);
    const repaired = replaceArticleSections(content, new Map([["analysis", "Repaired analysis using supported evidence only."]]));
    const sections = splitArticleSections(repaired);
    expect(sections.find((section) => section.key === "analysis")?.markdown).toBe("Repaired analysis using supported evidence only.");
    expect(sections.find((section) => section.key === "overview")?.markdown).toContain("overview original evidence");
  });
});

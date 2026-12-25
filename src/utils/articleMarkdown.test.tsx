import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { getPublicBlogArticles } from "../data/blogArticles.js";
import { RichText, renderMarkdownContent } from "./articleMarkdown.js";
import { plainText } from "./plainText.js";

const RAW_MARKS = /\*\*[^*]+\*\*|^#{2,} /m;

describe("article formatting", () => {
  it("shows bold and links instead of their marks", () => {
    const { container } = render(<RichText text="**Scale:** see [the list](/regulators/sec) or [bad](javascript:x)." />);
    expect(container.querySelector("strong")?.textContent).toBe("Scale:");
    expect(container.querySelectorAll("a")).toHaveLength(1);
    expect(container.querySelector("a")?.getAttribute("href")).toBe("/regulators/sec");
  });

  it("turns a fourth-level heading into a heading", () => {
    expect(renderMarkdownContent("#### Monzo Bank\n\nText")).toBe("<h4>Monzo Bank</h4><p>Text</p>");
  });

  it("leaves no raw marks in any published article", () => {
    for (const article of getPublicBlogArticles()) {
      const holder = document.createElement("div");
      holder.innerHTML = renderMarkdownContent(article.content ?? "");
      expect(holder.textContent, article.slug).not.toMatch(RAW_MARKS);
      const guide = article.structuredArticle;
      if (!guide) continue;
      const lines = [guide.introduction, ...guide.executiveSummary, ...guide.takeaways, ...guide.boardQuestions,
        ...guide.signals.map((s) => s.detail), ...guide.faqs.map((f) => f.answer),
        ...guide.sections.flatMap((s) => [s.intro ?? "", ...(s.paragraphs ?? []), ...(s.bullets ?? [])])];
      for (const line of lines) {
        const { container, unmount } = render(<RichText text={line} />);
        expect(container.textContent, article.slug).not.toMatch(RAW_MARKS);
        unmount();
        expect(plainText(line)).not.toMatch(RAW_MARKS);
      }
      // These are printed as plain text, so they must not carry marks at all.
      for (const line of [...guide.metrics.flatMap((m) => [m.label, m.value, m.note ?? ""]), ...guide.signals.map((s) => s.title),
        ...guide.sections.map((s) => s.heading), ...guide.faqs.map((f) => f.question),
        ...guide.sourceLinks.map((l) => l.description), ...guide.relatedLinks.map((l) => l.description)]) {
        expect(line, article.slug).not.toMatch(RAW_MARKS);
      }
    }
  });
});

import { Fragment } from "react";

const RULE = /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?$/;

function table(block: string): string {
  const rows = block.trim().split("\n");
  const ruled = rows.some((row) => RULE.test(row));
  let body = !ruled;
  let head = "";
  let lines = "";
  for (const row of rows) {
    if (RULE.test(row)) { body = true; continue; }
    const cells = row.trim().replace(/^\||\|$/g, "").split("|").map((cell) => cell.trim());
    if (body) lines += `<tr>${cells.map((cell) => `<td>${cell}</td>`).join("")}</tr>`;
    else head += `<tr>${cells.map((cell) => `<th scope="col">${cell}</th>`).join("")}</tr>`;
  }
  return `<div class="ap-table" tabindex="0" role="region" aria-label="Table"><table>${head ? `<thead>${head}</thead>` : ""}<tbody>${lines}</tbody></table></div>\n\n`;
}

/**
 * Article text is stored with light Markdown. This turns it into page content.
 * `level` is the heading level that "##" becomes, so a section can sit under the page's own headings.
 */
export function renderMarkdownContent(content: string, level = 2) {
  const heading = (marks: number) => `h${Math.min(6, level + marks - 2)}`;
  const list = (tag: "ul" | "ol") => (block: string) => `<${tag}>${block.trim().replace(/\n+/g, "")}</${tag}>\n\n`;
  const html = `${content.trim()}\n`
    .replace(/(?:^\|.+\|[ \t]*\n)+/gm, table)
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, text, href) => /^https?:\/\/(?!(?:www\.)?regactions\.com)/.test(href)
      ? `<a href="${href}" target="_blank" rel="noopener noreferrer">${text}</a>` : `<a href="${href}">${text}</a>`)
    .replace(/^(#{2,4}) (.+)$/gm, (_, marks: string, text: string) => `\n\n<${heading(marks.length)}>${text}</${heading(marks.length)}>\n\n`)
    .replace(/^[-*][ \t]+(.+)$/gm, "<li>$1</li>")
    .replace(/(?:^<li>.*<\/li>\n(?:[ \t]*\n(?=<li>))?)+/gm, list("ul"))
    .replace(/^\d+\.[ \t]+(.+)$/gm, "<li>$1</li>")
    .replace(/(?:^<li>.*<\/li>\n(?:[ \t]*\n(?=<li>))?)+/gm, list("ol"))
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");

  return html
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => (/^<(h[2-6]|table|ul|ol|div|section)\b/i.test(block) ? block : `<p>${block.replace(/\n/g, "<br />")}</p>`))
    .join("");
}

const INLINE = /(\*\*.+?\*\*|\[[^\]]+\]\([^)\s]+\))/g;

/** One line of stored text, with its **bold** and [links](url) shown as such. */
export function RichText({ text }: { text: string }) {
  return (
    <>
      {text.split(INLINE).map((part, index) => {
        if (/^\*\*.+\*\*$/.test(part)) return <strong key={index}>{part.slice(2, -2)}</strong>;
        const link = part.match(/^\[([^\]]+)\]\(((?:https?:\/\/|\/)[^)\s]+)\)$/);
        if (link) return <a key={index} href={link[2]}>{link[1]}</a>;
        return <Fragment key={index}>{part}</Fragment>;
      })}
    </>
  );
}

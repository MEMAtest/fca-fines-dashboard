import { Fragment } from "react";

/** Article text is stored with light Markdown. These turn it into page content. */
export function renderMarkdownContent(content: string) {
  const html = content
    .replace(/(\|.+\|\n)+/g, (tableBlock) => {
      const rows = tableBlock.trim().split("\n");
      let html = "<table><thead>";
      let inBody = false;
      rows.forEach((row) => {
        if (/^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?$/.test(row)) {
          html += "</thead><tbody>";
          inBody = true;
          return;
        }
        const cells = row
          .split("|")
          .filter(Boolean)
          .map((cell) => cell.trim());
        const cellTag = !inBody ? "th" : "td";
        html += `<tr>${cells.map((cell) => `<${cellTag}>${cell}</${cellTag}>`).join("")}</tr>`;
      });
      html += inBody ? "</tbody></table>" : "</thead></table>";
      return html;
    })
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>')
    .replace(/^#### (.+)$/gm, "<h4>$1</h4>")
    .replace(/^## (.+)$/gm, "<h2>$1</h2>")
    .replace(/^### (.+)$/gm, "<h3>$1</h3>")
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/^\- (.+)$/gm, "<li>$1</li>")
    .replace(/(<li>.*<\/li>\n?)+/g, "<ul>$&</ul>");

  return html
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => {
      if (/^<(h2|h3|h4|table|ul|ol|div|section)\b/i.test(block)) return block;
      return `<p>${block.replace(/\n/g, "<br />")}</p>`;
    })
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

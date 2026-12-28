import { useEffect, useState } from "react";
import { ClipboardCheck, Copy } from "lucide-react";

const key = (slug: string) => `regactions:article-checks:${slug}`;

/** Things to check, ticked off and remembered on this device only. */
export function Checklist({ slug, title, items }: { slug: string; title: string; items: string[] }) {
  const [done, setDone] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    try { setDone(JSON.parse(window.localStorage.getItem(key(slug)) || "[]") as string[]); } catch { setDone([]); }
  }, [slug]);
  const toggle = (item: string) => {
    const next = done.includes(item) ? done.filter((other) => other !== item) : [...done, item];
    setDone(next);
    try { window.localStorage.setItem(key(slug), JSON.stringify(next)); } catch { /* private browsing: ticks last for this visit */ }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${title}\n\n${items.map((item) => `[${done.includes(item) ? "x" : " "}] ${item}`).join("\n")}\n\nhttps://regactions.com/blog/${slug}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch { setCopied(false); }
  };
  const count = items.filter((item) => done.includes(item)).length;
  return (
    <div className="ap-checks">
      <div className="ap-checks__head">
        <h3><ClipboardCheck size={20} aria-hidden="true" />Checks for this week</h3>
        <span aria-live="polite">{copied ? "Copied" : count ? `${count} of ${items.length} done` : ""}</span>
        <button type="button" className="ap-button" onClick={copy}><Copy size={16} aria-hidden="true" />Copy checklist</button>
      </div>
      <ul>
        {items.map((item) => (
          <li key={item}><label><input type="checkbox" checked={done.includes(item)} onChange={() => toggle(item)} /><span>{item}</span></label></li>
        ))}
      </ul>
    </div>
  );
}

import { Building2, CalendarDays, Coins, FileQuestion, Landmark, Layers, type LucideIcon } from "lucide-react";
import type { Answer, Bucket, Plan } from "../data/ask.js";
import { count, keyInsights, lessons, money, type Behind, type InsightKind } from "../data/askInsights.js";
import { BANK_OF_ENGLAND } from "../data/askRegulators.js";
import { saysWhy, themeWords } from "../data/askReason.js";
import { relationship } from "../data/askRelationships.js";
import { IconTile } from "./premium/Layout.js";

const ICONS: Record<InsightKind, LucideIcon> = { largest: Coins, regulator: Landmark, theme: Layers, time: CalendarDays, entity: Building2, unthemed: FileQuestion };

function leaders(rows: Bucket[], metric: "n" | "total") {
  const max = Math.max(...rows.map(row=>row[metric]));
  const tied = rows.filter(row => row[metric] === max);
  const names = tied.length > 3 ? tied.length + " regulators" : tied.map(row=>row.label).join(", ");
  return names + (tied.length > 1 ? " tied at " : " · ") + (metric === "n" ? count(max) : money(max));
}

export function RegulatorComparison({a}: {a: Answer}) {
  const priced = a.regulators.filter(row => row.total > 0);
  return <div id="ask-comparison" tabIndex={-1}>
    {a.regulators.length < 2 ? <p>Only one regulator has matches. Add another regulator or broaden the search to compare.</p> : <>
      <p><strong>Most records:</strong> {leaders(a.regulators,"n")} among {a.regulators.length} regulators with matches.</p>
      <p>{priced.length > 1 ? <><strong>Highest disclosed total:</strong> {leaders(priced,"total")} among {priced.length} regulators with amounts.</> :
        "There aren’t enough regulators with disclosed amounts to compare values."} Different reporting practices can affect both figures.</p>
    </>}
  </div>;
}

export function WithoutLargest({a}: {a: Answer}) {
  const top = Math.max(a.highest ?? 0, a.largest?.amount ?? 0);
  return <p id="ask-without-largest" tabIndex={-1}>
    {!top || !a.priced ? "No confirmed amounts are available for this calculation."
      : a.priced === 1 ? "Only one record has a disclosed amount. Removing it leaves no amounts to compare."
      : <>Without the largest amount, the remaining {count(a.priced - 1)} with disclosed amounts total <strong>{money(a.total - top)}</strong>.</>}
    {a.priced < a.n && <> {count(a.n - a.priced)} without a confirmed amount {a.n-a.priced === 1 ? "is" : "are"} excluded from these sums.</>}
  </p>;
}
export function Ownership({ firm, scope }: { firm: string; scope: string }) {
  const profile = relationship(firm);
  if (!profile)
    return (
      <p id="ask-ownership" tabIndex={-1}>
        {scope === "group"
          ? "Every name on our records that starts this way. They may not all belong to the same business."
          : "This name and its recorded spellings only. No group relationship has been verified for it."}
      </p>
    );
  const { family } = profile;
  return (
    <div id="ask-ownership" tabIndex={-1}>
      <p>
        {scope === "group"
          ? "Name matches only. This can include unrelated companies and joint decisions."
          : scope === "verified"
            ? "Includes " +
              family.parent +
              " and the listed entities only. Joint notices and unlisted affiliates are excluded."
            : "Only " + profile.name + " and its recorded legal name variants."}
      </p>
      <details>
        <summary>How these companies are connected · {family.parent}</summary>
        <p>
          We use dated disclosures to identify related companies. We then show
          their records across the selected years. This does not establish
          ownership on each decision date or cover every subsidiary.
        </p>
        {family.links.map((item) => (
          <p key={item.name}>
            <strong>{item.name}</strong>
            <br />
            {item.basis} ·{" "}
            <a href={item.url} target="_blank" rel="noopener noreferrer">
              {item.date} ↗
            </a>
          </p>
        ))}
        {family.brand === "Deutsche Bank" && (
          <p>
            Deutsche Bank México and other unconfirmed names are not counted in
            the documented group. Use Related names to research them separately.
          </p>
        )}
      </details>
    </div>
  );
}
/** The recurring subjects, in words, each opening its records. */
export function RecurringThemes({ a, open }: { a: Answer; open: (pick: Behind) => void }) {
  const themes = a.themes.filter((theme) => saysWhy(theme.label)).slice(0, 4);
  if (!themes.length) return <p>The regulators did not state a subject on these records. The official notices have the detail.</p>;
  return <>
    <ul className="ask-points">
      {themes.map((theme) => <li key={theme.label}><button type="button" className="px-link" onClick={() => open({ theme: theme.label })}>{themeWords(theme.label)}</button>, on {count(theme.n)}</li>)}
    </ul>
    {!!a.unthemed && <p className="px-note">{count(a.unthemed)} {a.unthemed === 1 ? "has" : "have"} no subject recorded, so the true picture may differ.</p>}
  </>;
}

export function Lessons({ a, open }: { a: Answer; open: (pick: Behind) => void }) {
  const points = lessons(a);
  if (!points.length) return <p>These records do not state enough about what went wrong to draw lessons from.</p>;
  return <>
    <p>The subjects on these records point to these questions for your own firm:</p>
    <ul className="ask-points">
      {points.map((point) => <li key={point.theme}><strong>{point.subject}.</strong> {point.check} <button type="button" className="px-link" onClick={() => open({ theme: point.theme })}>See {count(point.n)}</button></li>)}
    </ul>
    <p className="px-note">General prompts drawn from the recorded subjects, not advice on your firm.</p>
  </>;
}

/** The few findings that matter, each with the records that show it. */
export function KeyInsights({ a, p, year, open }: { a: Answer; p: Plan; year: string; open: (pick: Behind) => void }) {
  const found = keyInsights(a, p, year);
  const missing = p.codes.filter((code) => !a.regulators.some((row) => row.label === (code === "PRA" ? BANK_OF_ENGLAND : code)));
  if (!found.length && !missing.length) return null;
  return (
    <section id="ask-analysis" className="ask-insights" tabIndex={-1} aria-labelledby="ask-insights-title">
      <h2 id="ask-insights-title">Key insights</h2>
      <ul>
        {found.map((item) => {
          const Icon = ICONS[item.kind];
          return (
            <li key={item.kind}>
              <IconTile icon={Icon} size="sm" />
              <div>
                <strong>{item.title}</strong>
                <p>{item.detail} <button type="button" className="px-link" onClick={() => open(item.pick)}>{item.link}</button></p>
              </div>
            </li>
          );
        })}
      </ul>
      {missing.length > 0 && <p className="px-note">No matching records for {missing.join(", ")}. That does not prove no action was taken.</p>}
    </section>
  );
}

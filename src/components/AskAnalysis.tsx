import { formatBreachCategory } from "../utils/labelConversion.js";
import type { Answer, Bucket, Plan } from "../data/ask.js";
import { relationship } from "../data/askRelationships.js";
import { currentNoticeUrl } from "../utils/sourceLinks.js";
const money = (v: number) =>
  v.toLocaleString("en-GB", {
    currency: "GBP",
    style: "currency",
    minimumFractionDigits: 0,
    maximumFractionDigits: Math.abs(v) < 1000 ? 2 : 0,
  });
const count = (n: number) =>
  n.toLocaleString("en-GB") + " record" + (n === 1 ? "" : "s");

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
  const top = a.largest;
  return <p id="ask-without-largest" tabIndex={-1}>
    {!top || !a.priced ? "No confirmed amounts are available for this calculation."
      : a.priced === 1 ? "Only one record has a disclosed amount. Removing it leaves no amounts to compare."
      : <>Without the largest amount, the remaining {count(a.priced - 1)} with disclosed amounts total <strong>{money(a.total - top.amount)}</strong>.</>}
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
export function AskAnalysis({
  a,
  p,
  year,
}: {
  a: Answer;
  p: Plan;
  year: string;
}) {
  const top = a.largest;
  const entries = a.years
    .filter((b) => b.label)
    .slice()
    .reverse();
  const [old, recent] = entries.slice(-2);
  const first = a.themes[0];
  const lastYear = new Date().getUTCFullYear();
  const comparison = !year && p.years.length === 2 ? p.years : null;
  const missing = p.codes.filter(
    (c) => !a.regulators.some((r) => r.label === c),
  );
  return (
    <section id="ask-analysis" tabIndex={-1}>
      <h2>What stands out</h2>
      {typeof a.companyCount === "number" && (
        <p>
          {count(a.companyCount)} matched {p.firm} itself. The other{" "}
          {a.n - a.companyCount} matched separately named entities in the
          documented group. <a href="#ask-ownership">Check the relationships</a>
          .
        </p>
      )}
      {comparison ? (
        <p>
          {comparison
            .map(
              (y) =>
                y +
                ": " +
                count(
                  a.years.find((b) => String(b.label) === String(y))?.n ?? 0,
                ),
            )
            .join(" · ")}
          .{" "}
          {comparison.includes(lastYear)
            ? "The current year is incomplete."
            : ""}{" "}
          <a href="#ask-breakdown">Compare the figures</a>.
        </p>
      ) : (
        old &&
        recent && (
          <p>
            The latest two years with matches show {count(old.n)} in {old.label}{" "}
            and {count(recent.n)} in {recent.label}.{" "}
            {Number(recent.label) === lastYear
              ? "This year is incomplete."
              : ""}{" "}
            <a href="#ask-breakdown">See the annual figures</a>.
          </p>
        )
      )}
      {missing.length > 0 && (
        <p>
          No matching records for {missing.join(", ")}. That does not prove no
          action was taken.
        </p>
      )}
      {first && (
        <p>
          {formatBreachCategory(first.label)} appears on {first.n} of {a.n}{" "}
          records.{" "}
          {a.themes[1] && a.themes[1].n === first.n
            ? "Several themes share the highest count."
            : "It is the most frequent specific theme shown."}{" "}
          Themes can overlap and do not by themselves establish the reason for a
          penalty. <a href="#ask-breakdown">See themes</a>.
        </p>
      )}
      {top && (
        <p>
          The largest disclosed amount was <strong>{money(top.amount)}</strong>{" "}
          for {top.firm} ({top.regulator}, {top.day}).{" "}
          {a.priced > 1 &&
            "This represents " +
              ((100 * top.amount) / a.total).toFixed(1) +
              "% of the disclosed total. "}{" "}
          {top.url && /^https?:\/\//i.test(top.url) && (
            <a
              href={currentNoticeUrl(top.url)}
              target="_blank"
              rel="noopener noreferrer"
            >
              Regulator source ↗
            </a>
          )}
        </p>
      )}
      {!a.priced && (
        <p>
          None of these records has a usable GBP amount. A comparison by value
          would be misleading.
        </p>
      )}
      <a href="#ask-records">Review the matching records and sources ↓</a>
    </section>
  );
}

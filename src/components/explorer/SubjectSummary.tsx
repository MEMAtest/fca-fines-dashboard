import { THEME_GROUPS } from "../../data/themeGroups.js";
import type { FineRecord } from "../../types.js";
import { groupOf } from "./caseFacts.js";

/** How the loaded cases that state a subject split. Each counts once, so the parts add up; the rest are counted in words. */
export function SubjectSummary({ records, total }: { records: FineRecord[]; total: number }) {
  const counts = new Map<string, number>();
  for (const record of records) counts.set(groupOf(record), (counts.get(groupOf(record)) ?? 0) + 1);
  const rows = THEME_GROUPS.map((group) => ({ ...group, count: counts.get(group.key) ?? 0 }))
    .filter((group) => group.count > 0 && group.key !== "other");
  const stated = rows.reduce((sum, row) => sum + row.count, 0);
  const share = (count: number) => {
    const percent = (count / stated) * 100;
    return percent < 1 ? "<1%" : `${Math.round(percent)}%`;
  };
  if (!rows.length) return null;
  return (
    <div className="explorer-subjects">
      <div className="explorer-subjects__bar">
        <h2>{records.length >= total ? "Results by subject" : "Subjects on this page"}</h2>
        <span aria-hidden="true">
          {rows.map((row) => <i key={row.key} style={{ flexGrow: row.count, background: row.colour }} />)}
        </span>
        {stated < records.length && <p>{stated} of the {records.length} cases say what they were about.</p>}
      </div>
      <ul>
        {rows.map((row) => (
          <li key={row.key}>
            <i style={{ background: row.colour }} aria-hidden="true" />
            <span>{row.label}</span>
            <b>{share(row.count)}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

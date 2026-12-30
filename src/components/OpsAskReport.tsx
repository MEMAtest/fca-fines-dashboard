import { MessageCircleQuestion } from "lucide-react";

export interface AskReport {
  days: number;
  counts: Record<"answered" | "partly" | "choice" | "not_answered", number>;
  misses: Array<{ question: string; outcome: string; why: string; times: number; lastAsked: string }>;
}

const day = (value: string) => new Date(`${value}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

/** What people asked that Ask could not answer. `null` means it could not be read, which is not the same as nothing missed. */
export function OpsAskReport({ report }: { report?: AskReport | null }) {
  if (!report) return <section className="ops-grid"><article className="ops-panel"><header><div><span>Ask RegActions</span><h2>Not available</h2></div><MessageCircleQuestion /></header><div className="ops-empty"><MessageCircleQuestion />The Ask records could not be read.</div></article></section>;
  const { answered, partly, choice, not_answered: missed } = report.counts, total = answered + partly + choice + missed;
  return (
    <section className="ops-grid">
      <article className="ops-panel">
        <header><div><span>{total.toLocaleString("en-GB")} question{total === 1 ? "" : "s"}, last {report.days} days: {answered} answered, {partly} partly, {choice} asked to choose, {missed} not answered</span><h2>What Ask missed</h2></div><MessageCircleQuestion /></header>
        {report.misses.length ? (
          <div className="ops-table-wrap"><table>
            <thead><tr><th>Question</th><th>What Ask said</th><th>Times</th><th>Last asked</th></tr></thead>
            <tbody>{report.misses.map((row) => (
              <tr key={row.outcome + row.question}><td><strong>{row.question}</strong><small>{row.outcome === "partly" ? "Partly understood" : "Not answered"}</small></td><td>{row.why}</td><td>{row.times}</td><td>{day(row.lastAsked)}</td></tr>
            ))}</tbody>
          </table></div>
        ) : <div className="ops-empty"><MessageCircleQuestion />{total ? "Ask understood every question." : "No questions yet."}</div>}
      </article>
    </section>
  );
}

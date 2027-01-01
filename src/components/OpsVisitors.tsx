import { UsersRound } from "lucide-react";
import type { OriginReport } from "../../server/services/visitOrigins.js";
import type { StoryReport } from "../../server/services/visitStories.js";
import "../styles/ops-visitors.css";

export interface VisitorReport {
  days: number;
  totals: Record<"people" | "robots" | "ours", number>;
  daily: Array<{ day: string; people: number; robots: number; ours: number }>;
  pages: Array<{ path: string; views: number }>;
  origins?: OriginReport;
  stories?: StoryReport;
}

const count = (value: number) => value.toLocaleString("en-GB");
const date = (value: string) => new Date(`${value}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

/** Page views split into people, robots and our own testing. `null` means they could not be read, which is not the same as none. */
export function OpsVisitors({ report }: { report?: VisitorReport | null }) {
  if (!report) return <section className="ops-grid ops-visitors"><article className="ops-panel"><header><div><span>Page views</span><h2>Not available</h2></div><UsersRound /></header><div className="ops-empty"><UsersRound />The page views could not be read.</div></article></section>;
  const { people, robots, ours } = report.totals, total = people + robots + ours;
  const share = (value: number) => `${total ? Math.round((value / total) * 100) : 0}%`;
  const most = Math.max(0, ...report.daily.map((day) => day.people));
  return (
    <section className="ops-grid ops-visitors">
      <article className="ops-panel">
        <header><div><span>{count(total)} page views, last {report.days} days</span><h2>Who is looking at the site</h2></div><UsersRound /></header>
        <div className="ops-visitors__tiles">
          <div className="ops-metric"><span>Could be people</span><strong>{count(people)}</strong><small>{share(people)}, about {count(Math.round(people / report.days))} a day</small></div>
          <div className="ops-metric"><span>Likely robots</span><strong>{count(robots)}</strong><small>{share(robots)}</small></div>
          <div className="ops-metric"><span>Our own testing</span><strong>{count(ours)}</strong><small>{share(ours)}</small></div>
        </div>
        <div className="ops-visitors__detail">
          <div>
            <h3>Views that could be people, by day</h3>
            <div className="ops-visitors__chart" role="img" aria-label={`Views that could be people, by day. The busiest day had ${most}. Open “Every day in numbers” below for each day.`}>
              <span className="ops-visitors__most">{count(most)}</span>
              {report.daily.map((day) => (
                <div key={day.day} className="ops-visitors__day">
                  <i style={{ height: `${(day.people / (most || 1)) * 100}%` }} />
                  <b><strong>{count(day.people)}</strong> could be people<br />{count(day.robots)} robots, {count(day.ours)} testing<br />{date(day.day)}</b>
                </div>
              ))}
            </div>
            {report.daily.length ? <div className="ops-visitors__dates"><span>{date(report.daily[0].day)}</span><span>{date(report.daily[report.daily.length - 1].day)}</span></div> : null}
          </div>
          <div>
            <h3>Pages they opened most</h3>
            {report.pages.length ? <ol className="ops-visitors__pages">{report.pages.map((page) => <li key={page.path}><span>{page.path === "/" ? "Home page" : page.path}</span><strong>{count(page.views)}</strong></li>)}</ol> : <div className="ops-empty">No views yet.</div>}
          </div>
        </div>
        <p className="ops-visitors__note">This is an estimate from how each browser behaves. “Could be people” still includes robots that hide well, and you or the team on days nobody opened this page. Tests that give their name are no longer counted at all.</p>
        <details><summary>Every day in numbers</summary><div className="ops-table-wrap"><table>
          <thead><tr><th>Day</th><th>Could be people</th><th>Likely robots</th><th>Our own testing</th></tr></thead>
          <tbody>{[...report.daily].reverse().map((day) => <tr key={day.day}><td>{date(day.day)}</td><td><strong>{count(day.people)}</strong></td><td>{count(day.robots)}</td><td>{count(day.ours)}</td></tr>)}</tbody>
        </table></div></details>
      </article>
    </section>
  );
}

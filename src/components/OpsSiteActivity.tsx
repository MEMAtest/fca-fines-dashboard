import { Download, MousePointerClick } from "lucide-react";

export interface SiteDownload { what: string; format: string; page: string; downloads: number; visitors: number; countries: string | null }
export interface SiteAction { kind: string; label: string; presses: number; visitors: number }

const count = (value: number) => Number(value).toLocaleString("en-GB");

/** What people downloaded and pressed. Visitors are counted once a day; nobody is named. */
export function OpsSiteActivity({ days, downloads = [], actions = [] }: { days: number; downloads?: SiteDownload[]; actions?: SiteAction[] }) {
  return (
    <section className="ops-grid ops-grid--detail">
      <article className="ops-panel">
        <header><div><span>Files taken from the site</span><h2>Downloads, last {days} days</h2></div><Download /></header>
        {downloads.length ? (
          <div className="ops-table-wrap"><table>
            <thead><tr><th>File</th><th>Page</th><th>Downloads</th><th>Visitors</th><th>Countries</th></tr></thead>
            <tbody>{downloads.map((row) => (
              <tr key={`${row.what}-${row.format}-${row.page}`}>
                <td><strong>{row.what.replaceAll("_", " ")}</strong><small>{row.format.toUpperCase()}</small></td>
                <td>{row.page || "Not recorded"}</td><td>{count(row.downloads)}</td><td>{count(row.visitors)}</td><td>{row.countries || "Not recorded"}</td>
              </tr>
            ))}</tbody>
          </table></div>
        ) : <div className="ops-empty"><Download />No downloads recorded yet. Counting started on 27 December 2026.</div>}
      </article>
      <article className="ops-panel">
        <header><div><span>Buttons and links</span><h2>Most pressed, last {days} days</h2></div><MousePointerClick /></header>
        {actions.length ? (
          <div className="ops-table-wrap"><table>
            <thead><tr><th>What</th><th>Type</th><th>Presses</th><th>Visitors</th></tr></thead>
            <tbody>{actions.map((row) => (
              <tr key={`${row.kind}-${row.label}`}><td><strong>{row.label || "Not recorded"}</strong></td><td>{row.kind}</td><td>{count(row.presses)}</td><td>{count(row.visitors)}</td></tr>
            ))}</tbody>
          </table></div>
        ) : <div className="ops-empty"><MousePointerClick />No presses recorded yet. Counting started on 27 December 2026.</div>}
      </article>
    </section>
  );
}

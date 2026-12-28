import { Download, FileDown, MousePointerClick, UserRound } from "lucide-react";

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

export interface ExportSignups {
  total: number;
  last30Days: number;
  members: Array<{ name: string; organisation: string; email: string; weeklyDigest: boolean; createdAt: string }>;
  exports: Array<{ name: string; organisation: string; what: string; format: string; rows: number; page: string; createdAt: string }>;
}

const when = (value: string) => new Date(value).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });

/** Who signed up to export, and what they took. `null` means it could not be read, which is not the same as nobody. */
export function OpsExportSignups({ signups }: { signups?: ExportSignups | null }) {
  if (!signups) return <section className="ops-grid"><article className="ops-panel"><header><div><span>Export sign-ups</span><h2>Not available</h2></div><UserRound /></header><div className="ops-empty"><UserRound />The sign-up tables could not be read. Check the export migration has been applied.</div></article></section>;
  return (
    <section className="ops-grid ops-grid--detail">
      <article className="ops-panel">
        <header><div><span>{count(signups.total)} in total, {count(signups.last30Days)} in the last 30 days</span><h2>Export sign-ups</h2></div><UserRound /></header>
        {signups.members.length ? (
          <div className="ops-table-wrap"><table>
            <thead><tr><th>Who</th><th>Organisation</th><th>Weekly digest</th><th>Signed up</th></tr></thead>
            <tbody>{signups.members.map((row) => (
              <tr key={row.email}><td><strong>{row.name}</strong><small>{row.email}</small></td><td>{row.organisation}</td><td>{row.weeklyDigest ? "Yes" : "No"}</td><td>{when(row.createdAt)}</td></tr>
            ))}</tbody>
          </table></div>
        ) : <div className="ops-empty"><UserRound />Nobody has signed up yet.</div>}
      </article>
      <article className="ops-panel">
        <header><div><span>Latest 25</span><h2>Recent exports</h2></div><FileDown /></header>
        {signups.exports.length ? (
          <div className="ops-table-wrap"><table>
            <thead><tr><th>Who</th><th>What</th><th>Rows</th><th>When</th></tr></thead>
            <tbody>{signups.exports.map((row, index) => (
              <tr key={`${row.createdAt}-${index}`}><td><strong>{row.name}</strong><small>{row.organisation}</small></td><td><strong>{row.what}</strong><small>{row.format.toUpperCase()} from {row.page}</small></td><td>{count(row.rows)}</td><td>{when(row.createdAt)}</td></tr>
            ))}</tbody>
          </table></div>
        ) : <div className="ops-empty"><FileDown />No exports recorded yet.</div>}
      </article>
    </section>
  );
}

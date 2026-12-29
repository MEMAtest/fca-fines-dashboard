import { ExternalLink } from "lucide-react";
import { formatDate } from "../../data/countryView.js";
import { LISTS_AND_SCORE } from "../../data/officialLists.js";
import { NAME_LISTS, nameTotal } from "../../data/sanctionedNames.js";
import { useSanctionedNames } from "../../hooks/useSanctionedNames.js";
import type { HubModel } from "./model.js";
import "../../styles/official-lists.css";

/** Is this country on each official list, and how many sanctioned names are linked to it. */
export function OfficialLists({ m }: { m: HubModel }) {
  return (
    <div className="cv-library ol">
      <div>
        <table className="ol-table">
          <caption>Is {m.country.name} on an official list?</caption>
          <thead><tr><th scope="col">List</th><th scope="col">Status</th><th scope="col">List dated</th><th scope="col">Source</th></tr></thead>
          <tbody>
            {m.officialLists.map((row) => (
              <tr key={row.id}>
                <th scope="row">{row.name}<small>{row.about}</small></th>
                <td><span className={`ol-state${row.listed ? " ol-state--on" : row.status === "Not listed" ? "" : " ol-state--watch"}`}>{row.status}</span>
                  {row.since && <small>Since {formatDate(row.since)}</small>}{row.note && <small>{row.note}</small>}</td>
                <td>{row.edition ? formatDate(row.edition) : "No date given"}<small>Checked {formatDate(row.checkedAt)}</small></td>
                <td><a href={row.sourceUrl} target="_blank" rel="noopener noreferrer" aria-label={`${row.name}: official source, opens in a new tab`}>Official source <ExternalLink size={13} aria-hidden="true" /></a></td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="cv-note">{LISTS_AND_SCORE}</p>
      </div>
      <Names m={m} />
    </div>
  );
}

function Names({ m }: { m: HubModel }) {
  const names = useSanctionedNames();
  const { name, iso2 } = m.country;
  return (
    <aside>
      <h3 id="ol-names">Sanctioned names linked to {name}</h3>
      {names.state === "failed" && <p className="cv-note" role="status">We can’t show these counts right now. That does not mean there are none.</p>}
      {names.state === "loading" && <p className="cv-note" role="status">Loading the counts.</p>}
      {names.state === "ready" && (
        <>
          <table className="ol-names" aria-labelledby="ol-names">
            <thead><tr><th scope="col">List</th><th scope="col">People</th><th scope="col">Organisations</th><th scope="col">Ships, aircraft</th></tr></thead>
            <tbody>
              {names.lists.map((list) => {
                const counts = list.countries[iso2] ?? [0, 0, 0];
                return (
                  <tr key={list.id}>
                    <th scope="row"><a href={NAME_LISTS[list.id].page} target="_blank" rel="noopener noreferrer" aria-label={`${NAME_LISTS[list.id].name}, opens in a new tab`}>{NAME_LISTS[list.id].label} <ExternalLink size={12} aria-hidden="true" /></a><small>{formatDate(list.publishedAt)}</small></th>
                    {counts.map((count, at) => <td key={at} className={nameTotal(counts) ? undefined : "is-none"}>{count.toLocaleString("en-GB")}</td>)}
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="cv-note">Counted when the list gives {name} as a nationality, address or flag. The same name can be on several lists, so don’t add them up. It is a count, not a verdict on the country, and it never changes the score.</p>
        </>
      )}
    </aside>
  );
}

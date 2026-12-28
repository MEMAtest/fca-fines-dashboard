import { describe, expect, it } from "vitest";
import { compareRegister, monitorRegister, parsePanama, sources } from "./offshoreRegisters.js";
import archive from "../../src/pages/countryHub/register.json" with { type: "json" };

const sbp = (contents: string) => `<table><tr><th>Fecha</th><th>Entidad</th><th>Monto B/.</th><th>Concepto</th></tr>${contents}</table>`;
const fine = (value = "B/.25,000.00") =>
  `<tr><td>2026</td><td>St Georges Bank &amp; Company, Inc.</td><td>${value}</td><td>First B/.10,000.00; second B/.15,000.00</td></tr>`;

describe("offshore register observations", () => {
  it("compares a multiset, not a count or deduplicated list", () => {
    expect(compareRegister(["a", "b", "a"], ["b", "a", "a"])).toMatchObject({ status: "matched" });
    expect(compareRegister(["a", "a", "b"], ["a", "b", "b"])).toMatchObject({ status: "changed", added: 1, missing: 1 });
    expect(() => compareRegister(["a"], [])).toThrow();
  });

  it("SBP uses register year, exact money column and each monetary row; excludes the non-pecuniary register", () => {
    const page = sbp(`
      <tr><td rowspan="2">2022</td><td rowspan="2">Global Bank Corporation</td><td>50,000.00</td><td>Other dates 2017</td></tr>
      <tr><td>175,000.00</td><td>Conduct</td></tr>
      ${fine()}
    `) + "<table><tr><th>Nombre</th><th>Resolución</th></tr><tr><td>Other</td><td>2026</td></tr></table>";
    const { rows } = parsePanama(page);
    expect(rows.map(r => JSON.parse(r))).toEqual([
      ["2022", "Global Bank Corporation", "Fine", 50000],
      ["2022", "Global Bank Corporation", "Fine", 175000],
      ["2026", "St Georges Bank & Company, Inc.", "Fine", 25000],
    ]);
  });

  it("SBP reads a year that carries the register's footnote mark, and nothing looser", () => {
    const row = (year: string) => sbp(fine("B/.20,000.00").replace("<td>2026</td>", `<td>${year}</td>`));
    expect(JSON.parse(parsePanama(row("2024 (*)")).rows[0])).toEqual(["2024", "St Georges Bank & Company, Inc.", "Fine", 20000]);
    for (const year of ["(*)", "2024 (**)", "2024-2025", ""]) expect(() => parsePanama(row(year))).toThrow(/Incomplete SBP monetary row/);
  });

  it("SBP retains both annulment rows with no money, even when the court decision spans rows", () => {
    const page = sbp(`
      <tr><td rowspan="2">2018</td><td rowspan="2">CAPITAL BANK, INC.</td><td>175,000.00</td><td>Prevención</td><td rowspan="2">Se declaró Nula y se ordena devolver.</td></tr>
      <tr><td>50,000.00</td><td>Régimen</td></tr>`);
    expect(parsePanama(page).rows.map(r => JSON.parse(r))).toEqual(
      Array(2).fill(["2018", "CAPITAL BANK, INC.", "Annulment noted", null]));
  });

  it.each(["B/.5,000.00", "25.000,00", "25,000.00 + 250", ""])("rejects ambiguous or out-of-scope SBP value %s", value => {
    expect(() => parsePanama(sbp(fine(value)))).toThrow();
  });

  it("uses every archived SBP page and finds a changed amount even when row counts agree", async () => {
    const render = (url: string) => sbp(archive.PA.filter(row => row[3] === url).map(([year, name, type, , amount]) =>
      `<tr><td>${year}</td><td>${name}</td><td>${amount ?? 175000}</td><td>${type === "Fine" ? "Conduct" : "Declarada nula"}</td></tr>`).join(""));
    expect(await monitorRegister("PA", async url => render(url))).toMatchObject({ status: "matched", observed: 99, pages: 2 });
    expect(await monitorRegister("PA", async url => render(url).replace(">6001<", ">6002<"))).toMatchObject({ status: "changed", observed: 99, added: 1, missing: 1 });
    expect(await monitorRegister("PA", async url => url === sources.PA ? render(url) : "no table")).toMatchObject({ status: "unavailable", observed: null });
  });

  it("keeps page discovery on the SBP register regardless of links in the response", async () => {
    const calls: string[] = [];
    await monitorRegister("PA", async url => {
      calls.push(url);
      return sbp(fine()) + '<a href="/sanciones?page=2">3</a><a href="https://example.com/sanciones?page=4">4</a>';
    });
    expect(calls).toEqual([sources.PA, sources.PA + "&page=1", sources.PA + "&page=2"]);
  });

  it("does not interpret access challenges, incomplete pages or HTTP failures as no changes", async () => {
    expect(await monitorRegister("PA", async () => { throw new Error("HTTP 403"); })).toMatchObject({ status: "blocked", observed: null });
    expect(await monitorRegister("MU", async () => '<script src="/_Incapsula_Resource"></script>')).toMatchObject({ status: "blocked", observed: null });
    expect(await monitorRegister("SC", async () => '<a href="/media-corner/regulatory-updates/a">Revocation</a>')).toMatchObject({ status: "unavailable" });
    expect(await monitorRegister("BS", async () => '<div class="accordion-content"><a href="https://other.invalid/doc.pdf">Link</a></div>')).toMatchObject({ status: "unavailable" });
  });

  it("checks BVI page ranges instead of counting a repeated page", async () => {
    expect(await monitorRegister("VG", async () => "<table><tr><td>10/09/2026 - 00:00</td><td>Penalty $105,000</td><td>Example</td></tr></table>Results: 1 - 1 of 2"))
      .toMatchObject({ status: "unavailable", pages: 2 });
  });

  it("uses Seychelles article headlines, not repeated Read more links, and rejects repeated pages", async () => {
    const render = (rows: typeof archive.SC) => rows.map(row =>
      `<div class="article-header"><a href="${row[3]}">Revocation</a></div><a href="${row[3]}">Read more: Revocation</a>`
    ).join("") + '<div class="article-header"><a href="/media-corner/regulatory-updates/reminder">Website still live following revocation</a></div><div class="pagination"><a href="?start=10">End</a></div>';
    expect(await monitorRegister("SC", async url => render(url === sources.SC ? archive.SC.slice(0, 10) : archive.SC.slice(10))))
      .toMatchObject({ status: "matched", pages: 2, observed: 16 });
    expect(await monitorRegister("SC", async () => render(archive.SC)))
      .toMatchObject({ status: "unavailable", observed: null });
  });

  it("compares all indexed notices and separately excludes Cayman unnamed bulk notices", async () => {
    for (const code of ["BS", "BZ", "BM", "KY"] as const) {
      const render = (url: string | number | null) => ({
        BS: `<div class="accordion-content"><a href="${url}">Settlement</a></div>`,
        BZ: `<article class="category-suspension-revocation-notice"><div class="post_title"><a href="${url}">Notice</a></div></article>`,
        BM: `<table><tr><td><a href="${url}">Link</a></td></tr></table>`,
        KY: `<div class="news-item"><a href="${url}">Enforcement notice</a></div>`,
      })[code];
      const html = archive[code].map(row => render(row[3])).join("") + (code === "KY" ? '<div class="news-item"><h2>Non-Compliant Directors</h2><a href="/group">View PDF</a></div>' : "");
      expect(await monitorRegister(code, async () => html))
        .toMatchObject({ status: "matched", observed: archive[code].length, excluded: code === "KY" ? 1 : 0 });
    }
  });
});

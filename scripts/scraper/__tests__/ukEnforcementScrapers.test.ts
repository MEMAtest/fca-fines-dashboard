import { describe, expect, it } from "vitest";
import {
  parseBoeNewsResults,

  parseOfsiCollection,
  parsePraEnforcementActionsPage,
} from "../ukEnforcementScrapers.js";
import { parseIcoSearchResponse } from "../lib/icoCases.js";

describe("UK enforcement scrapers", () => {
  it("parses Bank of England PRA news result cards", () => {
    const rows = parseBoeNewsResults(`
      <a href="/news/2026/march/pra-fines-example-bank" class="release">
        <time class="release-date" datetime="2026-03-24">24 March 2026</time>
        <h3 class="list">PRA fines Example Bank Limited £2m for reporting failures</h3>
      </a>
    `);

    expect(rows).toEqual([
      {
        title: "PRA fines Example Bank Limited £2m for reporting failures",
        href: "/news/2026/march/pra-fines-example-bank",
        dateIssued: "2026-03-24",
      },
    ]);
  });

  it("parses Bank of England PRA enforcement action tables", () => {
    const records = parsePraEnforcementActionsPage(`
      <main>
        <h2>How has the Bank used its enforcement powers?</h2>
        <table>
          <tbody>
            <tr>
              <td>10 March 2026</td>
              <td><a href="/-/media/boe/files/prudential-regulation/regulatory-action/2026/final-notice-u-k-insurance-limited.pdf">U K Insurance Limited - Final Notice</a></td>
              <td>Financial penalty: £10,625,000</td>
            </tr>
            <tr>
              <td>9 February 2017</td>
              <td><a href="/-/media/boe/files/prudential-regulation/enforcement-notice/en090217.pdf">The Bank of Tokyo-Mitsubishi UFJ Limited and MUFG Securities EMEA plc - Final Notice</a></td>
              <td>Financial Penalties: £17,850,000 and £8,925,000 respectively</td>
            </tr>
            <tr>
              <td>4 April 2023</td>
              <td><a href="/-/media/boe/files/prudential-regulation/regulatory-action/final-notice-from-pra-to-wyelands-bank-plc.pdf">Wyelands Bank Plc - Final Notice</a></td>
              <td>Public Censure</td>
            </tr>
          </tbody>
        </table>
        <h2>Open investigations</h2>
      </main>
    `);

    expect(records).toHaveLength(3);
    expect(records[0]).toMatchObject({
      regulator: "PRA",
      firmIndividual: "U K Insurance Limited",
      amount: 10625000,
      dateIssued: "2026-03-10",
      breachType: "PRA financial penalty",
    });
    expect(records[1]).toMatchObject({
      amount: 26775000,
    });
    expect(records[2]).toMatchObject({
      amount: null,
      breachType: "PRA public censure",
    });
  });

  it("parses OFSI table rows including non-monetary disclosures", () => {
    const records = parseOfsiCollection(`
      <div class="govspeak">
        <h3 id="wise"><a href="/government/publications/disclosure">Wise Payments Limited</a></h3>
        <table><tbody>
          <tr><th>Date</th><td>31 August 2023</td></tr>
          <tr><th>Sector</th><td>FinTech</td></tr>
          <tr><th>Penalty</th><td>Disclosure</td></tr>
          <tr><th>Reason</th><td>Making funds available to a designated person without a licence</td></tr>
          <tr><th>Regulations</th><td>The Russia sanctions regulations</td></tr>
        </tbody></table>
      </div>
    `);

    expect(records[0]).toMatchObject({
      regulator: "OFSI",
      firmIndividual: "Wise Payments Limited",
      amount: null,
      dateIssued: "2023-08-31",
    });
  });

  it("parses ICO monetary-penalty search responses", () => {
    const records = parseIcoSearchResponse({
      results: [
        {
          title: "Example Ltd",
          url: "/action-weve-taken/enforcement/example/",
          filterItemMetaData: "23 February 2026, Monetary penalties, Finance insurance and credit",
          description: "We imposed a £14,472,500.00 penalty to Example Ltd for UK GDPR infringements.",
        },
      ],
    });

    expect(records[0]).toMatchObject({
      regulator: "ICO",
      firmIndividual: "Example Ltd",
      amount: 14472500,
      dateIssued: "2026-02-23",
    });
  });

});

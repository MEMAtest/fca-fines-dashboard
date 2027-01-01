import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  buildFincenRecords,
  parseFincenPenaltyTerms,
  type FincenEnforcementEntry,
} from "../scrapeFincen.js";
import { FINCEN_ORDERS, fincenOrder } from "../lib/fincenPenalties.js";
import { currentOfacChart, buildOfacRecords, matchStoredPenalties, parseOfacPenaltyHtml } from "../scrapeOfac.js";

describe("FinCEN coordinated penalty amounts", () => {
  it("subtracts parallel-regulator credits from Bank of America's assessed penalty", () => {
    const terms = parseFincenPenaltyTerms(`
      FinCEN is imposing a Civil Money Penalty of $1,200,000,000 in this matter.
      FinCEN has agreed to credit against the Civil Money Penalty payment of
      $750,000,000 to the OCC. Accordingly, Bank of America shall make payment
      of $450,000,000 to the Department of the Treasury.
    `);
    expect(terms).toMatchObject({
      assessedAmount: 1_200_000_000,
      creditedAmount: 750_000_000,
      operativeAmount: 450_000_000,
      immediatePayment: 450_000_000,
    });
  });

  it("retains suspended or conditionally payable sums but removes regulator credits", () => {
    expect(parseFincenPenaltyTerms(`
      FinCEN is imposing a Civil Money Penalty of $80 million in this matter.
      FinCEN has agreed to suspend $5 million of the Civil Money Penalty pending compliance,
      and to credit against the Civil Money Penalty payments of $20 million to the SEC and
      $20 million to FINRA. Accordingly, Canaccord shall make payment of $35 million to the
      Department of the Treasury.
    `)).toMatchObject({
      assessedAmount: 80_000_000,
      creditedAmount: 40_000_000,
      operativeAmount: 40_000_000,
      suspendedAmount: 5_000_000,
      immediatePayment: 35_000_000,
    });

    expect(parseFincenPenaltyTerms(`
      FinCEN is imposing a Civil Money Penalty of $125 million in this matter.
      FinCEN has agreed to credit against the $125 million Civil Money Penalty payments of
      $48 million to the CFTC, SEC and FINRA. UBSFS shall make payment of $62 million to the
      U.S. Department of the Treasury, with the remaining amount of $15 million due to FinCEN.
    `)).toMatchObject({
      assessedAmount: 125_000_000,
      creditedAmount: 48_000_000,
      operativeAmount: 77_000_000,
      immediatePayment: 62_000_000,
      conditionalRemaining: 15_000_000,
    });
  });

  it("updates the existing listing row identity instead of inserting a duplicate", () => {
    const entry: FincenEnforcementEntry = {
      title: "In the Matter of Bank of America, N.A.",
      entity: "Bank of America, N.A.",
      dateIssued: "2026-10-13",
      actionUrl: "https://www.fincen.gov/system/files/2026-10/BoA.pdf",
      matterNumber: "2026-03",
      financialInstitutionType: "Depository Institutions",
    };
    const withoutAmount = buildFincenRecords([entry])[0]!;
    const withAmount = buildFincenRecords([entry], new Map([[entry.actionUrl, {
      assessedAmount: 1_200_000_000,
      creditedAmount: 750_000_000,
      operativeAmount: 450_000_000,
      suspendedAmount: null,
      immediatePayment: 450_000_000,
      conditionalRemaining: null,
    }]]))[0]!;
    expect(withAmount.contentHash).toBe(withoutAmount.contentHash);
    expect(withAmount.amount).toBe(450_000_000);
    expect(withAmount.summary).toContain("non-duplicative FinCEN amount of USD 450,000,000");
  });

  it("does not erase historical PDF enrichment during a current-year run", () => {
    const scraper = readFileSync(
      resolve(process.cwd(), "scripts/scraper/scrapeFincen.ts"),
      "utf8",
    );
    const upsert = readFileSync(
      resolve(process.cwd(), "scripts/scraper/lib/euFineHelpers.ts"),
      "utf8",
    );
    expect(scraper).toContain(
      "preserveExistingEnrichmentWhenIncomingAmountNull: true",
    );
    expect(upsert).toContain("AND EXCLUDED.amount IS NULL");
    expect(upsert).toContain("THEN eu_fines.amount");
    expect(upsert).toContain("THEN eu_fines.summary");
    expect(upsert).toContain("THEN eu_fines.raw_payload");
  });
});

describe("FinCEN orders read by hand", () => {
  const listed = (path: string, entity = "X", dateIssued = "2023-11-21"): FincenEnforcementEntry => ({
    title: `In the Matter of ${entity}`, entity, dateIssued, actionUrl: `https://www.fincen.gov${path}`, matterNumber: "", financialInstitutionType: "",
  });
  const order = (firm: string, year: string) => FINCEN_ORDERS.find((item) => item.firm.includes(firm) && item.date.startsWith(year))!;
  const record = (firm: string, year: string) => buildFincenRecords([listed(order(firm, year).path)])[0]!;

  it("every order has one address, a quote, and never counts more than FinCEN imposed", () => {
    expect(new Set(FINCEN_ORDERS.map((item) => item.path)).size).toBe(FINCEN_ORDERS.length);
    for (const item of FINCEN_ORDERS) {
      expect(item.assessed, item.firm).toBeGreaterThan(0);
      expect(item.counted, item.firm).toBeLessThanOrEqual(item.assessed);
      expect(item.quote.length, item.firm).toBeGreaterThan(20);
      // Anything left out must say where the rest is.
      if (item.counted < item.assessed) expect(item.alsoRecordedBy ?? item.note, item.firm).toBeTruthy();
      else expect(item.alsoRecordedBy, item.firm).toBeUndefined();
    }
  });

  it("shows Binance's whole penalty, because the rest went to bodies we do not record", () => {
    expect(record("Binance", "2023")).toMatchObject({ amount: 3_400_000_000 });
  });

  it("leaves out only what is on the OCC's entry", () => {
    expect(record("TD Bank", "2024").amount).toBe(850_000_000);
    const hsbc = record("HSBC", "2012");
    expect(hsbc.amount).toBeNull();
    expect(hsbc.summary).toContain("USD 500,000,000");
    expect(hsbc.summary).toContain("counted once");
  });

  it("does not count an order FinCEN withdrew", () => {
    expect(record("Artichoke", "2017").amount).toBeNull();
    expect(record("Artichoke", "2018").amount).toBe(8_000_000);
  });

  it("keeps the same row when an amount is added", () => {
    const { path } = order("Binance", "2023");
    expect(fincenOrder(`https://www.fincen.gov${path}`)?.counted).toBe(3_400_000_000);
    expect(fincenOrder("not an address")).toBeNull();
    const known = buildFincenRecords([listed(path)])[0]!;
    const bare = buildFincenRecords([listed(path)], new Map([[`https://www.fincen.gov${path}`, null]]))[0]!;
    expect(known.contentHash).toBe(bare.contentHash);
  });

  it("the two largest carry the same figure in the verified amounts file", () => {
    const { amountOverrides } = JSON.parse(readFileSync(resolve(process.cwd(), "scripts/corrections/data/verifiedAmountCorrections.json"), "utf8"));
    const ours = amountOverrides.filter((item: { regulator: string }) => item.regulator === "FINCEN");
    for (const item of ours) if (fincenOrder(item.evidenceUrl)) expect(item.amount).toBe(fincenOrder(item.evidenceUrl)!.counted);
    expect(ours.some((item: { amount: number }) => item.amount === 3_400_000_000)).toBe(true);
  });

  it("reads the wording of newer orders, and keeps money credited to the Justice Department", () => {
    expect(parseFincenPenaltyTerms("FinCEN has determined to impose a Civil Money Penalty of $3.5 million in this matter. FinCEN has agreed to credit against the $3.5 million Civil Penalty payment of $1.75 million to the DOJ. Accordingly, Paxful shall make a payment."))
      .toMatchObject({ assessedAmount: 3_500_000, creditedAmount: 0, operativeAmount: 3_500_000 });
    expect(parseFincenPenaltyTerms("FinCEN is imposing a Civil Money Penalty of $ 1.3 billion in this matter. FinCEN has agreed to credit against the $1.3 billion Civil Money Penalty payments of $1.5 million to the OCC. Accordingly, it shall pay."))
      .toMatchObject({ assessedAmount: 1_300_000_000, creditedAmount: 1_500_000 });
  });
});

describe("OFAC civil penalties table", () => {
  it("parses official amounts and maps an anonymised individual honestly", () => {
    const html = `
      <h3>2026 Civil Penalties Information Chart</h3>
      <table><tbody>
        <tr><td><a href="/media/937231/download?inline"><strong>10/13/2026</strong></a></td><td>Bank of America, N.A.</td><td>1</td><td>11,662,930</td></tr>
        <tr><td><a href="/media/936911/download?inline"><strong>09/10/2026</strong></a></td><td>An Individual</td><td>1</td><td>1,427,230</td></tr>
        <tr><td><strong>Year to date totals:</strong></td><td></td><td>2</td><td>13,090,160</td></tr>
      </tbody></table>
    `;
    const entries = parseOfacPenaltyHtml(
      html,
      2026,
      "https://ofac.treasury.gov/civil-penalties-and-enforcement-information",
    );
    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatchObject({
      entity: "Bank of America, N.A.",
      dateIssued: "2026-10-13",
      amount: 11_662_930,
      noticeUrl: "https://ofac.treasury.gov/media/937231/download?inline",
    });
    expect(entries[1]).toMatchObject({
      entity: "Unnamed individual (OFAC)",
      firmCategory: "Unnamed party",
    });
    const records = buildOfacRecords(entries);
    expect(records[0]?.breachCategories).toEqual(["SANCTIONS"]);
  });
});

describe("OFAC penalties whose link has moved", () => {
  const entry = { entity: "FTI Consulting, Inc.", firmCategory: null, dateIssued: "2026-06-01", amount: 1_050_000, aggregateCount: 1, sourceUrl: "https://ofac.treasury.gov/x" };
  const [media] = buildOfacRecords([{ ...entry, noticeUrl: "https://ofac.treasury.gov/media/935651/download?inline" }]);
  const moved = () => buildOfacRecords([{ ...entry, noticeUrl: "https://ofac.treasury.gov/system/files/2026-05/20260601_fti.pdf" }]);
  const stored = (contentHash: string, over = {}) => ({ contentHash, firm: entry.entity, dateIssued: entry.dateIssued, amount: entry.amount, updatedAt: "2026-12-18", ...over });

  it("updates the row we hold instead of storing the penalty again", () => {
    const records = moved();
    expect(records[0].contentHash).not.toBe(media.contentHash);
    expect(matchStoredPenalties(records, [stored(media.contentHash)])).toBe(1);
    expect(records[0].contentHash).toBe(media.contentHash);
  });

  it("keeps a different date, amount or party as its own penalty", () => {
    for (const over of [{ dateIssued: "2026-06-02" }, { amount: 5 }, { firm: "Someone Else" }]) {
      expect(matchStoredPenalties(moved(), [stored("other", over)])).toBe(0);
    }
  });
});

it("uses only the latest present OFAC chart on the current page", () => {
  const h = (year: number) => `<h3>${year} Civil Penalties Information Chart</h3>`;
  expect(currentOfacChart(h(2026), 2027)).toBe(2026);
  expect(currentOfacChart(h(2026) + h(2027), 2027)).toBe(2027);
  expect(() => currentOfacChart(h(2025), 2027)).toThrow();
  expect(() => currentOfacChart("Access denied", 2027)).toThrow();
});

import { breachCategoriesFor } from "../lib/fcaBreachKeywords.js";
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  parseCurrency,
  parseFcaFineTable,
} from "../scrapeFcaFines.js";
import { withoutWrongFraudTag } from "../../corrections/correctRecords202612.js";

const table = `
  <table><thead><tr><th>Firm</th><th>Date</th><th>Fine</th><th>Reason</th></tr></thead>
    <tbody>
      <tr>
        <td><a href="/publication/final-notices/paul-vincent-taylor-2026.pdf">Paul Vincent Taylor</a></td>
        <td>12/08/2026</td><td>£489,000</td><td>False and misleading statements</td>
      </tr>
      <tr>
        <td><a href="/publication/final-notices/esmeralda-toni-2026.pdf">Esmeralda Toni</a></td>
        <td>12/08/2026</td><td>£121,200</td><td>False and misleading statements</td>
      </tr>
    </tbody>
  </table>
`;

describe("FCA annual fines scraper", () => {
  it("retains both adjacent 2026 official table rows", () => {
    const records = parseFcaFineTable(table, 2026);

    expect(records).toHaveLength(2);
    expect(records.map((record) => record.firm)).toEqual([
      "Paul Vincent Taylor",
      "Esmeralda Toni",
    ]);
    expect(records.map((record) => record.amount)).toEqual([489000, 121200]);
    expect(records.every((record) => record.finalNoticeUrl.includes("2026.pdf"))).toBe(true);
  });

  it("reads the fine when the cell also names another sum", () => {
    expect(parseCurrency("£900,000 (and \u00a0disgorgement of €362,950)")).toBe(900_000);
    expect(parseCurrency("£264,772,619.95")).toBe(264_772_619.95);
    expect(parseCurrency("£1.5 million")).toBe(1_500_000);
    expect(parseCurrency("£1.1bn")).toBe(1_100_000_000);
    expect(parseCurrency("£17,900")).toBe(17_900);
    expect(parseCurrency("No fine")).toBe(0);
  });

  it("applies the date cutoff without dropping later rows", () => {
    const records = parseFcaFineTable(table, 2026, new Date("2026-08-12T00:00:00Z"));
    expect(records).toHaveLength(2);
  });
});

describe("FCA database writes", () => {
  it("refreshes both public views in the sole datastore", () => {
    const source = readFileSync(resolve(process.cwd(), "scripts/scraper/scrapeFcaFines.ts"), "utf8");
    expect(source).toContain("SELECT refresh_fca_fine_trends()");
    expect(source).toContain("refreshAllFinesSerialised(sql)");
    expect(source).not.toContain("HORIZON_DB_URL");
    expect(source).not.toContain("dual-write");
  });

  it("tracks the monetary FCA feed separately from the broader enforcement feed", () => {
    const source = readFileSync(resolve(process.cwd(), "scripts/scraper/scrapeFcaFines.ts"), "utf8");
    expect(source).toContain("const PRIMARY_RUN_REGULATOR = 'FCA_FINES'");
    expect(source).toContain("runId = await insertPrimaryFcaRun(runSql)");
    expect(source).toContain("status: 'error'");
    expect(source.indexOf("runId = await insertPrimaryFcaRun(runSql)")).toBeLessThan(
      source.indexOf("for (const year of yearsToScrape)"),
    );
  });
});

describe("the Fraud label", () => {
  const tags = (summary: string) => breachCategoriesFor(summary, null);

  it("is not given for careless or unclear information", () => {
    const results = tags("The Final Notice refers to breaches of the Listing Rules and Listing Principle 1 relating to the publication of misleading information.");
    expect(results).not.toContain("FRAUD");
    expect(results[0]).toBe("DISCLOSURE");
    expect(tags("breaches of Listing Rules 1.3.3R related to misleading information not to be published in the financial services sector.")[0]).toBe("DISCLOSURE");
    expect(tags("For failing to ensure that communications with customers were clear fair and not misleading.")).not.toContain("FRAUD");
    expect(tags("Breaches of the rules in relation to misleading consumers to claims in the claims management sector.")[0]).toBe("CONDUCT");
  });

  it("stays where the notice says somebody meant it", () => {
    for (const summary of [
      "For deliberately misleading vulnerable customers for personal gain.",
      "For deliberately providing false and misleading information in his own mortgage applications.",
      "For altering certain client files to attempt to mislead the FSA as to the controls.",
      "For dishonest conduct.",
    ]) expect(tags(summary)).toContain("FRAUD");
  });

  it("comes off older records that only had it for the word misleading", () => {
    const metro = { summary: "breaches of Listing Rules 1.3.3R related to misleading information not to be published", url: null, categories: ["FRAUD"] };
    expect(withoutWrongFraudTag(metro)).toMatchObject({ breachType: "DISCLOSURE", categories: ["DISCLOSURE"] });
    expect(withoutWrongFraudTag({ ...metro, summary: "For deliberately misleading vulnerable customers." })).toBeNull();
    expect(withoutWrongFraudTag({ ...metro, summary: "For falsifying documents." })).toBeNull();
  });
});

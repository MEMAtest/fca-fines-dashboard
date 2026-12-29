import { describe, expect, it } from "vitest";
import { readCnvFines, shareCnvFines } from "../lib/cnvFines.js";
import { ftnoPenalty } from "../lib/ftnoPenalty.js";
import { parseCimaAmount } from "../scrapeCima.js";
import { buildCnvRecord, withFines, type CnvRow } from "../scrapeCnv.js";

describe("Finanstilsynet penalties", () => {
  it.each([
    ["has decided to impose a violation penalty of NOK 1 500 000 on X LLP.", 1_500_000],
    ["Finanstilsynet imposes a violation penalty on X S.A., in the amount of NOK 200 0001 for its breach.", 200_000],
    ["ilegger Finanstilsynet Bank A/S et overtredelsesgebyr på NOK 50 millioner.", 50_000_000],
    ["et overtredelsesgebyr på 5 000 000 – fem millioner - kroner for markedsmanipulasjon", 5_000_000],
    ["The shares were worth NOK 8 849 998. No penalty is imposed.", null],
    ["et overtredelsesgebyr kan være maksimalt NOK 10 000 000", null],
  ])("%s", (text, sum) => expect(ftnoPenalty(text)).toBe(sum));
});

const RESOLUTION = `RESUELVE: ARTÍCULO 1°.- Aplicar a los señores Ana GOMEZ y Luis PEREZ la sanción de MULTA, que se fija en la suma
  de PESOS SEIS MILLONES ($6.000.000) a cada uno de ellos. ARTÍCULO 2º.- Imponer solidariamente a ACME BURSÁTIL S.A. y su
  director Juan DIAZ la sanción de MULTA que se fija en la suma de PESOS DIECIOCHO MILLONES ($ 18.000.000.-). ARTÍCULO 3°.- El
  pago de la multa deberá hacerse efectivo en CINCO (5) días.`;

describe("CNV fines", () => {
  it("gives each person their own sum and counts a joint fine once, on the company", () => {
    const shares = shareCnvFines(["GOMEZ ANA", "PEREZ LUIS", "DIAZ JUAN", "ACME BURSATIL S.A."], readCnvFines(RESOLUTION)!);
    expect([...shares].map(([party, share]) => [party, share.amount])).toEqual([
      ["GOMEZ ANA", 6_000_000], ["PEREZ LUIS", 6_000_000], ["DIAZ JUAN", null], ["ACME BURSATIL S.A.", 18_000_000]]);
    expect(shares.get("DIAZ JUAN")?.note).toContain("counted once, on the ACME BURSATIL S.A. entry");
  });
  it("reads nothing when one of the fines has no clear sum", () => {
    expect(readCnvFines(RESOLUTION.replace("($6.000.000)", "(ver anexo)"))).toBeNull();
  });
  it("puts the sum on the record without moving its identity, and only where the decision is a fine", async () => {
    const row = (party: string, decision: string): CnvRow => ({ resolutionNumber: "R-1", dateIssued: "2026-01-02", caratula: "", party, resolutionUrl: "https://x/1", proceedingStage: "conclusion", decision });
    const rows = [row("GOMEZ ANA", "Multa"), row("DIAZ JUAN", "Absolución")];
    const read = await withFines(rows, async () => RESOLUTION);
    expect(buildCnvRecord(read[0])).toMatchObject({ amount: 6_000_000, contentHash: buildCnvRecord(rows[0]).contentHash });
    expect(buildCnvRecord(read[1]).amount).toBeNull();
    expect(await withFines(rows, async () => { throw new Error("down"); })).toEqual(rows);
  });
});

it("reads Cayman dollars written CI$", () => {
  expect(parseCimaAmount("has imposed discretionary administrative fines totalling CI$95,409.11 on the company")).toBe(95409.11);
});

import { describe, expect, it } from "vitest";
import { getRegulatorCoverage } from "../../../src/data/regulatorCoverage.js";
import { CMVM_DECISIONS_URL, reviewCmvmTables } from "../reviewCmvmDecisions.js";

const table = (rows: string) => `<table><tr><th>Nº Processo</th><th>​​Agente</th>
  <th>Tipo de ilícito</th><th>Decisão da CMVM e sanção aplicada pela CMVM</th>
  <th>Impugnação judicial</th><th>Decisão dos tribunais</th><th>Recurso</th></tr>${rows}</table>`;
const row = `<tr><td>22/2023</td><td>Salvador &amp; Falcato, SROC, Lda.</td>
  <td>Deveres de Prevenção</td><td><p>06/10/2023</p><p><a href="https://www.cmvm.pt/CKEditorReactive/FileDownload?GUID=26061ecb-d09b-4357-8c72-a5b61e3c15db">Decisão</a></p><p>Coima: €20.000</p></td><td>Não</td><td></td><td></td></tr>`;
const reprimand = row.replace("22/2023", "26/2022").replace("06/10/2023", "21/12/2022")
  .replace("Salvador &amp; Falcato, SROC, Lda.", "\u200bCedrus Atlântica – Sociedade de Capital de Risco, S.A.")
  .replace("Coima: €20.000", "admoestação").replace("https://www.cmvm.pt/CKEditorReactive/FileDownload", "/CKEditorReactive/rest/api/Download")
  .replace("26061ecb-d09b-4357-8c72-a5b61e3c15db", "c141cbde-8373-4451-a23e-e090ca828130");

describe("CMVM register review", () => {
  it("reads the two official decision tables, preserving the record date, link and sanction type", () => {
    const report = reviewCmvmTables(table(row) + table(reprimand));
    expect(report.reviewOnly).toBe(true);
    expect(report.candidates).toMatchObject([
      { proceeding: "22/2023", party: "Salvador & Falcato, SROC, Lda.", decisionDate: "2023-10-06", outcome: "fine", amountEur: 20_000 },
      { proceeding: "26/2022", decisionDate: "2022-12-21", outcome: "reprimand", amountEur: null,
        decisionUrl: "https://www.cmvm.pt/CKEditorReactive/rest/api/Download?GUID=c141cbde-8373-4451-a23e-e090ca828130" },
    ]);
    expect(getRegulatorCoverage("CMVM")?.officialSources?.[0]?.url).toBe(CMVM_DECISIONS_URL);
    expect(getRegulatorCoverage("CMVM")?.feedContract.minimumHealthyRecords).toBe(13);
  });

  it.each([
    ["Salvador", "[Divulgação em regime de anonimato]", "anonymous"],
    ["Não", "Sim", "contested"],
    ["</td><td></td>", "</td><td>Tribunal</td>", "contested"],
    ["Salvador", "Outra, S.A.<br>Salvador", "complex"],
    ["Coima:", "Coimas:", "complex"],
    ["€20.000", "€20.000 (parcialmente suspensa)", "complex"],
    ["06/10/2023", "31/02/2023", "malformed"],
    ["www.cmvm.pt", "www.cmvm.pt.example", "malformed"],
  ])("holds %s → %s", (original, changed, reason) => {
    const report = reviewCmvmTables(table(row.replace(original, changed)) + table(reprimand));
    expect(report.candidates).toHaveLength(1);
    expect(report.held).toMatchObject({ [reason]: 1 });
  });
  it("fails closed for an empty, partial or duplicated register", () => {
    expect(() => reviewCmvmTables("")).toThrow("Expected populated");
    expect(() => reviewCmvmTables(table(row))).toThrow("Expected populated");
    expect(() => reviewCmvmTables(table(row) + table(row))).toThrow("Duplicate CMVM");
  });
});

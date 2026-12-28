import { describe, expect, it } from "vitest";
import { buildCmvmRegisterRecords, describeCmvmCase, parseCmvmRegister, payable } from "../lib/cmvmRegister.js";
import { buildCmvmReviewedRecords, cmvmRecordsFrom, withdrawnCmvmRows } from "../scrapeCmvm.js";

const link = (n: number) => `<a href="/CKEditorReactive/FileDownload?GUID=00000000-0000-0000-0000-00000000000${n}">Decisão</a>`;
const row = (...cells: string[]) => `<tr>${cells.map((cell) => `<td>${cell}</td>`).join("")}</tr>`;
const HEAD = row("Nº Processo", "Agente", "Tipo de ilícito", "Decisão da CMVM", "Impugnação judicial", "Decisão dos tribunais", "Recurso");
const register = (...rows: string[]) => parseCmvmRegister(`<table>${HEAD}${rows.join("")}</table>`);
const HIDDEN = "[Divulgação em regime de anonimato]";

describe("Portugal's register of decisions", () => {
  it("reads named, unnamed and reprimanded parties", () => {
    const cases = register(
      row("1/2026", HIDDEN, "Auditores", `05/03/2026 ${link(1)} Coima: €15.000`, "Não", "", ""),
      row("2/2026", "Banco Exemplo, S.A.", "Deveres de Prevenção do Branqueamento de Capitais", `9/01/2026 ${link(2)} Admoestação`, "Não", "", ""));
    expect(cases.map((item) => [item.party, item.date, payable(item)])).toEqual([[null, "2026-03-05", 15_000], ["Banco Exemplo, S.A.", "2026-01-09", null]]);
    expect(describeCmvmCase(cases[1])).toBe("The CMVM reprimanded Banco Exemplo, S.A. for breaching duties to prevent money laundering and terrorist financing (case 2/2026).");
    expect(buildCmvmRegisterRecords(cases, "https://www.cmvm.pt/x")[0]).toMatchObject({ firmIndividual: "Unnamed party (CMVM)", amount: 15_000, breachCategories: ["GOVERNANCE"] });
  });
  it("never shows a suspended, disputed or changed fine as an amount", () => {
    const decided = (sanction: string, challenged: string, ruling = "", appeal = "") => payable(register(row("3/2024", "Banco Exemplo, S.A.", "Auditores", `01/02/2024 ${link(3)} ${sanction}`, challenged, ruling, appeal))[0]);
    expect(decided("Coima: €25.000 (suspensa)", "Não")).toBeNull();
    expect(decided("Coima: €25.000 (parcialmente suspensa)", "Não")).toBeNull();
    expect(decided("Coima: €25.000", "Sim")).toBeNull();
    expect(decided("Coima: €25.000", "Sim", "Sentença que confirma a decisão da CMVM, reduzindo o valor da coima", "Não")).toBeNull();
    expect(decided("Coima: €25.000", "Sim", "Sentença que confirma integralmente a decisão da CMVM", "Sim")).toBeNull();
    expect(decided("Coima: €25.000", "Sim", "Acórdão que confirma a decisão, suspendendo a execução da coima", "Não")).toBeNull();
    expect(decided("Coima: €25.000 (suspensa na sua execução)", "Não")).toBeNull();
    expect(decided("Coima: €25.000", "Sim", "Sentença que confirma integralmente a decisão da CMVM", "Não")).toBe(25_000);
    expect(decided("Coima: €25.000", "Sim", "Acórdão que confirma a decisão, não suspendendo a execução da coima", "Não")).toBe(25_000);
  });
  it("gives each named party its own fine, and reads rulings on later rows", () => {
    const cases = register(
      row("4/2023", "Exemplo Capital – Sociedade de Capital de Risco, S.A., Ana Exemplar e Rui Modelo", "Auditores", `01/02/2023 ${link(4)} Coima: - Exemplo SC: €100.000 (parcialmente suspensa) - Ana Exemplar: €25.000 - Rui Modelo: €12.500`, "Sim (pelo arguido Ana Exemplar)", "", ""),
      row("Sentença que confirma parcialmente a decisão", ""));
    expect(cases.map((item) => [item.party, payable(item), item.court])).toEqual([["Exemplo Capital – Sociedade de Capital de Risco, S.A.", null, "none"], ["Ana Exemplar", null, "changed"], ["Rui Modelo", 12_500, "none"]]);
    expect(new Set(buildCmvmRegisterRecords(cases, "https://www.cmvm.pt/x").map((record) => record.contentHash)).size).toBe(3);
  });
  it("leaves out anyone a court cleared", () => {
    expect(register(row("5/2023", "Banco Exemplo, S.A.", "Auditores", `01/02/2023 ${link(5)} Coima: €10.000`, "Sim", "Sentença que absolve a arguida", "Não"))).toEqual([]);
    expect(register(row("5/2023", "Banco Exemplo, S.A.", "Auditores", `01/02/2023 ${link(5)} Coima: €10.000`, "Sim", "Sentença que absolve o Arguido", "Não"))).toEqual([]);
    const several = register(row("6/2023", "Banco Exemplo, S.A., Ana Maria Costa e Rui Jorge Modelo", "Auditores", `01/02/2023 ${link(5)} Coimas: - Banco Exemplo, S.A.: €30.000 - Ana Maria Costa: €20.000 - Rui Jorge Modelo: €10.000`, "Sim", "Sentença que confirma parcialmente a decisão e absolve a arguida Ana Costa", "Não"));
    expect(several.map((item) => item.party)).toEqual(["Banco Exemplo, S.A.", "Rui Jorge Modelo"]);
  });
  it("never turns a fine it cannot read into a reprimand", () => {
    expect(register(row("9/2023", HIDDEN, "Auditores", `01/02/2023 ${link(9)} Coima: valor não divulgado`, "Não", "", ""))).toEqual([]);
  });
  it("applies a challenge to everyone when it does not name a listed party", () => {
    const fines = (challenged: string) => register(row("7/2023", "Banco Exemplo, S.A. e Rui Jorge Modelo", "Auditores", `01/02/2023 ${link(7)} Coimas: - Banco Exemplo (Portugal), S.A.: €30.000 - Rui Jorge Modelo: €10.000`, challenged, "", "")).map(payable);
    expect(fines("Sim (pelo arguido Rui Modelo)")).toEqual([30_000, null]);
    expect(fines("Sim (pelo segundo arguido)")).toEqual([null, null]);
  });
  const page = (sanction: string, ruling = "") => `<table>${HEAD}${row("22/2023", "Salvador & Falcato, SROC, Lda.", "Auditores", `06/10/2023 ${link(6)} ${sanction}`, ruling ? "Sim" : "Não", ruling, "")}</table>`;
  const hashOf = (html: string) => cmvmRecordsFrom(html).records.filter((record) => record.dateIssued.startsWith("2023-10-06")).map((record) => record.contentHash);
  it("keeps one identity for a case, whatever becomes of its fine", () => {
    const stored = buildCmvmReviewedRecords().find((record) => record.dateIssued.startsWith("2023-10-06"))!;
    expect(hashOf(page("Coima: €20.000"))).toEqual([stored.contentHash]);
    expect(hashOf(page("Coima: €20.000", "Sentença que confirma parcialmente"))).toEqual([stored.contentHash]);
    const other = (sum: string) => buildCmvmRegisterRecords(register(row("8/2025", "Banco Exemplo, S.A.", "Auditores", `01/02/2025 ${link(8)} ${sum}`, "Não", "", "")), "https://www.cmvm.pt/x")[0].contentHash;
    expect(other("Coima: €20.000")).toBe(other("Coima: €20.000 (suspensa)"));
  });
  it("takes back a stored case once the party is cleared, but not one that left the register", () => {
    const cleared = page("Coima: €20.000", "Sentença que absolve a arguida");
    expect(hashOf(cleared)).toEqual([]);
    const { records, listed } = cmvmRecordsFrom(cleared);
    const stored = [{ id: "a", hash: "old", proceeding: "22/2023" }, { id: "b", hash: "older", proceeding: "1/2015" }, { id: "c", hash: records[0].contentHash, proceeding: "22/2023" }];
    expect(withdrawnCmvmRows(stored, new Set(records.map((record) => record.contentHash)), listed)).toEqual(["a"]);
  });
});

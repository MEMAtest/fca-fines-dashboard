import { describe, expect, it } from "vitest";
import { getRegulatorCoverage } from "../../../src/data/regulatorCoverage.js";
import { CMVM_DECISIONS_URL, readCmvmUnnamedDecisions, reviewCmvmTables } from "../reviewCmvmDecisions.js";
import { buildCmvmUnnamedRecords, loadCmvmRecords } from "../scrapeCmvm.js";
import { isUnnamedPartyName } from "../lib/entityName.js";
import { drainRunWarnings } from "../lib/runWarnings.js";
import { classifyEnforcementOutcome } from "../../../src/data/enforcementOutcomes.js";
import { describeFineAmount } from "../../../src/utils/fineAmountLabel.js";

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

describe("CMVM decisions published without a name", () => {
  const unnamed = (id: string, decision: string, challenged = "Não", issue = "Auditores") => row
    .replace("22/2023", id).replace("Salvador &amp; Falcato, SROC, Lda.", "\u200b[Divulgação em regime de anonimato]")
    .replace("Deveres de Prevenção", issue).replace("06/10/2023", "09/07/2026").replace("Coima: €20.000", decision)
    .replace("<td>Não</td>", `<td>${challenged}</td>`);
  const read = (...rows: string[]) => readCmvmUnnamedDecisions(table(row + rows.join("")) + table(reprimand));
  const build = (...rows: string[]) => buildCmvmUnnamedRecords(read(...rows).decisions);
  const label = (record: ReturnType<typeof build>[number]) => describeFineAmount({
    amount: record.amount, summary: record.summary,
    monetary_penalty_status: classifyEnforcementOutcome({ breachType: record.breachType, summary: record.summary, amountGbp: record.amountGbp }).monetaryPenaltyStatus,
  } as never).value;

  it("keeps a payable fine's amount and leaves named rows to review", () => {
    const [record, ...rest] = build(unnamed("11/2026", "Coima: €25.000"));
    expect(rest).toEqual([]);
    expect(record).toMatchObject({ firmIndividual: "Unnamed party (CMVM-11-2026)", firmCategory: "Unnamed party", amount: 25_000, dateIssued: "2026-07-09", breachType: "Auditor duties" });
    expect(record.summary).toBe("The CMVM fined an unnamed party €25,000 for breaching auditor duties (case 11/2026).");
  });

  it.each([
    ["Coima: €25.000 (suspensa)", "Não", "The whole fine is suspended.", "Fine suspended"],
    ["Coimas: € 120.000 (parcialmente suspensa)", "Sim", "The fine is partly suspended. The decision was challenged in court.", "Fine partly suspended"],
    ["Admoestação", "Não", "The CMVM reprimanded an unnamed party", "Non-monetary"],
  ])("never counts %s as money paid", (decision, challenged, text, shown) => {
    const [record] = build(unnamed("12/2026", decision, challenged));
    expect(record.amount).toBeNull();
    expect(record.summary).toContain(text);
    expect(label(record)).toBe(shown);
  });

  it("holds a decision with several parties or an impossible date", () => {
    const report = read(unnamed("1/2026", "Coimas: Arguida X: €10.000 Arguida Y: €5.000"), unnamed("2/2026", "Coima: €5.000").replace("09/07/2026", "31/02/2026"));
    expect(report).toEqual({ decisions: [], held: 2 });
  });

  it("updates a case in place when its fine or document is corrected", () => {
    const [before] = build(unnamed("3/2026", "Coima: €5.000"));
    const [after] = build(unnamed("3/2026", "Coima: €4.000 (suspensa)").replace("26061ecb", "36061ecb"));
    const [other] = build(unnamed("4/2026", "Coima: €5.000"));
    expect(after.contentHash).toBe(before.contentHash);
    expect(other.contentHash).not.toBe(before.contentHash);
    // Same day, same amount, and the site drops ?GUID= from links: the label has to tell them apart.
    expect(other.firmIndividual).not.toBe(before.firmIndividual);
    expect([before, other].every((record) => isUnnamedPartyName(record.firmIndividual))).toBe(true);
  });

  it("carries on when the website search is down, says so, and stops when the register is", async () => {
    const register = async () => ({ ...read(unnamed("5/2026", "Coima: €5.000")), named: reviewCmvmTables(table(row.replace("22/2023", "99/2026")) + table(reprimand)).candidates });
    const records = await loadCmvmRecords(register, async () => { throw new Error("search timed out"); });
    expect(records).toHaveLength(11);
    expect(drainRunWarnings()).toEqual([expect.stringContaining("99/2026"), expect.stringContaining("search timed out")]);
    await expect(loadCmvmRecords(async () => { throw new Error("register down"); }, async () => [])).rejects.toThrow("register down");
  });
});

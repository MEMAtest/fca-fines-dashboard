import { CMVM_DECISIONS_URL } from "../reviewCmvmDecisions.js";

/**
 * Named, unchallenged decisions read from the CMVM's own decisions register and
 * approved for publication on 26 December 2026. The news search used by the live
 * loader does not return them. `reviewCmvmDecisions.ts` re-reads the register;
 * a new decision is added here only after review. Shared, suspended, anonymous
 * and court-challenged outcomes stay out.
 */
export interface CmvmReviewedDecision {
  proceeding: string;
  party: string;
  decisionDate: string;
  /** null = reprimand (admoestação), which carries no money. */
  amountEur: number | null;
  duties: "aml" | "aml-audit" | "intermediary";
  /** Offence wording as printed in the register. */
  issue: string;
  decisionUrl: string;
}

const download = (guid: string) => `https://www.cmvm.pt/CKEditorReactive/rest/api/Download?GUID=${guid}`;
const file = (guid: string) => `https://www.cmvm.pt/CKEditorReactive/FileDownload?GUID=${guid}`;
const AML = "Deveres de Prevenção de Branqueamento de Capitais e Financiamento do Terrorismo";

export const CMVM_REGISTER_URL = CMVM_DECISIONS_URL;

export const CMVM_REVIEWED_DECISIONS: CmvmReviewedDecision[] = [
  { proceeding: "22/2023", party: "Salvador & Falcato, SROC, Lda.", decisionDate: "2023-10-06", amountEur: 20_000, duties: "aml", issue: AML, decisionUrl: file("26061ecb-d09b-4357-8c72-a5b61e3c15db") },
  { proceeding: "30/2023", party: "Tocha, Chaves & Associados, Sociedade de Revisores Oficiais de Contas, Lda.", decisionDate: "2023-09-13", amountEur: 5_000, duties: "aml", issue: AML, decisionUrl: file("6634f535-5cc9-4536-b551-8f2d22ea59c0") },
  { proceeding: "09/2018", party: "GNB Real Estate – Sociedade Gestora de Investimento Coletivo, S.A.", decisionDate: "2023-03-09", amountEur: 100_000, duties: "aml", issue: AML, decisionUrl: download("86e352c5-cd75-45b4-80e0-1807f4c6658c") },
  { proceeding: "78/2019", party: "Roberto, Silva, Matos & Associados, SROC, Lda.", decisionDate: "2023-01-19", amountEur: null, duties: "aml-audit", issue: "Auditores e Deveres de Prevenção de Branqueamento de Capitais e Financiamento do Terrorismo", decisionUrl: download("8a1b2740-d93b-4ed7-8ca8-40c5602bd210") },
  { proceeding: "27/2022", party: "Quadrantis Capital – Sociedade de Capital de Risco, S.A.", decisionDate: "2023-01-12", amountEur: null, duties: "aml", issue: AML, decisionUrl: download("5173a4e3-15d9-46be-9b48-4f8c4e3c6c1e") },
  { proceeding: "25/2022", party: "Growth Partners Capital – Sociedade de Capital de Risco, S.A.", decisionDate: "2022-12-21", amountEur: null, duties: "aml", issue: AML, decisionUrl: download("e6210354-7f3f-4670-9881-ca23e06ea8fc") },
  { proceeding: "26/2022", party: "Cedrus Atlântica – Sociedade de Capital de Risco, S.A.", decisionDate: "2022-12-21", amountEur: null, duties: "aml", issue: AML, decisionUrl: download("c141cbde-8373-4451-a23e-e090ca828130") },
  { proceeding: "19/2022", party: "Golden Monarque – Sociedade de Capital de Risco, S.A.", decisionDate: "2022-11-11", amountEur: null, duties: "aml", issue: AML, decisionUrl: download("d01d46f0-b8cc-4d39-b5c3-31ce8f79a39e") },
  { proceeding: "17/2022", party: "Lince Capital – Sociedade de Capital de Risco, S.A.", decisionDate: "2022-11-03", amountEur: null, duties: "aml", issue: AML, decisionUrl: download("716f90e9-8e03-4def-a3cb-80a8633f1fcb") },
  { proceeding: "26/2020", party: "Banco Comercial Português, S.A.", decisionDate: "2022-06-02", amountEur: 50_000, duties: "intermediary", issue: "Deveres dos Intermediários Financeiros", decisionUrl: download("fc223b1f-7724-471a-a180-f677931f2529") },
];

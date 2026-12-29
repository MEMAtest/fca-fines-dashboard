import { reviewRoute } from "./countrySanctionsReview.js";
import { formatDate, type CountryView } from "./countryView.js";
import { getCurrentFatfAssessment } from "./fatfAssessmentV4.js";
import { getFatfAssessmentLink } from "./fatfAssessmentLinks.js";
import { FATF_SOURCE_URL, FATF_CHANGE_LOG } from "./fatfStatus.js";
import { EU_HIGH_RISK_LIST, EU_HIGH_RISK_SOURCE_URL, EU_HIGH_RISK_PENDING } from "./euHighRiskList.js";
import { buildSanctionsStatement } from "./countrySanctionsStatement.js";

// Reference the amending decisions when the snapshot's recorded end date has
// passed. A renewal is not confirmation of every measure or named designation.
const euReviewDecisions: Readonly<Record<string, string>> = {
  BI: "2197", CD: "2731", GN: "2317", NE: "2277", SD: "2261",
};

// The order selects a practical onboarding example, not a ranking of threats.
// A historical rating describes a country's controls, not the customer.
const topics = [
  ["IO5", "making company ownership transparent", "Trace company ownership to the people in control. If someone acts for another person, confirm their authority and who benefits."],
  ["IO4", "applying preventive checks in businesses", "Verify the business’s activities and licences independently. For an individual, check that expected payments fit their occupation and income."],
  ["IO3", "supervision of regulated firms", "Check a firm’s permissions against the regulator’s register. If an individual uses an intermediary, establish who receives the funds and why."],
  ["IO7", "money laundering investigations and prosecutions", "For a company, reconcile payments with contracts and invoices. For an individual, ask for evidence of the source of any unusual funds."],
  ["IO2", "international cooperation", "Trace cross-border payments to the end recipient. Confirm overseas company records independently and ask individuals why they use an intermediary."],
  ["IO6", "use of financial intelligence", "Establish who normally pays the business and where the money goes. Ask individuals to explain transfers through unrelated accounts."],
  ["IO8", "recovery of criminal assets", "Check how a business acquired its assets. For a large personal transfer, verify the sale, inheritance or other source behind it."],
  ["IO1", "identification of financial crime risks", "Check the firm’s customers and trading locations. For an individual, establish the source of funds and expected payment destinations."],
  ["IO9", "terrorist financing investigations", "Check the purpose and recipients of transfers, especially where a business or individual collects funds for others."],
  ["IO10", "targeted measures against terrorist financing", "Identify beneficiaries and intermediaries, including those acting for a company or an individual. Resolve possible sanctions matches before proceeding."],
  ["IO11", "measures against proliferation financing", "For trade payments, verify the goods, end user and shipping route. Ask individuals making payments for a business to explain their role."],
] as const;

export function countryBrief(view: CountryView, asOf = new Date()) {
  const { country: { name, iso2 }, fatf, lastPlenary } = view;
  const subject = /^(?:BS|VG|KY|CF|CD|CG|DO|MV|NL|PH|AE|GB|US|VI|TC|MH|SB|CK)$/.test(iso2) ? "the " + name : name;
  const assessment = getCurrentFatfAssessment(iso2);
  const link = getFatfAssessmentLink(iso2);
  const sources = [{ label: "FATF lists", url: FATF_SOURCE_URL }];
  if (link) sources.push({ label: "Country assessment", url: link.reportUrl });
  const change = FATF_CHANGE_LOG.find(c => c.iso2 === iso2 && c.date <= lastPlenary);
  const eu = EU_HIGH_RISK_LIST[iso2];
  const overlay = view.riskV3.overlays.sanctions;
  const { route } = reviewRoute(overlay, asOf);
  const verify = route === "verify-instrument-dates" || route === "verify-coverage";
  const sanctions = buildSanctionsStatement({
    iso2, name, sanctions: { iso2, programs: overlay.programs.filter(p => p.legalStatus === "active" && p.relationship === "direct-country-exposure") },
    coverageComplete: !verify,
  });
  const action = fatf?.listing === "call-for-action";
  let context = action
    ? "FATF calls for " + (fatf.requiredAction === "countermeasures" ? "countermeasures" : "enhanced due diligence") + " for " + name + "."
    : fatf
      ? fatf.since ? "FATF placed " + subject + " under increased monitoring on " + formatDate(fatf.since) + "." : "FATF lists " + subject + " for increased monitoring."
      : change?.change === "removed" && change.listing === "increased-monitoring"
        ? "FATF removed " + subject + " from increased monitoring on " + formatDate(change.date) + "."
        : "FATF did not include " + subject + " on its grey or black list on " + formatDate(lastPlenary) + ".";
  if (iso2 === "RU" && view.regulatory.suspended) {
    context = "FATF suspended Russia’s membership in February 2023. This is separate from inclusion on its grey or black list.";
    sources.push({ label: "FATF suspension", url: "https://www.fatf-gafi.org/en/publications/Fatfgeneral/outcomes-fatf-plenary-october-2026.html" });
  }
  const pendingRemoval = EU_HIGH_RISK_PENDING.removed.some(code => code === iso2);
  const pendingAddition = EU_HIGH_RISK_PENDING.added.some(code => code === iso2);
  if (pendingRemoval || pendingAddition) {
    context += " On " + formatDate(EU_HIGH_RISK_PENDING.adoptedAt) + ", the European Commission adopted a change to " +
      (pendingRemoval ? "remove " + subject + " from" : "add " + subject + " to") +
      " its high-risk list. The change is not yet in force according to the EU list shown here.";
    sources.push({ label: "EU AML list", url: EU_HIGH_RISK_SOURCE_URL });
  } else if (eu) {
    context += " The EU added " + subject + " to its high-risk list for money laundering and terrorist financing on " + formatDate(eu) + ".";
    sources.push({ label: "EU AML list", url: EU_HIGH_RISK_SOURCE_URL });
  }

  const weak = topics.find(([io]) => assessment?.effectiveness[io] === "LE");
  const example = weak ?? topics.find(([io]) => assessment?.effectiveness[io] === "ME");
  const date = assessment?.assessmentDate;
  let checks = "For companies, confirm the owners and purpose of the account. For individuals, check that the expected payments fit their income and circumstances.";
  if (iso2 === "NG") {
    if (!eu && !pendingAddition) {
      context += " The EU removed Nigeria from its high-risk list on 29 Jan 2026.";
      sources.push({ label: "EU decision", url: "https://eur-lex.europa.eu/eli/reg_del/2026/83/oj/eng" });
    }
    context += " In June 2025, Nigeria’s Securities and Exchange Commission warned that CBEX (Crypto Bridge Exchange) was not authorised to offer investment services.";
    checks = "Identify who controls the business. If it offers investments, check its registration with Nigeria’s securities regulator. If a person is moving money for someone else, ask who owns the funds and why.";
    sources.push(
      { label: "FATF decision", url: "https://www.fatf-gafi.org/en/publications/Fatfgeneral/outcomes-FATF-plenary-october-2025.html" },
      { label: "SEC Nigeria warning", url: "https://sec.gov.ng/for-investors/keep-track-of-circulars/illegal-operator-alert-cbex-crypto-bridge-exchange-super-technology-st-technologies-international-ltd/" },
    );
  } else if (!assessment || !date) {
    context += " We don’t have a dated assessment of how well local controls work. Check the latest official findings before relying on those controls.";
  } else if (example && iso2 !== "RU") {
    const topic = assessment.methodology === "2022" && example[0] === "IO4"
      ? "supervision and preventive checks in non-financial professions and businesses"
      : example[1];
    context += " In " + formatDate(date) + ", assessors rated effectiveness in " + topic + (weak ? " as low." : " as moderate.");
    checks = example[2];
  } else {
    context += " The latest review we have of how controls worked in practice was in " + formatDate(date) + ".";
  }

  const broad = sanctions.state === "sectoral" || sanctions.state === "comprehensive";
  if (broad) {
    checks = "Establish whether the service, banks or payment route are restricted. Trace company ownership and control, or verify who an individual is acting for. Resolve any possible prohibition before proceeding.";
  } else if (sanctions.state === "targeted") {
    checks = "Screen the individual and, for companies, their owners and controllers. Resolve possible matches under the applicable rules. A targeted listing does not cover everyone in the country.";
  } else if (sanctions.state === "incomplete") {
    checks = "Identify the people behind each company and check who benefits from the payment. Ask individuals to explain the source and purpose of the funds.";
  }
  if (iso2 === "RU") {
    sources.push({ label: "UK restrictions", url: "https://www.gov.uk/government/publications/russia-sanctions-guidance" });
  }
  const euDecision = route === "verify-instrument-dates" && euReviewDecisions[iso2];
  if (euDecision) {
    sources.push({ label: "EU sanctions decision", url: "https://eur-lex.europa.eu/eli/dec/2026/" + euDecision + "/oj/eng" });
  }
  const restriction = euDecision
    ? "EU decision 2026/" + euDecision + " amended these restrictions. Check the current measures and named parties before proceeding."
    : route === "verify-instrument-dates"
    ? "We could not confirm which restrictions still apply. Check the latest official rules before proceeding."
    : sanctions.regional
    ? sanctions.headline + " Find out which region the business is in, and screen people and companies."
    : sanctions.state === "none"
    ? "We found no country sanctions programme in the UN, UK, EU or US sources checked. Screen people and companies separately."
    : sanctions.state === "incomplete"
      ? "Country sanctions coverage is incomplete. Do not assume there are no restrictions."
      : sanctions.predicate.replace(/^under (.)/, (_, letter: string) => letter.toUpperCase()) + ".";
  return { context, checks, restriction, sources, action, broad, verify, route };
}

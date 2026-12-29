import snapshot from "./countryEvidenceSnapshot.json" with { type: "json" };
import { lookup, oecdAttribution, oecdUrl, type Citation } from "./countryEvidence.js";
import {
  FATF_ASSESSMENT_SOURCE,
  FATF_ASSESSMENT_RETRIEVED_AT,

} from "./fatfAssessmentData.js";
import { getCurrentFatfAssessment as getFatfAssessment } from "./fatfAssessmentV4.js";
import type { CountryRiskContextFactor } from "./countryRiskContext.js";
import { fatfSupplementFor } from "./fatfAssessmentSupplement.js";
import { cafcReports, cafcSource } from "./cafcReports.js";
import { fraudNotices } from "./fraudNotices.js";
import { otherFraudAlerts } from "./otherFraudAlerts.js";
import { getCountryByIso2 } from "./countries.js";

type PoliceCounts = Partial<Record<"fraud"|"cyber"|"laundering"|"group", {current:number;previous:number|null}>>;
export function policeReport(iso: string): {citation: Citation; includesFraudOrCyber: boolean} | null {
  if (iso === "SG") {
    const {combined,scams}=snapshot.singapore;
    return {includesFraudOrCyber:true,citation:{
      id:"singapore",title:"Scams and cybercrime",provider:"SingStat · Singapore Police Force · Crime Cases Recorded, Annual",
      date:"2025",url:snapshot.meta.singapore.url,checked:snapshot.meta.singapore.at.slice(0,10),scored:false,
      finding:"Police recorded "+combined.current.toLocaleString("en-GB")+" scam and cybercrime cases in 2025, including "+
        scams.current.toLocaleString("en-GB")+" scams. In 2024, the figures were "+combined.previous.toLocaleString("en-GB")+
        " cases, including "+scams.previous.toLocaleString("en-GB")+" scams.",
      limitation:"Recorded cases, not convictions. Scams are included in the total. Singapore Open Data Licence v1.0: https://data.gov.sg/open-data-licence",
    }};
  }
  if (iso === "PA") {
    const {reports, software} = snapshot.panama;
    return { includesFraudOrCyber:true, citation:{
      id: "panamaFraud", title: "Fraud reports", provider: "Panama · Ministerio Público, Centro de Estadísticas · CC BY",
      url: "https://www.datosabiertos.gob.pa/dataset/pgn-informe-estadistico-de-delitos-de-estafas-y-otros-fraudes-de-enero-a-junio-2026",
      date: "Jan–Jun 2026", checked:snapshot.meta.panamaFraud.at.slice(0,10), scored:false,
      finding: reports.toLocaleString("en-GB") + " fraud reports in the first half of 2026, including " + software + " involving changes to or manipulation of software.",
      limitation:"RegActions counted reports in the national dataset. These are allegations, not convictions, losses or an annual crime rate.",
    }};
  }
  const counts = lookup<PoliceCounts>(snapshot.offences, iso);
  if (!counts) return null;
  const labels = {
    fraud: "Fraud", cyber: "Offences against computer systems",
    laundering: "Money laundering", group: "Participation in an organised criminal group",
  };
  const lines = (Object.keys(labels) as (keyof typeof labels)[]).flatMap(key => {
    const n = counts[key];
    if (!n) return [];
    const prior = n.previous === null ? "" : " (" + n.previous.toLocaleString("en-GB") + " in 2023)";
    return [labels[key] + ": " + n.current.toLocaleString("en-GB") + prior + "."];
  });
  const citation: Citation = {
    id: "estat", title: "Police-recorded offences", provider: "Eurostat · CRIM_OFF_CAT",
    url: "https://doi.org/10.2908/CRIM_OFF_CAT", checked: snapshot.meta.estat.at.slice(0,10),
    date: "2024", scored: false, finding: "2024 · " + lines.join(" "),
    limitation: "Offences recorded by police, not convictions. Reporting practices differ. RegActions selected these figures; Eurostat is not responsible for this presentation.",
  };
  return {citation, includesFraudOrCyber: !!(counts.fraud || counts.cyber)};
}

export function financialCrimeFacts(code: string): Partial<Record<CountryRiskContextFactor, Citation[]>> {
  const out: Partial<Record<CountryRiskContextFactor, Citation[]>> = {};
  const iso = code.toUpperCase();
  const meta = snapshot.meta;
  for (const id of ["toc", "protocol"] as const) {
    const action = lookup<string>(snapshot[id], iso);
    if (!action) continue;
    const crime = id === "toc";
    out[crime ? "organised-crime" : "trafficking"] = [
      {
        id,
        scored: false,
        date: action,
        title: crime ? "Organised crime treaty" : "Trafficking protocol",
        provider: "UN Treaty Collection",
        url: meta[id].url,
        checked: meta[id].at.slice(0, 10),
        finding:
          (crime
            ? "UN Convention against Transnational Organized Crime"
            : "UN Trafficking in Persons Protocol") +
          " · participation recorded " +
          action,
        limitation:
          "The deposit date shows a legal commitment, not how common the crime is or how effectively it is tackled.",
      },
    ];
  }
  const assessment = getFatfAssessment(iso);
  if (assessment?.assessmentDate) {
    const report = fatfSupplementFor(assessment);
    const { IO9, IO10, IO11 } = assessment.effectiveness;
    const labels = { HE: "high", SE: "substantial", ME: "moderate", LE: "low" };
    if (IO9 && IO10 && IO11)
      out["terrorism-proliferation"] = [
        {
          id: "fatf-io",
          scored: false,
          date: assessment.assessmentDate,
          checked: report?.addedAt ?? FATF_ASSESSMENT_RETRIEVED_AT.slice(0, 10),
          provider: "FATF · Immediate Outcomes 9–11" + (report ? " · report p. " + report.sourcePage : ""),
          url: report?.sourceUrl ?? FATF_ASSESSMENT_SOURCE,
          title: "Effectiveness of financing controls",
          finding:
            "Terrorist financing investigations: " +
            labels[IO9] +
            ". Prevention: " +
            labels[IO10] +
            ". Proliferation financing sanctions: " +
            labels[IO11] +
            ".",
          limitation:
            "These grades assess controls, not the level of terrorism. They already contribute to FATF effectiveness and are not counted again.",
        },
      ];
  }
  const reviews = lookup<{ year: number; overall: string; ownership: string }[]>(snapshot.reviews, iso);
  if (reviews) {
    const prior = reviews[reviews.length - 2];
    const current = reviews[reviews.length - 1];
    out["financial-secrecy-offshore"] = [
      {
        id: "eoir",
        title: "Tax information exchange",
        scored: false,
        finding: "Overall: " + current.overall + ". Ownership information: " + current.ownership + "." +
          (prior ? " Previous review (" + prior.year + "): " + prior.overall + " overall, " + prior.ownership + " for ownership." : ""),
        date: String(current.year),
        provider: oecdAttribution,
        url: oecdUrl,
        checked: meta.csv.at.slice(0, 10),
        limitation:
          "Round 2 peer review, not a financial secrecy rating. The year refers to the assessment, not the database update.",
      },
    ];
  }
  const fraud: Citation[] = [];
  const surveyRow = lookup<{request:number|null;sent:number|null;pin:number|null}>(snapshot.findex,iso);
  if (surveyRow) {
    const pct = (v:number) => v > 0 && v < .0005 ? "Under 0.1%" : (v*100).toFixed(1)+"%";
    const { request, sent, pin } = surveyRow;
    fraud.push({
      id:"findex", title:"Requests for money and account details",
      provider:"World Bank · Global Findex 2025 · CC BY 4.0",
      url:"https://www.worldbank.org/en/publication/globalfindex/download-data",
      date:"2024", checked:meta.findex.at.slice(0,10), scored:false,
      finding:[
        request !== null && pct(request)+" of people aged 15+ reported a call or message from a stranger asking for money in the previous year.",
        sent !== null && pct(sent)+" of all people aged 15+ reported sending money.",
        pin !== null && pct(pin)+" of people aged 15+ reported a stranger asking for their mobile money PIN or password.",
      ].filter(Boolean).join(" "),
      limitation:"Survey responses, not confirmed fraud or losses. RegActions rounded the percentages. The groups may overlap.",
    });
  }
  const territory = lookup<number>(snapshot.territories,iso);
  if (territory !== undefined) fraud.push({
    id:"ic3", title:"Internet crime complaints", provider:"FBI IC3 · Internet Crime Report, p. 28",
    url:meta.ic3.url, date:"2025", checked:meta.ic3.at.slice(0,10), scored:false,
    finding:territory+" complaints from this territory to the FBI’s Internet Crime Complaint Center.",
    limitation:"Complainant location, not offender location. These reports are not confirmed offences or a measure of all local crime.",
  });
  const reports = lookup<number>(snapshot.complaints, iso);
  const wires = lookup<number>(snapshot.wires, iso);
  if (reports || wires)
    fraud.push({
      id: "ic3",
      title: "Internet crime reports",
      scored: false,
      date: "2025",
      provider: "FBI IC3 · Internet Crime Report, p. 24",
      url: meta.ic3.url,
      checked: meta.ic3.at.slice(0, 10),
      finding: [
        reports && reports.toLocaleString("en-GB") + " complaints from this jurisdiction.",
        wires && wires.toLocaleString("en-GB") + " reported fraudulent wires sent here.",
      ]
        .filter(Boolean)
        .join(" "),
      limitation:
        "Selected destinations and complainant locations from US reporting. These counts measure different things and cannot be added.",
    });
  const survey = lookup<{ rank: number; mentions: number }>(snapshot.wci, iso);
  if (survey)
    fraud.push({
      id: "wci",
      title: "Cybercrime expert survey",
      scored: false,
      date: "2021",
      provider: "Bruce et al. (2024), World Cybercrime Index, Table S1 · CC BY 4.0",
      url: "https://doi.org/10.1371/journal.pone.0297312",
      checked: meta.wci.at.slice(0, 10),
      finding: "Rank " + survey.rank + " by index score · " + survey.mentions + " nominations.",
      limitation:
        "Expert opinion from 2021, not reported losses or a current crime rate. Only countries with five or more nominations are shown.",
    });
  const notice = lookup(fraudNotices, iso) ?? lookup(otherFraudAlerts, iso);
  if (notice) {
    const [provider, date, url, finding] = notice;
    fraud.push({
      id:"fraud-notice", title:["CU","ER","MH","CK","MS","SS","NR","AI","VA","PW","MC","GW"].includes(iso)
        ? "Fraud and cybercrime · historical example" : "Fraud and cybercrime · official publication",
      provider, date, url, finding, checked:"2026-12-27", scored:false,
      limitation:"This source describes a specific issue, not a national fraud rate or a finding about your customer.",
    });
  }
  const tag = lookup<{ reports:number; lastYear:number }>(cafcReports,iso);
  const country = tag && getCountryByIso2(iso);
  if (tag && country) {
    fraud.push({
      id:"cafc", title:"Fraud reports · historical references in Canada",
      provider:cafcSource.provider, date:cafcSource.period, url:cafcSource.url, checked:cafcSource.checked, scored:false,
      finding:tag.reports === 1
        ? "One report to the Canadian Anti-Fraud Centre named " + country.name + " in its country field, in " + tag.lastYear + "."
        : country.name + " appeared in the country field of " + tag.reports + " reports to the Canadian Anti-Fraud Centre. The latest was in " + tag.lastYear + ".",
      limitation:cafcSource.limitation + " " + cafcSource.licence,
    });
  }
  if (fraud.length) out["fraud-cybercrime"] = fraud;
  return out;
}

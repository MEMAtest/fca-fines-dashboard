import React from "react";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import {
  Document,
  Link,
  Page,
  StyleSheet,
  Text,
  View,
  renderToBuffer,
} from "@react-pdf/renderer";
import {
  buildCountryRiskEvidenceBundle,
  countryRiskEvidenceCsv,
  countryRiskEvidenceRows,
  type CountryRiskEvidenceBundle,
} from "../../../src/data/countryRiskEvidenceExport.js";
import { resolveCountryRiskMethodology } from "../../../src/data/countryRiskMethodology.js";
import { countryRiskV3BandLabel, COUNTRY_RISK_V3_PILLAR_LABELS } from "../../../src/data/countryRiskV3Presentation.js";
import { authoriseDeveloperApiRequest, setDeveloperApiCache } from "../../../server/services/developerApiAccess.js";

type EvidenceFormat = "json" | "csv" | "pdf";

const colours = {
  green: "#0f5132",
  ink: "#17211b",
  muted: "#526057",
  border: "#d7dfda",
  wash: "#f4f7f5",
  gold: "#b58a3a",
};

const styles = StyleSheet.create({
  page: { padding: 34, fontFamily: "Helvetica", color: colours.ink, fontSize: 9, lineHeight: 1.45 },
  brand: { color: colours.green, fontSize: 10, letterSpacing: 1.2, marginBottom: 18 },
  title: { fontSize: 23, fontWeight: 700, lineHeight: 1.2, marginBottom: 8 },
  subtitle: { color: colours.muted, fontSize: 10, lineHeight: 1.3, marginBottom: 20 },
  scoreCard: { backgroundColor: colours.green, color: "#ffffff", padding: 15, marginBottom: 16 },
  score: { fontSize: 26, fontWeight: 700, lineHeight: 1.15, marginBottom: 7 },
  scoreMeta: { fontSize: 9, lineHeight: 1.35, marginTop: 2 },
  section: { marginTop: 10 },
  heading: { fontSize: 12, fontWeight: 700, color: colours.green, borderBottom: `1 solid ${colours.border}`, paddingBottom: 4, marginBottom: 7 },
  row: { flexDirection: "row", borderBottom: `1 solid ${colours.border}`, paddingVertical: 3 },
  key: { width: "28%", fontWeight: 700, paddingRight: 6 },
  value: { width: "46%", paddingRight: 6 },
  status: { width: "14%", color: colours.muted },
  date: { width: "12%", color: colours.muted },
  callout: { borderLeft: `3 solid ${colours.gold}`, backgroundColor: colours.wash, padding: 9, marginTop: 7 },
  source: { marginTop: 3, fontSize: 7, color: colours.muted },
  // From the top: with a line height on the page, the PDF library drops anything placed from the bottom.
  footerLeft: { position: "absolute", top: 811, left: 34, color: colours.muted, fontSize: 7 },
  footerRight: { position: "absolute", top: 811, right: 34, color: colours.muted, fontSize: 7 },
});

const shortDate = (value: string) => value ? value.slice(0, 10) : "";

export function CountryRiskEvidencePdf({ bundle }: { bundle: CountryRiskEvidenceBundle }) {
  // CSV/JSON retain machine fields. The PDF uses the same evidence in plain language.
  const rows = countryRiskEvidenceRows(bundle).filter(row => {
    if(row.section==="overlay" && row.key==="fatf")return false; // already shown in the FATF callout
    if(row.section==="fatf-action" || row.section==="score" && !["sensitivity","minimum-score","full-assessment"].includes(row.key))return false;
    return true;
  }).map(row=>{
    const programme=bundle.v3?.overlays.sanctions;
    if(row.section==="overlay" && row.key==="sanctions" && programme){
      return {...row, status:"", effectiveAt:programme.reviewedAt??"",
        value:!programme.coverageComplete?"Coverage incomplete. Review the official lists.":programme.programs.length?
          programme.programs.length+" programme(s) identified. Check the applicable restrictions.":"No direct programme identified in the sources reviewed. Individual screening is still required."};
    }
    if (row.section === "country-context" || row.section === "country-publication") return row;
    if (bundle.v3 && row.section === "pillar" && Object.prototype.hasOwnProperty.call(COUNTRY_RISK_V3_PILLAR_LABELS, row.key)) {
      const key = row.key as keyof typeof COUNTRY_RISK_V3_PILLAR_LABELS;
      const pillar = bundle.v3.pillars[key];
      const weight = Number((pillar.appliedWeight * 100).toFixed(1));
      return { ...row, key: COUNTRY_RISK_V3_PILLAR_LABELS[key],
        value: pillar.score == null ? "Not available" : `${pillar.score.toFixed(1)} / 10 at ${weight}%` };
    }
    if (row.section === "freshness") {
      const dates = row.value.split("; ").filter(part=>!part.endsWith("=n/a"));
      return {...row, key:row.key.replaceAll("-"," "),status:row.status.replaceAll("-"," "),
        value:dates.map(s=>s.replace("assessment=","Assessment: ").replace("ratings=","Ratings: ")).join(" · ") || "See source date"};
    }
    return {...row, key:row.key.replaceAll("-"," "),status:row.status.replaceAll("-"," "),
      value:row.value.replace("; nearThreshold=true"," · close to a band boundary").replace("; nearThreshold=false","")
        .replace("assessment=","Assessment: ").replace("ratings=","Ratings: ")};
  });
  const grouped = rows.reduce<Record<string, typeof rows>>((acc, row) => {
    (acc[row.section] ??= []).push(row);
    return acc;
  }, {});
  const scoreResult = bundle.v3 ?? bundle.result;
  const score = scoreResult.score === null ? "Not scored" : `${scoreResult.score.toFixed(1)} / 10`;
  return (
    <Document
      title={`${bundle.country.name} country-risk evidence pack`}
      author="RegActions"
      subject={`Public country-risk methodology ${bundle.methodologyVersion}`}
      creator="RegActions"
    >
      <Page size="A4" style={styles.page}>
        <Text style={styles.brand}>REGACTIONS · PUBLIC COUNTRY-RISK EVIDENCE</Text>
        <Text style={styles.title}>{bundle.country.name}</Text>
        <Text style={styles.subtitle}>
          Methodology {bundle.methodologyVersion} · Exported {shortDate(bundle.exportedAt)} · ISO {bundle.country.iso2}/{bundle.country.iso3}
        </Text>
        <View style={styles.scoreCard}>
          <Text style={styles.score}>{score}</Text>
          <Text style={styles.scoreMeta}>
            {scoreResult.band ? countryRiskV3BandLabel(scoreResult.band) : "No band"} · {scoreResult.status.replaceAll("-", " ")}
          </Text>
          <Text style={styles.scoreMeta}>{scoreResult.arithmetic}</Text>
          {bundle.v3?.status === "provisional" && <Text style={styles.scoreMeta}>
            We retained the earlier calculation because an assessment or governance data was missing.
          </Text>}
        </View>
        <View style={styles.callout}>
          <Text>{bundle.surface.fatfAction.explanation}</Text>
          <Link src={bundle.surface.fatfAction.sourceUrl} style={styles.source}>
            FATF source · reviewed {bundle.surface.fatfAction.lastReviewed}
          </Link>
        </View>
        {Object.entries(grouped).map(([section, sectionRows]) => (
          section === "recommended-checks" ?
          <View key={section} style={styles.section} wrap={false}>
            <Text style={styles.heading}>RECOMMENDED CHECKS</Text>
            <Text style={{ marginBottom: 5 }}>{sectionRows[0].value}</Text>
            {sectionRows.slice(1).map((row, i) => (
              <Text key={i} style={{ marginBottom: 2 }}>{i + 1}. {row.value}</Text>
            ))}
          </View> :
          <View key={section} style={styles.section} break={section==="country-publication" && sectionRows.length>=6}>
            {sectionRows.map((row, index) => (
              section === "country-publication" || section === "country-context" ?
              <View key={row.key} wrap={false} style={{paddingVertical:3}}>
                {index === 0 && <Text style={styles.heading}>{section === "country-publication" ? "REGULATORY NOTICES AND REPORTS" : "COUNTRY CONTEXT"}</Text>}
                {section === "country-context" && <Text style={{fontWeight:700}}>{bundle.contextualEvidence.factors.find(f=>f.factor===row.key)?.label}</Text>}
                <Text>{row.value}</Text>
                {row.sourceUrl && <Link src={row.sourceUrl} style={styles.source}>
                  Open source{row.effectiveAt ? " · " + row.effectiveAt : ""}
                </Link>}
              </View> :
              <View key={`${row.key}-${index}`} wrap={false}>
                {index === 0 && <Text style={styles.heading}>{section === "freshness" ? "SOURCE DATES" : section.replaceAll("-", " ").toUpperCase()}</Text>}
                <View style={styles.row}>
                  {row.section === "sanctions-programme" && row.sourceUrl.startsWith("https://")
                    ? <Link src={row.sourceUrl} style={styles.key}>{row.key}</Link>
                    : <Text style={styles.key}>{row.key}</Text>}
                  <Text style={styles.value}>{row.value || "Not available"}</Text>
                  <Text style={styles.status}>{row.status}</Text>
                  <Text style={styles.date}>{shortDate(row.effectiveAt)}</Text>
                </View>
              </View>
            ))}
          </View>
        ))}
        <View style={styles.section} wrap={false}>
          <Text style={styles.heading} minPresenceAhead={54}>HOW TO USE THIS REPORT</Text>
          <Text>Additional research does not add points. {bundle.v3 && "The EU high-risk list or specific financial restrictions can set a minimum score. "}Missing evidence is not treated as zero risk.</Text>
          {bundle.v3?.minimumScore?.evidence?.map(item => (
            <Link key={item.url} src={item.url} style={styles.source}>{item.authority}: {item.reference}</Link>
          ))}
          <Text>{bundle.assurance.disclaimer}</Text>
          <Text style={styles.source}>External sanctions review: {bundle.assurance.externalSanctionsValidation?.replaceAll("-", " ") ?? "not recorded"}</Text>
        </View>
        <Text style={styles.footerLeft} fixed>regactions.com/countries/methodology{bundle.v3 ? "" : "/v2"}</Text>
        <Text style={styles.footerRight} fixed>Public evidence pack</Text>
      </Page>
    </Document>
  );
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });
  const access = await authoriseDeveloperApiRequest(req, res, "/api/country-risk/evidence/{iso2}");
  if (!access) return;
  setDeveloperApiCache(res, access);
  const iso2 = String(req.query.iso2 ?? "").toUpperCase();
  const format = String(req.query.format ?? "json").toLowerCase() as EvidenceFormat;
  const requested = req.query.methodology == null ? null : String(req.query.methodology);
  let methodology: "v2" | "v3";
  try {
    methodology = resolveCountryRiskMethodology(requested);
  } catch {
    return res.status(400).json({ error: `Unsupported methodology: ${requested}` });
  }
  if (!(["json", "csv", "pdf"] as string[]).includes(format)) {
    return res.status(400).json({ error: `Unsupported evidence format: ${format}` });
  }
  const bundle = buildCountryRiskEvidenceBundle(iso2, new Date(), methodology);
  if (!bundle) return res.status(404).json({ error: "Country not found" });
  const filename = `regactions-${bundle.country.iso2.toLowerCase()}-country-risk-evidence.${format}`;
  res.setHeader("X-RegActions-Methodology-Version", bundle.methodologyVersion);
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  if (format === "csv") {
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    return res.status(200).send(countryRiskEvidenceCsv(bundle));
  }
  if (format === "pdf") {
    const buffer = await renderToBuffer(<CountryRiskEvidencePdf bundle={bundle} />);
    res.setHeader("Content-Type", "application/pdf");
    return res.status(200).send(buffer);
  }
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  return res.status(200).json(bundle);
}

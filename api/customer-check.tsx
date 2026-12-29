import React from "react";
import { Circle, Document, Ellipse, Link, Page, Path, StyleSheet, Svg, Text, View, renderToBuffer } from "@react-pdf/renderer";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { CustomerCheckInputError, LEVEL_LABELS, readCustomerLinks, readPlace, runCustomerCheck, type CustomerCheckResult } from "../src/data/customerCheck.js";
import { sanctionsCheckedLabel as dateInWords } from "../src/data/countrySanctionsStatement.js";
import { authoriseDeveloperApiRequest } from "../server/services/developerApiAccess.js";

// The PDF lives in this file on purpose: the live server cannot load a .tsx file from outside api/.
const green = "#0a6b50";
const ink = "#0b1f2a";
const muted = "#526071";
const LEVEL_COLOURS = { low: "#0a6b50", moderate: "#8a5a10", high: "#b3470f", "very-high": "#a12f2f" } as const;
const FATF = { "black-list": "FATF black list", "grey-list": "FATF grey list", "not-listed": "" } as const;

const styles = StyleSheet.create({
  page: { paddingTop: 34, paddingHorizontal: 40, paddingBottom: 48, color: ink, fontSize: 9.5, fontFamily: "Helvetica", lineHeight: 1.45 },
  brand: { backgroundColor: ink, color: "#ffffff", borderRadius: 4, paddingVertical: 9, paddingHorizontal: 12, flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 16 },
  brandLogo: { flexDirection: "row", alignItems: "center" },
  brandName: { fontWeight: "bold", fontSize: 14, lineHeight: 1, marginLeft: 8 },
  title: { fontSize: 20, fontWeight: "bold", lineHeight: 1.2, marginBottom: 4 },
  meta: { color: muted, fontSize: 8.5, marginBottom: 12 },
  level: { color: "#ffffff", borderRadius: 4, paddingVertical: 11, paddingHorizontal: 13 },
  levelText: { fontSize: 17, fontWeight: "bold", lineHeight: 1.2, marginBottom: 3 },
  heading: { fontSize: 11.5, fontWeight: "bold", color: green, marginTop: 13, marginBottom: 4 },
  item: { flexDirection: "row", marginBottom: 2.5 },
  bullet: { width: 11, color: green },
  itemText: { flex: 1 },
  row: { flexDirection: "row", borderBottomWidth: 0.5, borderColor: "#e4e2da", paddingVertical: 4 },
  link: { width: "30%", paddingRight: 6 },
  country: { width: "27%", paddingRight: 6, fontWeight: "bold" },
  score: { width: "20%", paddingRight: 6 },
  flags: { width: "23%", color: muted },
  source: { fontSize: 7.5, color: green, marginBottom: 1.5, textDecoration: "none" },
  limits: { backgroundColor: "#faf8f3", borderLeftWidth: 3, borderColor: "#a8742a", padding: 9, marginTop: 13 },
  // Placed from the top: with a line height on the page, the PDF library drops anything placed from the bottom.
  footerLeft: { position: "absolute", top: 811, left: 40, color: muted, fontSize: 7 },
  footerRight: { position: "absolute", top: 811, right: 40, color: muted, fontSize: 7 },
});

/** The site logo, drawn with PDF shapes; the design is in RegActionsLogo.tsx. */
function Logo() {
  return (
    <View style={styles.brandLogo}>
      <Svg width={24} height={24} viewBox="0 0 48 48">
        <Circle cx={24} cy={24} r={18} stroke="#ffffff" strokeWidth={2.2} />
        <Ellipse cx={24} cy={24} rx={7} ry={18} stroke="#ffffff" strokeWidth={2.2} />
        <Path d="M6 24h36" stroke="#ffffff" strokeWidth={2.2} />
        <Circle cx={24} cy={16.5} r={3.2} fill="#0fa77d" />
      </Svg>
      <Text style={styles.brandName}>Reg<Text style={{ color: "#5fe3bc" }}>Actions</Text></Text>
    </View>
  );
}

function Bullets({ items }: { items: string[] }) {
  return <>{items.map((item) => (
    <View key={item} style={styles.item} wrap={false}><Text style={styles.bullet}>•</Text><Text style={styles.itemText}>{item}</Text></View>
  ))}</>;
}

/** One dated record of a customer check. It carries no customer name, because we are never sent one. */
function CustomerCheckPdf({ result }: { result: CustomerCheckResult }) {
  const when = `${dateInWords(result.checkedAt)} at ${result.checkedAt.slice(11, 16)} UTC`;
  return (
    <Document title="Customer country risk check" author="RegActions" creationDate={new Date(result.checkedAt)}>
      <Page size="A4" style={styles.page}>
        <View style={styles.brand}><Logo /><Text>regactions.com</Text></View>
        <Text style={styles.title}>Customer country risk check</Text>
        <Text style={styles.meta}>Date of this check: {when}. Scores version {result.methodologyVersion}, check rules version {result.checkVersion}.</Text>
        <View style={{ ...styles.level, backgroundColor: result.level ? LEVEL_COLOURS[result.level] : muted }}>
          <Text style={styles.levelText}>{result.level ? LEVEL_LABELS[result.level] : "No overall level"}</Text>
          <Text>{result.nextStep}</Text>
        </View>
        <Text style={styles.heading}>Why</Text>
        <Bullets items={result.reasons} />
        {result.rules && <Text style={styles.heading}>What {result.rules.place} law says about these countries</Text>}
        <Bullets items={result.rules?.summary ?? []} />
        {result.checks.length > 0 && <Text style={styles.heading}>What to check</Text>}
        <Bullets items={result.checks} />
        <Text style={styles.heading}>Countries checked</Text>
        {result.links.map((link) => (
          <View key={`${link.type}-${link.country.iso2}`} style={styles.row} wrap={false}>
            <Text style={styles.link}>{link.label}</Text>
            <Text style={styles.country}>{link.country.name}</Text>
            <Text style={styles.score}>{link.score === null || !link.level ? "No score" : `${link.score.toFixed(1)} of 10, ${LEVEL_LABELS[link.level].replace(" risk", "").toLowerCase()}`}</Text>
            <Text style={styles.flags}>{[FATF[link.fatf], link.euHighRiskList && "EU high-risk list", !link.setsLevel && "Does not set the level"].filter(Boolean).join(", ")}</Text>
          </View>
        ))}
        <View style={styles.limits} wrap={false}><Text>{result.limits}</Text></View>
        <Text style={styles.heading}>Sources</Text>
        {result.sources.map((source) => (
          <Link key={`${source.name}-${source.url}`} src={source.url} style={styles.source}>{source.name}{source.checkedAt ? ` (as at ${dateInWords(source.checkedAt)})` : ""}</Link>
        ))}
        <Text style={styles.footerLeft} fixed>Data: RegActions, regactions.com</Text>
        <Text style={styles.footerRight} fixed render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
      </Page>
    </Document>
  );
}

/** One accepted request is one customer check in the key's usage record; the countries sent are not stored. */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed. Use POST." });
  }
  res.setHeader("Cache-Control", "no-store");
  const format = String(req.query?.format ?? "json").toLowerCase();
  if (format !== "json" && format !== "pdf") return res.status(400).json({ error: "Unsupported format. Use json or pdf." });
  let links;
  let place;
  try {
    // Reading the body is inside the try: on the live server that alone throws when the JSON is broken.
    // curl and some tools send a form by default, which would otherwise be refused for a confusing reason.
    if (req.body !== undefined && !/json/i.test(String(req.headers?.["content-type"] ?? ""))) {
      throw new CustomerCheckInputError("Send the request as JSON, with the header Content-Type: application/json.");
    }
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body;
    links = readCustomerLinks(body);
    place = readPlace(body);
  } catch (error) {
    // Checked before the key is counted, so a badly formed request never uses up a paid check.
    const message = error instanceof CustomerCheckInputError ? error.message : "The request is not valid JSON.";
    return res.status(400).json({ error: message });
  }
  const access = await authoriseDeveloperApiRequest(req, res, "/api/customer-check");
  if (!access) return;
  const result = runCustomerCheck(links, new Date(), place);
  if (format === "json") return res.status(200).json(result);
  const pdf = await renderToBuffer(<CustomerCheckPdf result={result} />);
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="regactions-customer-check-${result.checkedAt.slice(0, 10)}.pdf"`);
  return res.status(200).send(pdf);
}

import { Document, Link, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { countryDecisionPackSections, type CountryDecisionPack } from "../data/countryDecisionPack.js";

const styles = StyleSheet.create({
  page: { paddingTop: 56, paddingRight: 40, paddingBottom: 52, paddingLeft: 40, color: "#13283B", fontSize: 10, fontFamily: "Helvetica", lineHeight: 1.45 },
  header: { position: "absolute", top: 25, left: 40, right: 40, borderBottomWidth: 1, borderColor: "#DBE7E8", color: "#10695A", fontWeight: "bold", fontSize: 9, paddingBottom: 7 },
  pageNumber: { position: "absolute", top: 25, right: 40, fontSize: 8, color: "#526577" },
  eyebrow: { fontSize: 9, color: "#10695A", fontWeight: "bold", textTransform: "uppercase", letterSpacing: 0.8, marginBottom: 6 },
  title: { fontSize: 24, fontWeight: "bold", lineHeight: 1.2, marginBottom: 7 },
  meta: { color: "#526577", fontSize: 9, marginBottom: 9 },
  note: { backgroundColor: "#EDF7F6", padding: 12, marginBottom: 14, borderRadius: 4 },
  sectionTitle: { backgroundColor: "#EFF4F6", color: "#162D43", fontSize: 12, fontWeight: "bold", paddingVertical: 6, paddingHorizontal: 8, borderRadius: 3, marginTop: 13, marginBottom: 6 },
  row: { paddingHorizontal: 8, paddingVertical: 5, borderBottomWidth: 0.5, borderColor: "#DAE4E9" },
  label: { fontWeight: "bold", marginBottom: 3 },
  link: { fontWeight: "bold", color: "#14645D", textDecoration: "underline", marginBottom: 3 },
});

export function CountryDecisionPackPdf({ pack }: { pack: CountryDecisionPack }) {
  const sections = countryDecisionPackSections(pack.evidence, pack);
  const printable = (text: string) => text.replace(/[\u2010-\u2015]/g, "-");
  function renderRow({ label, text, url }: (typeof sections)[number]["rows"][number], index: number) {
    return <View key={`${label}-${index}`} style={styles.row} wrap={false}>
      {url ? <Link src={url} style={styles.link}>{printable(label)}</Link> : <Text style={styles.label}>{printable(label)}</Text>}
      <Text>{printable(text)}</Text>
    </View>;
  }
  return <Document title={`${pack.evidence.country.name} - Country Decision Pack`} author="RegActions" creationDate={new Date(pack.recordedAt)}>
    <Page size="A4" style={styles.page}>
      <Text style={styles.header} fixed>RegActions  |  Country risk decision support</Text>
      <Text style={styles.pageNumber} fixed render={({ pageNumber, totalPages }) => `${pack.evidence.country.iso2}  |  ${pageNumber} / ${totalPages}`} />
      <Text style={styles.eyebrow}>Frozen decision record</Text>
      <Text style={styles.title}>{pack.evidence.country.name} - Country Decision Pack</Text>
      <Text style={styles.meta}>Recorded {pack.recordedAt.replace("T", " ").slice(0, 16)} UTC</Text>
      <View style={styles.note}>
        <Text>{pack.scope}</Text>
        <Text>{pack.notice}</Text>
        {pack.evidence.needsExternalCheck && <Text>Verify before relying. Some evidence is retained, incomplete or not independently validated.</Text>}
      </View>
      {sections.map((section) => <View key={section.title}>
        <View wrap={false}>
          <Text style={styles.sectionTitle}>{section.title}</Text>
          {section.rows[0] && renderRow(section.rows[0], 0)}
        </View>
        {section.rows.slice(1).map((row, index) => renderRow(row, index + 1))}
      </View>)}
    </Page>
  </Document>;
}

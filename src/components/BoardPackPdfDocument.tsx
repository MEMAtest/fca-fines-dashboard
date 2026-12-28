import {
  Document,
  Font,
  Link,
  Page,
  StyleSheet,
  Text,
  View,
} from "@react-pdf/renderer";
import type { BoardFirmProfile } from "../data/boardIntelligence.js";
import type {
  BoardPackResult,
  ControlChallengeSummary,
  ControlChecklistItem,
} from "../utils/boardIntelligence.js";
import { getExposureBandLabel } from "../utils/boardIntelligence.js";
import { BOARD_PACK_COUNTRY_EVIDENCE_SCOPE, getBoardPackCountryEvidence } from "../data/boardPackCountryEvidence.js";
import type { BoardActionEntry, BoardPackSnapshot } from "../pages/BoardIntelligence.js";

Font.registerHyphenationCallback((word) => [word]);

interface BoardPackPdfDocumentProps {
  pack: BoardPackResult;
  profile: BoardFirmProfile;
  generatedLabel: string;
  controlSummary: ControlChallengeSummary;
  controlChecklist: ControlChecklistItem[];
  controlStatuses: Record<string, import("../utils/boardIntelligence.js").ControlStatus>;
  actionTracker?: Record<string, BoardActionEntry>;
  committeeDecisionNotes?: string;
  previousSnapshot?: BoardPackSnapshot | null;
}

const colours = {
  navy: "#102536",
  green: "#069A67",
  blue: "#1B67D8",
  muted: "#617185",
  line: "#DDE5EC",
  soft: "#F4F8F7",
  paleBlue: "#EFF5FF",
  red: "#C9342B",
  amber: "#B46B08",
};

const styles = StyleSheet.create({
  page: { padding: 34, fontFamily: "Helvetica", color: colours.navy, fontSize: 9, lineHeight: 1.45 },
  cover: { padding: 42, fontFamily: "Helvetica", color: colours.navy, fontSize: 10 },
  brand: { color: colours.green, fontSize: 14, fontWeight: 700, marginBottom: 55 },
  eyebrow: { color: colours.blue, fontSize: 8, fontWeight: 700, letterSpacing: 1.2, textTransform: "uppercase", marginBottom: 9 },
  coverTitle: { fontSize: 28, fontWeight: 700, lineHeight: 1.25, marginBottom: 10 },
  coverSub: { maxWidth: 430, color: colours.muted, fontSize: 12, lineHeight: 1.5, marginBottom: 28 },
  scopeBox: { marginTop: 10, padding: 18, border: `1 solid ${colours.line}`, borderRadius: 7, backgroundColor: colours.soft },
  scopeRow: { flexDirection: "row", paddingVertical: 6, borderBottom: `1 solid ${colours.line}` },
  scopeLabel: { width: 115, color: colours.muted, fontSize: 8, textTransform: "uppercase" },
  scopeValue: { flex: 1, fontSize: 9.5, fontWeight: 700 },
  disclaimer: { marginTop: "auto", paddingTop: 12, borderTop: `1 solid ${colours.line}`, color: colours.muted, fontSize: 7.5 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 18, paddingBottom: 8, borderBottom: `1 solid ${colours.line}` },
  headerTitle: { fontSize: 8, fontWeight: 700, color: colours.green },
  headerMeta: { fontSize: 7.5, color: colours.muted },
  title: { fontSize: 18, fontWeight: 700, lineHeight: 1.35, marginBottom: 10 },
  lead: { color: colours.muted, fontSize: 9.5, lineHeight: 1.55, marginBottom: 18 },
  kpis: { flexDirection: "row", gap: 8, marginBottom: 16 },
  kpi: { flex: 1, minHeight: 62, padding: 10, border: `1 solid ${colours.line}`, borderRadius: 6 },
  kpiLabel: { color: colours.muted, fontSize: 6.8, textTransform: "uppercase", marginBottom: 7 },
  kpiValue: { fontSize: 17, fontWeight: 700, lineHeight: 1.3 },
  kpiMeta: { marginTop: 4, color: colours.muted, fontSize: 7 },
  grid: { flexDirection: "row", gap: 10, marginBottom: 12 },
  card: { flex: 1, padding: 12, border: `1 solid ${colours.line}`, borderRadius: 6 },
  panel: { padding: 12, border: `1 solid ${colours.line}`, borderRadius: 6 },
  cardGreen: { flex: 1, padding: 12, borderRadius: 6, backgroundColor: colours.soft },
  cardBlue: { flex: 1, padding: 12, borderRadius: 6, backgroundColor: colours.paleBlue },
  cardTitle: { fontSize: 10, fontWeight: 700, marginBottom: 8 },
  bullet: { flexDirection: "row", gap: 6, marginBottom: 6 },
  bulletMark: { color: colours.green, fontWeight: 700 },
  bulletText: { flex: 1, fontSize: 8.3 },
  table: { border: `1 solid ${colours.line}`, borderRadius: 5, overflow: "hidden", marginBottom: 12 },
  tableHeader: { flexDirection: "row", padding: 7, backgroundColor: "#F3F6F9", borderBottom: `1 solid ${colours.line}` },
  tableRow: { flexDirection: "row", padding: 7, borderBottom: `1 solid ${colours.line}` },
  colWide: { flex: 2.2, paddingRight: 6 },
  col: { flex: 1, paddingRight: 6 },
  colSmall: { width: 54 },
  th: { fontSize: 6.5, color: colours.muted, textTransform: "uppercase", fontWeight: 700 },
  td: { fontSize: 7.5 },
  barRow: { marginBottom: 10 },
  barHead: { flexDirection: "row", justifyContent: "space-between", marginBottom: 4 },
  barLabel: { fontSize: 8, fontWeight: 700 },
  barTrack: { height: 7, backgroundColor: "#E9EEF3", borderRadius: 4 },
  barFill: { height: 7, backgroundColor: colours.green, borderRadius: 4 },
  statusHigh: { color: colours.red, fontWeight: 700 },
  statusMedium: { color: colours.amber, fontWeight: 700 },
  sourceLink: { color: colours.blue, fontSize: 7.2, textDecoration: "none" },
  controlEvidenceAppendix: { marginTop: 10, gap: 8 },
  controlEvidenceCard: { padding: 10, border: `1 solid ${colours.line}`, borderRadius: 5, backgroundColor: "#FBFCFD", gap: 4 },
  controlEvidenceHeading: { fontSize: 8.5, fontWeight: 700, marginBottom: 2 },
  controlEvidenceText: { fontSize: 8, lineHeight: 1.45 },
  controlEvidenceMeta: { fontSize: 7, color: colours.muted, lineHeight: 1.4 },
  // Placed from the top: with a line height on the page, the PDF library silently drops anything placed from the bottom.
  footer: { position: "absolute", left: 34, right: 34, top: 814, flexDirection: "row", justifyContent: "space-between", color: colours.muted, fontSize: 7 },
});

function PageHeader({ profile, generatedLabel, section }: { profile: BoardFirmProfile; generatedLabel: string; section: string }) {
  return <View style={styles.header} fixed><Text style={styles.headerTitle}>RegActions | Board Pack</Text><Text style={styles.headerMeta}>{profile.firmName} | {section} | {generatedLabel}</Text></View>;
}

function PageFooter() {
  return <View style={styles.footer} fixed><Text>Public regulatory intelligence. Validate material decisions against the linked official evidence.</Text><Text render={({pageNumber,totalPages}) => `${pageNumber} / ${totalPages}`} /></View>;
}

function Bullets({ items, limit = 8 }: { items: string[]; limit?: number }) {
  return <View>{items.slice(0,limit).map((item) => <View style={styles.bullet} key={item} wrap={false}><Text style={styles.bulletMark}>+</Text><Text style={styles.bulletText}>{item.replaceAll("—", "-")}</Text></View>)}</View>;
}

function titleCase(value: string) {
  return value.replaceAll("_", " ").replaceAll("-", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function boardFocusLabel(value: BoardFirmProfile["boardFocus"]) {
  if (value === "assurance") return "Board assurance";
  if (value === "remediation") return "Remediation pressure";
  return "Growth or market entry";
}

export function BoardPackPdfDocument({ pack, profile, generatedLabel, controlSummary, controlChecklist, controlStatuses, actionTracker = {}, committeeDecisionNotes = "", previousSnapshot = null }: BoardPackPdfDocumentProps) {
  const primaryThemes = pack.topThemes.slice(0, 5);
  const actionItems = [...pack.recommendedActions, ...pack.nextSteps].filter((item, index, all) => all.indexOf(item) === index);
  return (
    <Document title={`${profile.firmName} Board Pack`} author="RegActions" subject="Regulatory enforcement intelligence board pack">
      <Page size="A4" style={styles.cover}>
        <Text style={styles.brand}>RegActions</Text>
        <Text style={styles.eyebrow}>Board and risk committee intelligence</Text>
        <Text style={styles.coverTitle}>{profile.firmName}</Text>
        <Text style={styles.coverSub}>A concise external enforcement-pressure brief and control evidence agenda for board and risk committee decision-making.</Text>
        <View style={styles.scopeBox}>
          <View style={styles.scopeRow}><Text style={styles.scopeLabel}>Generated</Text><Text style={styles.scopeValue}>{generatedLabel}</Text></View>
          <View style={styles.scopeRow}><Text style={styles.scopeLabel}>Committee lens</Text><Text style={styles.scopeValue}>{boardFocusLabel(profile.boardFocus)}</Text></View>
          <View style={styles.scopeRow}><Text style={styles.scopeLabel}>Regulators</Text><Text style={styles.scopeValue}>{profile.priorityRegulators.join(", ") || "All live regulators"}</Text></View>
          <View style={styles.scopeRow}><Text style={styles.scopeLabel}>Regions</Text><Text style={styles.scopeValue}>{profile.focusRegions.join(", ") || "All regions"}</Text></View>
          <View style={[styles.scopeRow,{borderBottom:0}]}><Text style={styles.scopeLabel}>Classification</Text><Text style={styles.scopeValue}>Board / Risk Committee Use</Text></View>
        </View>
        <Text style={styles.disclaimer}>This pack is generated from the RegActions public enforcement evidence base. It supports informed challenge and does not replace legal advice, regulatory source verification or firm-specific control testing.</Text>
      </Page>

      <Page size="A4" style={styles.page}>
        <PageHeader profile={profile} generatedLabel={generatedLabel} section="Executive summary" />
        <Text style={styles.eyebrow}>Executive summary</Text><Text style={styles.title}>{pack.summaryHeadline.replaceAll("—", "-")}</Text><Text style={styles.lead}>{pack.summaryNarrative.replaceAll("—", "-")}</Text>
        <View style={styles.kpis}>
          <View style={styles.kpi}><Text style={styles.kpiLabel}>Evidence-led pressure</Text><Text style={styles.kpiValue}>{pack.evidenceSufficient ? getExposureBandLabel(pack.exposureBand) : "Evidence gap"}</Text><Text style={styles.kpiMeta}>{pack.evidenceSufficient ? "Directional, not a calibrated score" : "No conclusion; verification threshold not met"}</Text></View>
          <View style={styles.kpi}><Text style={styles.kpiLabel}>Verified evidence</Text><Text style={styles.kpiValue}>{pack.verifiedEvidenceCount}</Text><Text style={styles.kpiMeta}>case-level official sources</Text></View>
          <View style={styles.kpi}><Text style={styles.kpiLabel}>Relevant actions</Text><Text style={styles.kpiValue}>{pack.relevantActionCount}</Text><Text style={styles.kpiMeta}>{pack.activeRegulatorCount} regulators</Text></View>
          <View style={styles.kpi}><Text style={styles.kpiLabel}>Control readiness</Text><Text style={styles.kpiValue}>{controlSummary.readinessBand ? titleCase(controlSummary.readinessBand) : "Unassessed"}</Text><Text style={styles.kpiMeta}>{controlSummary.assessedControlCount} controls assessed</Text></View>
        </View>
        <View style={styles.grid}><View style={styles.cardGreen}><Text style={styles.cardTitle}>Executive takeaways</Text><Bullets items={pack.executiveSummaryBullets} limit={5}/></View><View style={styles.cardBlue}><Text style={styles.cardTitle}>Why this matters now</Text><Bullets items={pack.whyNowBullets} limit={5}/></View></View>
        <View style={styles.panel}><Text style={styles.cardTitle}>Board conclusion</Text><Text>{pack.summaryHeadline.replaceAll("—", "-")}</Text></View>
        <PageFooter />
      </Page>

      <Page size="A4" style={styles.page}>
        <PageHeader profile={profile} generatedLabel={generatedLabel} section="Committee record" />
        <Text style={styles.eyebrow}>Committee record</Text><Text style={styles.title}>Owners, deadlines and decisions</Text>
        <Text style={styles.lead}>Suggested actions are board prompts. Recording an owner or status here reflects user-entered committee notes and is not an independent assessment of control effectiveness.</Text>
        <View style={styles.table}><View style={styles.tableHeader}><Text style={[styles.colWide,styles.th]}>Suggested action</Text><Text style={[styles.col,styles.th]}>Owner</Text><Text style={[styles.col,styles.th]}>Deadline</Text><Text style={[styles.col,styles.th]}>Status</Text></View>{actionItems.slice(0,8).map((action)=>{const key=action.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/(^-|-$)/g,"");const item=actionTracker[key];return <View style={styles.tableRow} key={key}><Text style={[styles.colWide,styles.td]}>{action}</Text><Text style={[styles.col,styles.td]}>{item?.owner || "Not assigned"}</Text><Text style={[styles.col,styles.td]}>{item?.deadline || "Not set"}</Text><Text style={[styles.col,styles.td]}>{titleCase(item?.status ?? "not-started")}</Text></View>;})}</View>
        <View style={styles.panel}><Text style={styles.cardTitle}>Committee decision notes</Text><Text>{committeeDecisionNotes.trim() || "No committee decision notes recorded."}</Text></View>
        <View style={styles.panel}><Text style={styles.cardTitle}>Previous saved pack comparison</Text><Text>{previousSnapshot ? previousSnapshot.scopeKey === JSON.stringify({ archetypeId: profile.archetypeId, priorityRegulators: [...profile.priorityRegulators].sort(), focusRegions: [...profile.focusRegions].sort(), priorityThemeIds: [...profile.priorityThemeIds].sort() }) ? `Same scope. Previous saved ${new Intl.DateTimeFormat("en-GB",{dateStyle:"medium",timeStyle:"short"}).format(new Date(previousSnapshot.savedAt))}: ${previousSnapshot.relevantActionCount} matched records; ${previousSnapshot.evidenceSufficient === true ? `${getExposureBandLabel(previousSnapshot.exposureBand)} verified external-pressure band` : "no conclusion (verification threshold not met or prior state unknown)"}. Current: ${pack.relevantActionCount} matched records; ${pack.evidenceSufficient ? `${getExposureBandLabel(pack.exposureBand)} verified external-pressure band` : "no conclusion (evidence gap)"}.${pack.evidenceSufficient && previousSnapshot.evidenceSufficient === true ? ` Theme changes: ${pack.topThemes.map((theme)=>`${theme.shortLabel} ${theme.matchedActions-(previousSnapshot.themeCounts[theme.id]??0)>=0?"+":""}${theme.matchedActions-(previousSnapshot.themeCounts[theme.id]??0)}`).join(" | ")}.` : ""}` : "The saved baseline uses a different scope; action counts and bands are not compared." : "No previous saved comparison baseline on this device."}</Text></View>
        <PageFooter />
      </Page>

      <Page size="A4" style={styles.page}>
        <PageHeader profile={profile} generatedLabel={generatedLabel} section="Exposure and peers" />
        <Text style={styles.eyebrow}>External pressure and evidence coverage</Text><Text style={styles.title}>{pack.evidenceSufficient ? "The themes driving enforcement pressure" : "Matched themes and source coverage"}</Text><Text style={styles.lead}>{pack.summaryNarrative.replaceAll("—", "-")}</Text>
        <View style={styles.grid}>
          <View style={styles.card}><Text style={styles.cardTitle}>{pack.evidenceSufficient ? "Exposure drivers" : "Matched themes — evidence gap"}</Text>{pack.evidenceSufficient ? primaryThemes.map((theme) => <View style={styles.barRow} key={theme.id}><View style={styles.barHead}><Text style={styles.barLabel}>{theme.shortLabel}</Text><Text>{theme.matchedActions} actions</Text></View><Text style={styles.kpiMeta}>{getExposureBandLabel(theme.band)} directional signal | {theme.activeRegulators.join(", ") || "Regulator mix limited"}</Text></View>) : <Text>Theme matches are unverified research leads; no theme-level pressure conclusion is available.</Text>}</View>
          <View style={styles.card}><Text style={styles.cardTitle}>{pack.evidenceSufficient ? "Regulator signals" : "Regulators represented in matched records"}</Text>{pack.regulatorSignals.slice(0,6).map((signal) => <View style={styles.scopeRow} key={signal.code}><Text style={styles.colSmall}>{signal.code}</Text><Text style={styles.col}>{signal.actionCount} actions</Text><Text style={pack.evidenceSufficient && (signal.band === "severe" || signal.band === "material") ? styles.statusHigh : styles.statusMedium}>{pack.evidenceSufficient ? getExposureBandLabel(signal.band) : "No conclusion"}</Text></View>)}</View>
        </View>
        <View style={styles.panel}><Text style={styles.cardTitle}>Board implications</Text><Bullets items={pack.implications} limit={6}/></View>
        <PageFooter />
      </Page>

      <Page size="A4" style={styles.page}>
        <PageHeader profile={profile} generatedLabel={generatedLabel} section="Actions and challenge" />
        <Text style={styles.eyebrow}>Actions and challenge</Text><Text style={styles.title}>What the board should request next</Text><Text style={styles.lead}>{controlSummary.challengeHeadline.replaceAll("—", "-")}</Text>
        <View style={styles.grid}><View style={styles.cardGreen}><Text style={styles.cardTitle}>Questions for management</Text><Bullets items={pack.boardQuestions} limit={7}/></View><View style={styles.cardBlue}><Text style={styles.cardTitle}>Recommended responses</Text><Bullets items={pack.recommendedActions} limit={7}/></View></View>
        <Text style={styles.cardTitle}>Control evidence prompts</Text>
        <View style={styles.table}><View style={styles.tableHeader}><Text style={[styles.col,styles.th]}>Theme</Text><Text style={[styles.colWide,styles.th]}>Control</Text><Text style={[styles.col,styles.th]}>Assessment</Text></View>{controlChecklist.slice(0,7).map((item)=><View style={styles.tableRow} key={item.id}><Text style={[styles.col,styles.td]}>{item.themeLabel}</Text><Text style={[styles.colWide,styles.td]}>{item.control}</Text><Text style={[styles.col,styles.td]}>{titleCase(controlStatuses[item.id] ?? "unassessed")}</Text></View>)}</View>
        <PageFooter />
      </Page>

      <Page size="A4" style={styles.page}>
        <PageHeader profile={profile} generatedLabel={generatedLabel} section="Evidence and methodology" />
        <Text style={styles.eyebrow}>Evidence and methodology</Text><Text style={styles.title}>Cases supporting this pack</Text><Text style={styles.lead}>The cases below are the strongest public evidence matches for the selected profile. Links are shown only where RegActions has a verified case-level source.</Text>
        {pack.selectedCases.length > 0 ? <Text style={styles.cardTitle}>User-selected cases (may be outside automatic scope filters)</Text> : null}
        {pack.selectedCases.length > 0 ? <View style={styles.table}><View style={styles.tableHeader}><Text style={[styles.colWide,styles.th]}>Firm / individual</Text><Text style={[styles.col,styles.th]}>Regulator</Text><Text style={[styles.col,styles.th]}>Date</Text><Text style={[styles.colWide,styles.th]}>Source state</Text></View>{pack.selectedCases.map((item)=><View style={styles.tableRow} key={item.id} wrap={false}><View style={styles.colWide}><Text style={styles.td}>{item.firm}</Text>{item.sourceUrl && <Link src={item.sourceUrl} style={styles.sourceLink}>Open case source</Link>}{item.controlMatches?.length ? <Text style={[styles.td,{fontSize:6.8,marginTop:3}]}>{item.controlMatches.map((match)=>`${match.label} (${match.basis === "stored_summary" ? "stored summary" : "approved passage"})`).join("; ")}</Text> : null}</View><Text style={[styles.col,styles.td]}>{item.regulator}</Text><Text style={[styles.col,styles.td]}>{new Intl.DateTimeFormat("en-GB",{day:"2-digit",month:"short",year:"numeric"}).format(new Date(item.dateIssued))}</Text><Text style={[styles.colWide,styles.td]}>{titleCase(item.sourceStatus ?? "official_unverified")}</Text></View>)}</View> : null}
        {pack.selectedCases.some((item) => item.controlMatches?.length) ? <View style={styles.controlEvidenceAppendix}>
          <Text style={styles.cardTitle}>Selected control evidence and provenance</Text>
          {pack.selectedCases.flatMap((item) => (item.controlMatches ?? []).map((match, index) => <View style={styles.controlEvidenceCard} key={`${item.id}-${match.code}-${match.basis}-${index}`}>
            <Text style={styles.controlEvidenceHeading}>{item.firm} · {item.regulator} · {match.label}</Text>
            <Text style={styles.controlEvidenceMeta}>{match.basis === "stored_summary" ? "Stored summary match — not independently source-verified" : "Approved official passage"}</Text>
            <Text style={styles.controlEvidenceText}>{match.passage}</Text>
            <Text style={styles.controlEvidenceMeta}>{[match.locator, match.respondent ? `Respondent: ${match.respondent}` : null, match.attributionMethod ? `Attribution: ${match.attributionMethod}` : null, match.date ? `Fetched: ${new Intl.DateTimeFormat("en-GB",{day:"2-digit",month:"short",year:"numeric"}).format(new Date(match.date))}` : null, match.contentHash ? `Content SHA-256: ${match.contentHash}` : null].filter(Boolean).join(" · ")}</Text>
            {match.sourceUrl ? <Link src={match.sourceUrl} style={styles.sourceLink}>Open passage source</Link> : null}
          </View>))}
        </View> : null}
        <Text style={styles.cardTitle}>Automatically matched cases</Text>
        <View style={styles.table}><View style={styles.tableHeader}><Text style={[styles.colWide,styles.th]}>Firm / individual</Text><Text style={[styles.col,styles.th]}>Regulator</Text><Text style={[styles.col,styles.th]}>Date</Text><Text style={[styles.colWide,styles.th]}>Reason</Text></View>{pack.notableCases.slice(0,8).map((item)=><View style={styles.tableRow} key={item.id}><View style={styles.colWide}><Text style={styles.td}>{item.firm}</Text>{item.sourceUrl && <Link src={item.sourceUrl} style={styles.sourceLink}>Open verified evidence</Link>}</View><Text style={[styles.col,styles.td]}>{item.regulator}</Text><Text style={[styles.col,styles.td]}>{new Intl.DateTimeFormat("en-GB",{day:"2-digit",month:"short",year:"numeric"}).format(new Date(item.dateIssued))}</Text><Text style={[styles.colWide,styles.td]}>{item.reason.replaceAll("·","|").replaceAll("—","-")}</Text></View>)}</View>
        <View style={styles.grid} wrap={false}><View style={styles.card}><Text style={styles.cardTitle}>Methodology</Text><Bullets items={pack.appendix.methodology} limit={5}/></View><View style={styles.card}><Text style={styles.cardTitle}>Important limitations</Text><Bullets items={["Public records may omit non-monetary outcomes or confidential supervisory activity.","Currency normalisation supports comparison but does not restate the original legal outcome.","Theme classification is a decision-support aid and should be checked against the source notice.","RegActions does not infer firm-specific control effectiveness from enforcement history alone."]}/></View></View>
        <PageFooter />
      </Page>
      <Page size="A4" style={styles.page}>
        <PageHeader profile={profile} generatedLabel={generatedLabel} section="Country-risk evidence" />
        <Text style={styles.eyebrow}>Source dates and limitations</Text>
        <Text style={styles.title}>Country-risk source evidence</Text>
        <Text style={styles.lead}>{BOARD_PACK_COUNTRY_EVIDENCE_SCOPE}</Text>
        {getBoardPackCountryEvidence().map((entry) => (
          <View key={entry.id} style={[styles.panel, { marginBottom: 12 }]} wrap={false}>
            <Text style={styles.cardTitle}>{entry.title}</Text>
            <Text style={entry.state === "current" ? styles.kpiMeta : styles.statusHigh}>{entry.statusLabel}</Text>
            <Text>{entry.dates}</Text>
            {entry.check && <Text style={{ marginTop: 5 }}>{entry.check}</Text>}
            <Text style={{ marginTop: 5, marginBottom: 6 }}>{entry.limitation}</Text>
            {entry.sources.map(({ label, url }) => <Link key={url} src={url} style={styles.sourceLink}>{label}</Link>)}
          </View>
        ))}
        <PageFooter />
      </Page>
    </Document>
  );
}

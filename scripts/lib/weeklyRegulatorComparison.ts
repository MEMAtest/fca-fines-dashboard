import { getRegulatorCoverage } from "../../src/data/regulatorCoverage.js";
import { hasIdentifiedFineWording } from "../../server/services/enforcementOutcomeSql.js";
import { hasMaterialSourceAmountConflict, hasUnresolvedJointPenaltyAttribution } from "./articleData.js";
import { isOfficialRegulatorySource, isVerifiedPenaltyAmount } from "./editorialWorkflow.js";
import { amountsInText, ATTESTATION_THRESHOLD_GBP, classify, type PackRow } from "./quarterlyDataPack.js";

export interface WeeklyRow extends PackRow {
  public_case_id: string | null;
  source_link_status: string | null;
  source_review_status: string | null;
  source_official_domain_match: boolean | null;
  source_last_verified_at: string | null;
  source_resolved_url: string | null;
}

export function completedWeeks(now: Date) {
  const monday = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - ((now.getUTCDay() + 6) % 7));
  const day = (n: number) => new Date(monday + n * 86_400_000).toISOString().slice(0, 10);
  return { earlier: day(-14), start: day(-7), end: day(-1), until: day(0) };
}

function officialDetail(row: WeeklyRow, now: Date) {
  const coverage = getRegulatorCoverage(row.regulator);
  if (!coverage || coverage.stage !== "live" || !row.public_case_id || !row.firm_individual?.trim() ||
      row.source_link_status !== "verified_detail" || row.source_review_status !== "clear" ||
      row.source_official_domain_match !== true || !row.source_last_verified_at || !row.source_resolved_url) return false;
  const checked = Date.parse(row.source_last_verified_at);
  if (!Number.isFinite(checked) || checked < Date.parse(row.date_issued) || checked > now.getTime()) return false;
  const link = row.source_resolved_url;
  if (!isOfficialRegulatorySource(link) || /[\s<>\\]/.test(link)) return false;
  const url = new URL(link);
  if (url.protocol !== "https:" || url.username || url.password || url.port || url.pathname === "/") return false;
  return coverage.officialSources.some(source => {
    const host = new URL(source.url).hostname.replace(/^www\./, "");
    return (url.hostname === host || url.hostname.endsWith("." + host)) &&
      (!source.pathPrefix || url.pathname.startsWith(source.pathPrefix));
  });
}

function eligibleAmount(r: WeeklyRow) {
  const value = r.amount_gbp;
  if (!value || value < 0.01 || value >= ATTESTATION_THRESHOLD_GBP || !r.amount_quality ||
      !r.amount_original || r.amount_original <= 0 || !r.currency || !/^[A-Z]{3}$/.test(r.currency) ||
      (r.currency === "GBP" && r.amount_original !== value)) return false;
  const record = {
    ...r, amount: r.amount_original, currency: r.currency, amount_gbp: value,
    summary: r.summary ?? "", breach_type: r.breach_type ?? "",
    notice_url: r.source_resolved_url!, source_url: r.source_resolved_url!,
  };
  const text = record.breach_type + " " + record.summary;
  return hasIdentifiedFineWording({ breachType: record.breach_type, summary: record.summary }) &&
    isVerifiedPenaltyAmount(record) && !hasMaterialSourceAmountConflict(record) &&
    !hasUnresolvedJointPenaltyAttribution(record) &&
    !/\b(?:combined|joint(?:ly)?|under appeal|suspended|waived|proposed)\b/i.test(text) &&
    amountsInText(text).includes(record.amount);
}

function summarise(rows: WeeklyRow[], now: Date, rejected: Record<string, string>) {
  // The trusted view can have several rows per public identity. Never pick a
  // more favourable copy when any of the evidence or amounts disagree.
  const byId = new Map<string, WeeklyRow>();
  const disputed = new Set<string>();
  for (const row of rows) {
    if (!row.public_case_id) continue;
    const { id, ...fields } = row;
    const prior = byId.get(row.public_case_id);
    if (prior) {
      const { id: _, ...previous } = prior;
      if (JSON.stringify(previous) !== JSON.stringify(fields)) disputed.add(row.public_case_id);
    }
    if (rejected[id]) disputed.add(row.public_case_id);
    if (!prior || id < prior.id) byId.set(row.public_case_id, row);
  }
  const linked = [...byId.values()].filter(row => !disputed.has(row.public_case_id!) && officialDetail(row, now))
    .sort((a, b) => a.date_issued.localeCompare(b.date_issued) || a.id.localeCompare(b.id));
  // The quarterly exclusions remove appeals, waived figures and multi-party
  // totals. A repeated figure on one notice is withheld for every respondent.
  const copies = new Map<string, number>();
  const key = (r: WeeklyRow) => [r.regulator, r.source_resolved_url?.split("#")[0], r.currency, r.amount_original].join("|");
  for (const r of linked) copies.set(key(r), (copies.get(key(r)) ?? 0) + 1);
  const { verified } = classify(linked.filter(r => copies.get(key(r)) === 1 && eligibleAmount(r)), { attested: {}, rejected });
  const counted = new Set(verified.map(r => r.id));
  const evidence = linked.map(r => ({
    id: r.public_case_id!, regulator: r.regulator, jurisdiction: getRegulatorCoverage(r.regulator)!.country,
    date: r.date_issued, name: r.firm_individual, url: r.source_resolved_url!, checked: r.source_last_verified_at!.slice(0, 10),
    fine: counted.has(r.id) ? { pence: Math.round(r.amount_gbp! * 100), amount: r.amount_original!, currency: r.currency! } : null,
  }));
  const regulators = [...new Set(evidence.map(r => r.regulator))].map(code => {
    const records = evidence.filter(r => r.regulator === code);
    const fines = records.filter(r => r.fine);
    return { code, jurisdiction: records[0].jurisdiction, records: records.length, fines: fines.length,
      links: new Set(records.map(r => r.url)).size,
      pence: fines.reduce((sum, r) => sum + r.fine!.pence, 0) };
  }).sort((a, b) => b.records - a.records || a.code.localeCompare(b.code));
  return {
    evidence, regulators, unique: byId.size, excluded: byId.size - linked.length,
    fines: verified.length, pence: regulators.reduce((sum, r) => sum + r.pence, 0),
    sufficient: evidence.length >= 5 && regulators.length >= 2 &&
      new Set(regulators.map(r => r.jurisdiction)).size >= 2,
  };
}

export function compareWeeks(rows: WeeklyRow[], now: Date, rejected: Record<string, string> = {}) {
  const dates = completedWeeks(now);
  const current = summarise(rows.filter(r => r.date_issued >= dates.start && r.date_issued < dates.until), now, rejected);
  const previous = summarise(rows.filter(r => r.date_issued >= dates.earlier && r.date_issued < dates.start), now, rejected);
  return { dates, asOf: now.toISOString(), current, previous, status: current.sufficient ? "review_required" : "insufficient_evidence" } as const;
}

const safe = (s: string) => s.replace(/\s+/g, " ").replace(/[<>&*_[\]`|\\]/g, c => "&#" + c.charCodeAt(0) + ";");
const gbp = (pence: number) => (pence / 100).toLocaleString("en-GB", { style: "currency", currency: "GBP" });

export function renderWeeklyDraft(report: ReturnType<typeof compareWeeks>) {
  const { dates, current: c, previous: p } = report;
  if (!c.sufficient) throw new Error("Insufficient evidence for a cross-jurisdiction comparison");
  const lead = c.regulators[0];
  const leaders = c.regulators.filter(r => r.records === lead.records);
  const largest = c.evidence.filter(r => r.fine).sort((a, b) => b.fine!.pence - a.fine!.pence)[0];
  const lines = [
    "# Global enforcement: what the week’s figures tell us", "",
    `**Draft for editorial review only** · ${dates.start} to ${dates.end} UTC · Compiled ${report.asOf}`, "",
    `The comparison covers ${c.evidence.length} distinct records from ${c.regulators.length} regulators. ${leaders.length > 1
      ? leaders.map(l => l.code).join(", ") + " tied for the most records, with " + lead.records + " each."
      : lead.code + " accounted for " + lead.records + " of them, the largest share by record count."} Record volume measures what appears in this selection, not how strict a regulator is.`, "",
  ];
  if (leaders.length === 1 && lead.links === 1 && lead.records > 1) {
    const url = c.evidence.find(r => r.regulator === lead.code)!.url;
    lines.push(`All ${lead.records} ${lead.code} records point to [one official source](<${url}>). A register can list many proceedings, and a single decision can affect several people. Neither the record count nor the number of links tells us how many fines were issued.`, "");
  }
  if (largest?.fine && c.fines > 1) {
    const f = largest.fine;
    const tied = c.evidence.some(r => r !== largest && r.fine?.pence === f.pence);
    lines.push(`${c.fines} fines qualify for the monetary comparison, totalling ${gbp(c.pence)}. ${tied ? "One of the joint largest" : "The largest"} was the [${largest.regulator} case concerning ${safe(largest.name)}](<${largest.url}>) dated ${largest.date}: ${f.currency} ${f.amount.toLocaleString("en-GB", { maximumFractionDigits: 6 })}. This single case accounted for ${(100 * f.pence / c.pence).toFixed(1)}% of the value. Excluding it leaves ${gbp(c.pence - f.pence)}.`, "");
  } else if (largest?.fine) {
    lines.push("Only one monetary amount met the criteria. That is too little evidence to compare penalty levels across markets.", "");
  } else {
    lines.push("None of the amounts met the criteria for comparison. That does not mean no fines were issued.", "");
  }
  lines.push("## How the regulators compare", "", "| Regulator | Jurisdiction | Records | Source links | Fines included | Value included |",
    "| --- | --- | ---: | ---: | ---: | ---: |",
    ...c.regulators.map(r => `| ${r.code} | ${safe(r.jurisdiction)} | ${r.records} | ${r.links} | ${r.fines} | ${r.fines ? gbp(r.pence) : "Not included"} |`), "");
  const matched = c.regulators.flatMap(r => {
    const prior = p.regulators.find(pr => pr.code === r.code);
    return prior ? [{ ...r, prior: prior.records, difference: r.records - prior.records }] : [];
  }).sort((a, b) => Math.abs(b.difference) - Math.abs(a.difference));
  if (p.sufficient && matched.length >= 2) {
    const mover = matched[0];
    const count = matched.reduce((sum, r) => sum + r.records, 0);
    const prior = matched.reduce((sum, r) => sum + r.prior, 0);
    const tie = matched.some(r => r !== mover && Math.abs(r.difference) === Math.abs(mover.difference));
    lines.push(`For the ${matched.length} regulators represented in both weeks, the comparable count was ${count}, against ${prior} in the week starting ${dates.earlier}. ${mover.difference
      ? `${mover.code} went from ${mover.prior} to ${mover.records} records, ${tie ? "one of the joint largest changes" : "the largest change by count"}. Without ${mover.code}, the comparison is ${count - mover.records} this week against ${prior - mover.prior} the week before.`
      : "The count for each was unchanged."} Publication schedules and late additions can change this picture.`, "");
  } else lines.push("Too few comparable records across the two weeks to report a week-on-week change.", "");
  lines.push("## What to check before drawing conclusions", "",
    `Start with ${leaders.map(r => r.code).join(", ")}. Check whether multiple respondents share one decision before treating the number of records as separate incidents. For banks and fintechs, compare the conduct in the notices with the services offered in each market, not the size of a sterling total alone.`, "",
    `This is not a global census. ${c.excluded} of ${c.unique} distinct public records were excluded from this week’s comparison. Each included record has a checked official link; the dates below reflect stored checks, not a fresh review of the notice. Records can include proceedings or warnings. Only explicitly evidenced fines with usable amounts enter the value column. Held, ambiguous and large amounts (£1 million or more) are left out pending review. Other languages and differing disclosure practices can limit comparisons. Sterling conversions are estimates, not the currency of every decision.`, "",
    "## Editor’s evidence list", "",
    "Confirm the parties, dates, decisions, appeal status, currency conversions and attribution against the linked sources. Regulatory, copy, visual and final editorial approval are still required.", "");
  for (const [label, period] of [["Week under review", c], ["Prior week", p]] as const) {
    if (!period.sufficient) continue;
    lines.push("### " + label, "");
    for (const item of period.evidence) {
      lines.push(`- ${item.date} · ${item.regulator} · [${safe(item.name)}](<${item.url}>) · checked ${item.checked} · ${item.fine ? item.fine.currency + " " + item.fine.amount + " (" + gbp(item.fine.pence) + ")" : "amount not included"} · ${safe(item.id)}`);
    }
    lines.push("");
  }
  return lines.join("\n");
}

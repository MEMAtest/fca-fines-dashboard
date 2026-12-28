import { useMemo, useState, type FormEvent } from "react";
import { ArrowLeft, ClipboardCheck, Download, FileText } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { getCountryBySlug } from "../data/countries.js";
import {
  buildCountryDecisionPackEvidence, countryDecisionPackSections, DECISION_CONTROL_OPTIONS,
  DECISION_OUTCOMES, DECISION_PACK_RECORD_NOTICE, DECISION_PACK_SCOPE, DECISION_USE_CASES,
  EMPTY_COUNTRY_DECISION, freezeCountryDecisionPack, validateCountryDecisionDraft,
  type CountryDecisionDraft, type CountryDecisionPack as FrozenPack, type CountryDecisionPackSection,
} from "../data/countryDecisionPack.js";
import { useSEO } from "../hooks/useSEO.js";
import { saveFile } from "../utils/fileDownload.js";
import { requireExportAccess } from "../account/exportAccess.js";
import "../styles/country-decision-pack.css";

function SectionRows({ section }: { section: CountryDecisionPackSection }) {
  return <dl className="decision-pack__rows">
    {section.rows.map(({ label, text, url }, index) => <div key={`${label}-${index}`}>
      <dt>{url ? <a href={url} target="_blank" rel="noreferrer">{label}</a> : label}</dt>
      <dd>{text}</dd>
    </div>)}
  </dl>;
}

export function CountryDecisionPack() {
  const { slug = "" } = useParams();
  const country = getCountryBySlug(slug);
  useSEO({
    title: country ? `${country.name} | Country Decision Pack | RegActions` : "Country Decision Pack | RegActions",
    description: "Build a dated country-risk decision record for UK payments and e-money exposure.",
    robots: "noindex, nofollow, noarchive",
    canonicalPath: `/countries/${slug}/decision-pack`,
  });
  return country
    ? <DecisionWorkspace key={country.iso2} iso2={country.iso2} />
    : <div className="decision-pack"><h1>Country not found</h1><Link to="/countries">Return to country reports</Link></div>;
}

function DecisionWorkspace({ iso2 }: { iso2: string }) {
  const [openedAt] = useState(() => new Date());
  const initialEvidence = useMemo(() => buildCountryDecisionPackEvidence(iso2, openedAt), [iso2, openedAt]);
  const [draft, setDraft] = useState<CountryDecisionDraft>(EMPTY_COUNTRY_DECISION);
  const [pack, setPack] = useState<FrozenPack | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [pdfState, setPdfState] = useState<"idle" | "working" | "failed">("idle");
  const evidence = pack?.evidence ?? initialEvidence;
  const { country, baseline } = evidence;
  const sections = countryDecisionPackSections(evidence, pack ?? undefined);
  const fileName = `regactions-${country.slug}-decision-${pack?.recordedAt.slice(0, 10) ?? "draft"}`;

  function set<K extends keyof CountryDecisionDraft>(key: K, value: CountryDecisionDraft[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  function record(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const asOf = new Date();
    const issues = validateCountryDecisionDraft(draft, asOf);
    setErrors(issues);
    if (!issues.length) {
      setPack(freezeCountryDecisionPack(iso2, draft, asOf));
      setPdfState("idle");
      requestAnimationFrame(() => document.getElementById("decision-record-heading")?.focus());
    } else {
      requestAnimationFrame(() => document.getElementById("decision-pack-errors")?.focus());
    }
  }

  async function downloadJson() {
    if (!pack) return;
    const grant = await requireExportAccess({ what: "country decision pack", format: "json", rows: 1 });
    if (grant) saveFile(grant, new Blob([JSON.stringify(pack, null, 2)], { type: "application/json" }), `${fileName}.json`);
  }

  async function downloadPdf() {
    if (!pack) return;
    const grant = await requireExportAccess({ what: "country decision pack", format: "pdf", rows: 1 });
    if (!grant) return;
    setPdfState("working");
    try {
      const [{ pdf }, { CountryDecisionPackPdf }] = await Promise.all([
        import("@react-pdf/renderer"), import("../components/CountryDecisionPackPdf.js"),
      ]);
      const blob = await pdf(<CountryDecisionPackPdf pack={pack} />).toBlob();
      saveFile(grant, blob, `${fileName}.pdf`);
      setPdfState("idle");
    } catch {
      setPdfState("failed");
    }
  }

  return <div className="decision-pack">
    <Link to={`/countries/${country.slug}`} className="decision-pack__back"><ArrowLeft size={16} aria-hidden="true" /> {country.name} country report</Link>
    <header className="decision-pack__hero">
      <p className="decision-pack__eyebrow">UK payments &amp; e-money pilot</p>
      <h1>Country Decision Pack</h1>
      <p>Record why your firm would hold, decline or proceed with an exposure to <strong>{country.name}</strong>.</p>
      <a href={pack ? "#decision-record-heading" : "#decision-exposure-heading"} className="decision-pack__jump">{pack ? "Go to the frozen record" : "Jump to the decision form"}</a>
    </header>

    <div className="decision-pack__layout">
      <aside className="decision-pack__evidence" aria-label="Published evidence">
        <section className="decision-pack__card decision-pack__baseline">
          <p className="decision-pack__eyebrow">Published country baseline</p>
          <h2>{baseline.rating}</h2>
          <p>{baseline.class} · v{baseline.version} · {baseline.confidence} confidence</p>
          <p>{DECISION_PACK_SCOPE}</p>
          {evidence.needsExternalCheck && <p className="decision-pack__warning"><strong>Verify before relying.</strong> Some evidence is retained, incomplete or not independently validated. Review the source details below.</p>}
        </section>
        {sections.filter((section) => section.title !== "Firm decision record").map((section, index) => (
          <details key={section.title} className="decision-pack__details" open={index === 0 ? true : undefined}>
            <summary>{index === 0 ? "Rating, FATF and sanctions treatment" : section.title}</summary>
            <SectionRows section={section} />
          </details>
        ))}
      </aside>

      {pack ? <section className="decision-pack__card decision-pack__record" aria-labelledby="decision-record-heading">
        <p className="decision-pack__eyebrow"><ClipboardCheck size={15} aria-hidden="true" /> Ready to download</p>
        <h2 id="decision-record-heading" tabIndex={-1}>Frozen decision record</h2>
        <p className="decision-pack__muted">Recorded {pack.recordedAt.replace("T", " ").slice(0, 16)} UTC. {pack.notice}</p>
        <SectionRows section={sections[0]} />
        <div className="decision-pack__actions">
          <button type="button" className="decision-pack__primary" onClick={downloadPdf} disabled={pdfState === "working"}>
            <Download size={16} aria-hidden="true" /> {pdfState === "working" ? "Preparing PDF…" : "Download PDF"}
          </button>
          <button type="button" onClick={() => void downloadJson()}>
            <FileText size={16} aria-hidden="true" /> Download JSON
          </button>
          <button type="button" disabled={pdfState === "working"} onClick={() => { setPack(null); setPdfState("idle"); }}>Return to draft</button>
        </div>
        {pdfState === "failed" && <p role="alert">The PDF could not be prepared. The decision record is unchanged; retry or download JSON.</p>}
        <p className="decision-pack__muted">File the export in your firm’s own records. Closing this page discards the in-browser draft.</p>
      </section> : <form className="decision-pack__form" onSubmit={record} noValidate>
        <section className="decision-pack__card" aria-labelledby="decision-exposure-heading">
          <p className="decision-pack__eyebrow">01 · Scope</p>
          <h2 id="decision-exposure-heading" tabIndex={-1}>Describe the exposure</h2>
          <p className="decision-pack__muted">The draft stays in this page until downloaded. Use non-sensitive descriptions and internal references; don’t enter personal or customer identifiers.</p>
          <div className="decision-pack__fields">
            <label>Use case<select value={draft.useCase} onChange={(event) => set("useCase", event.target.value as CountryDecisionDraft["useCase"])}>
              {Object.entries(DECISION_USE_CASES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select></label>
            <label>Internal record reference (optional)<input value={draft.reference} onChange={(event) => set("reference", event.target.value)} maxLength={100} placeholder="e.g. CR-014" /></label>
          </div>
          <label>Exposure description<textarea value={draft.exposure} onChange={(event) => set("exposure", event.target.value)} maxLength={700} rows={3} required placeholder="e.g. UK-to-UAE corporate payments; regulated intermediary, no cash collection." /></label>
        </section>

        <section className="decision-pack__card" aria-labelledby="decision-control-heading">
          <p className="decision-pack__eyebrow">02 · Firm policy</p>
          <h2 id="decision-control-heading">Record controls and exceptions</h2>
          <p className="decision-pack__muted">Use your firm’s risk appetite and policies. These controls are prompts, not automatic approvals or legal requirements.</p>
          <label>Firm policy reference<input value={draft.policy} onChange={(event) => set("policy", event.target.value)} maxLength={150} required={draft.decision === "proceed"} placeholder="Policy and version, or section number" /></label>
          <fieldset>
            <legend>Controls for this exposure</legend>
            {Object.entries(DECISION_CONTROL_OPTIONS).map(([value, label]) => {
              const key = value as keyof typeof DECISION_CONTROL_OPTIONS;
              return <label key={key} className="decision-pack__check"><input type="checkbox" checked={draft.controls.includes(key)} onChange={(event) => set("controls", event.target.checked ? [...draft.controls, key] : draft.controls.filter((other) => other !== key))} /> {label}</label>;
            })}
          </fieldset>
          <label>Policy override or exception (optional)<textarea value={draft.override} onChange={(event) => set("override", event.target.value)} maxLength={500} rows={2} placeholder="Record what differs from the policy, why, and where the exception was authorised." /></label>
        </section>

        <section className="decision-pack__card" aria-labelledby="decision-outcome-heading">
          <p className="decision-pack__eyebrow">03 · Decision</p>
          <h2 id="decision-outcome-heading">Record the outcome and review</h2>
          <label>Firm outcome<select value={draft.decision} onChange={(event) => set("decision", event.target.value as CountryDecisionDraft["decision"])}>
            {Object.entries(DECISION_OUTCOMES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select></label>
          <label>Rationale<textarea value={draft.rationale} onChange={(event) => set("rationale", event.target.value)} maxLength={950} rows={3} required placeholder="Explain the decision, including limitations or conditions that still need attention." /></label>
          <label>Firm’s verification reference<textarea value={draft.reviewReference} onChange={(event) => set("reviewReference", event.target.value)} maxLength={550} rows={2} required={draft.decision === "proceed"} placeholder="Reference your current source, legal-instrument and screening checks. Required to record a proceed decision." /></label>
          <div className="decision-pack__fields">
            <label>Decision owner or approver<input value={draft.reviewer} onChange={(event) => set("reviewer", event.target.value)} maxLength={120} required placeholder="Role or internal approver reference" /></label>
            <label>Next review date<input type="date" value={draft.reviewBy} onChange={(event) => set("reviewBy", event.target.value)} min={openedAt.toISOString().slice(0, 10)} required /></label>
          </div>
          {errors.length > 0 && <div className="decision-pack__warning" id="decision-pack-errors" role="alert" tabIndex={-1}>
            <strong>Complete the decision record:</strong><ul>{errors.map((error) => <li key={error}>{error}</li>)}</ul>
          </div>}
          <div className="decision-pack__actions"><button type="submit" className="decision-pack__primary"><ClipboardCheck size={16} aria-hidden="true" /> Freeze decision &amp; evidence</button></div>
          <p className="decision-pack__muted">{DECISION_PACK_RECORD_NOTICE}</p>
        </section>
      </form>}
    </div>
  </div>;
}

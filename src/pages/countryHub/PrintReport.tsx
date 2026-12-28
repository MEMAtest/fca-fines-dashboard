import type { HubModel } from "./model.js";
import { DriversPanel } from "./DriversPanel.js";
import { EvidencePanel } from "./EvidencePanel.js";
import { OverviewPanel } from "./OverviewPanel.js";
import { TreatmentPanel } from "./TreatmentPanel.js";

const nowhere = () => {};

/** The whole report, one section after another. Only on paper: the screen shows one part at a time. */
export default function PrintReport({ m }: { m: HubModel }) {
  return (
    <div className="cv-print">
      <section className="cp-panel"><OverviewPanel m={m} go={nowhere} /></section>
      <section className="cp-panel"><DriversPanel m={m} go={nowhere} /></section>
      <section className="cp-panel"><TreatmentPanel m={m} /></section>
      <section className="cp-panel"><EvidencePanel m={m} /></section>
    </div>
  );
}

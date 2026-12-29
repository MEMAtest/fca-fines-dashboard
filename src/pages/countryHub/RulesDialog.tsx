import { ExternalLink } from "lucide-react";
import { InsightDialog } from "../../components/insight/InsightDialog.js";
import { countryRules, FIRM_HOMES, RULES_CHECKED_AT, RULES_SCOPE, rulesSummary, type CountryRule } from "../../data/countryRules.js";
import { formatDate } from "../../data/countryView.js";
import { useFirmHome } from "../../hooks/useFirmHome.js";
import { SubTabs, TabPanel } from "./kit.js";
import type { HubModel } from "./model.js";

function Rules({ title, rules }: { title: string; rules: CountryRule[] }) {
  if (!rules.length) return null;
  return (
    <section className="cv-rules">
      <h3>{title}</h3>
      <ul>
        {rules.map((rule) => (
          <li key={rule.title}>
            <div><h4>{rule.title}</h4><p className="cv-rules__why">{rule.because}</p><p>{rule.what}</p></div>
            <p className="cv-rules__law"><b>{rule.who}</b><a href={rule.url} target="_blank" rel="noopener noreferrer">{rule.provision} <ExternalLink size={13} aria-hidden="true" /></a></p>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** What the law where the reader's firm is based asks because of this country. */
export function RulesDialog({ m, close }: { m: HubModel; close: () => void }) {
  const [home, choose] = useFirmHome();
  const at = home ?? "uk";
  const rules = countryRules(at, m.ruleFacts);
  return (
    <InsightDialog className="cv-dialog cv-dialog--wide" title="Which rules apply to you?" lead={`What the law asks of your firm because of ${m.ruleFacts.name}. Choose where your firm is based.`} onClose={close}
      footer={<button type="button" className="cv-button cv-button--main" onClick={close}>Done</button>}>
      <SubTabs id="cv-rules" label="Where your firm is based" value={at} items={FIRM_HOMES.map(({ id, label }) => ({ id, label }))} onChange={choose} />
      <TabPanel id="cv-rules" value={at}>
        <p className="cv-rules__sum">{rulesSummary(at, m.ruleFacts.name, rules)}</p>
        <Rules title="You must" rules={rules.must} />
        <Rules title="If you do this kind of business" rules={rules.business} />
        {rules.know.length > 0 && <section className="cv-rules"><h3>Good to know</h3><ul className="cv-rules__know">{rules.know.map((note) => <li key={note}>{note}</li>)}</ul></section>}
        <p className="cv-note">{RULES_SCOPE} Checked against official sources on {formatDate(RULES_CHECKED_AT)}.</p>
      </TabPanel>
    </InsightDialog>
  );
}

/** The three-step tracker and the panel each step lives in. */
import { Check, Lock } from "lucide-react";
import { forwardRef, type ReactNode } from "react";

export type StepState = "current" | "done" | "later";
export const STEP_NAMES = ["Choose cases", "Read your briefing", "Check your firm"];

export function Tracker({ states }: { states: StepState[] }) {
  return (
    <ol className="ib-tracker" aria-label="Your progress">
      {STEP_NAMES.map((name, index) => (
        <li key={name} className={`is-${states[index]}`} aria-current={states[index] === "current" ? "step" : undefined}>
          <span className="ib-tracker__mark" aria-hidden="true">{states[index] === "done" ? <Check size={16} /> : index + 1}</span>
          <span>
            <strong>{name}</strong>
            <small>{states[index] === "done" ? "Done" : states[index] === "current" ? "You are here" : index === 1 ? "After step 1" : "After your briefing"}</small>
          </span>
        </li>
      ))}
    </ol>
  );
}

interface StepProps {
  number: number;
  state: StepState;
  todo: string;
  why: string;
  /** One line shown when the step is closed. */
  summary?: string;
  change?: { label: string; onClick: () => void };
  children?: ReactNode;
}

export const Step = forwardRef<HTMLHeadingElement, StepProps>(function Step({ number, state, todo, why, summary, change, children }, ref) {
  const open = state === "current";
  return (
    <section className={`ib-step is-${state}`} aria-labelledby={`ib-step-${number}`}>
      <div className="ib-step__head">
        <p className="rj-kicker">Step {number}</p>
        <h2 id={`ib-step-${number}`} ref={ref} tabIndex={-1}>
          {state === "later" && <Lock size={18} aria-hidden="true" />}
          {STEP_NAMES[number - 1]}
        </h2>
        {state === "done" && summary && <p className="ib-step__summary">{summary}</p>}
        {state !== "done" && <p className="ib-step__why"><b>{todo}</b> {why}</p>}
        {change && <button type="button" className="rj-textbutton" onClick={change.onClick}>{change.label}</button>}
      </div>
      {(open || (state === "later" && children)) && <div className="ib-step__body">{children}</div>}
    </section>
  );
});

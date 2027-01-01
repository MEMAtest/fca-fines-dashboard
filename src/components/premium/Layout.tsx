import type { LucideIcon } from "lucide-react";
import { ChevronDown, Info, TrendingDown, TrendingUp } from "lucide-react";
import { useId, type ReactNode } from "react";
import "../../styles/premium.css";

/** The tinted square that carries a section's icon. */
export function IconTile({ icon: Icon, size = "md" }: { icon: LucideIcon; size?: "sm" | "md" | "lg" }) {
  return (
    <span className={`px-tile px-tile--${size}`} aria-hidden="true">
      <Icon strokeWidth={1.75} />
    </span>
  );
}

/** Icon, rule, page title, one line of explanation and the page's main actions. */
export function PageHead({ icon, title, lead, children }: {
  icon: LucideIcon;
  title: ReactNode;
  lead?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="px-head">
      <IconTile icon={icon} size="lg" />
      <div className="px-head__text">
        <h1>{title}</h1>
        {lead && <p>{lead}</p>}
      </div>
      {children && <div className="px-head__actions">{children}</div>}
    </header>
  );
}

/** A small "i" that explains a figure on hover, tap or focus. */
export function InfoTip({ children, label = "What this means" }: { children: ReactNode; label?: string }) {
  const id = useId();
  return (
    <span className="px-info">
      <button type="button" aria-label={label} aria-describedby={id}><Info size={15} aria-hidden="true" /></button>
      <span className="px-info__tip" role="tooltip" id={id}>{children}</span>
    </span>
  );
}

export function Panel({ icon, title, sub, info, aside, children, tone, className = "", id }: {
  icon?: LucideIcon;
  title?: ReactNode;
  sub?: ReactNode;
  info?: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
  tone?: "mint";
  className?: string;
  id?: string;
}) {
  const headingId = useId();
  return (
    <section
      id={id}
      className={`px-panel${tone ? ` px-panel--${tone}` : ""}${className ? ` ${className}` : ""}`}
      aria-labelledby={title ? headingId : undefined}
    >
      {title && (
        <div className="px-panel__head">
          {icon && <IconTile icon={icon} />}
          <div className="px-panel__title">
            <div className="px-panel__heading"><h2 id={headingId}>{title}</h2>{info && <InfoTip>{info}</InfoTip>}</div>
            {sub && <p>{sub}</p>}
          </div>
          {aside && <div className="px-panel__aside">{aside}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

/** A native select dressed as "icon, label, value". Keyboard and phone pickers work as normal. */
export function SelectField({ icon: Icon, label, value, onChange, children, disabled, title }: {
  icon?: LucideIcon;
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
  disabled?: boolean;
  title?: string;
}) {
  return (
    <label className={`px-select${disabled ? " is-disabled" : ""}`} title={title}>
      {Icon && <Icon size={18} aria-hidden="true" />}
      <span>{label}</span>
      <select value={value} disabled={disabled} onChange={(event) => onChange(event.target.value)}>{children}</select>
      <ChevronDown size={16} aria-hidden="true" className="px-select__caret" />
    </label>
  );
}

export interface Stat {
  key: string;
  icon?: LucideIcon;
  value: ReactNode;
  label: ReactNode;
  info?: ReactNode;
  /** How it moved, in words, such as "14% more". */
  change?: { text: string; direction: "up" | "down" | "flat"; note: string } | null;
}

function labelWithInfo(label: ReactNode, info?: ReactNode) {
  if (!info) return label;
  if (typeof label === "string") {
    const splitAt = label.lastIndexOf(" ");
    if (splitAt > 0) {
      return (
        <>
          {label.slice(0, splitAt + 1)}
          <span className="px-info-anchor">
            {label.slice(splitAt + 1)}
            <InfoTip>{info}</InfoTip>
          </span>
        </>
      );
    }
  }
  return (
    <span className="px-info-anchor">
      {label}
      <InfoTip>{info}</InfoTip>
    </span>
  );
}

export function StatStrip({ stats, label }: { stats: Stat[]; label: string }) {
  return (
    <div className="px-stats" role="group" aria-label={label}>
      {stats.map(({ key, icon, value, label: name, info, change }) => (
        <div key={key} className="px-stats__item">
          {icon && <IconTile icon={icon} />}
          <dl className="px-stats__figure">
            <dt>{labelWithInfo(name, info)}</dt>
            <dd>{value}</dd>
          </dl>
          {change && (
            <p className="px-stats__change">
              <b>
                {change.direction === "up" && <TrendingUp size={15} aria-hidden="true" />}
                {change.direction === "down" && <TrendingDown size={15} aria-hidden="true" />}
                {change.text}
              </b>
              <span>{change.note}</span>
            </p>
          )}
        </div>
      ))}
    </div>
  );
}

/** Two or three choices that change how a chart is drawn. */
export function Segmented<T extends string>({ label, value, options, onChange }: {
  label: string;
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (value: T) => void;
}) {
  return (
    <div className="px-segmented" role="group" aria-label={label}>
      {options.map((option) => (
        <button key={option.value} type="button" aria-pressed={value === option.value} onClick={() => onChange(option.value)}>
          {option.label}
        </button>
      ))}
    </div>
  );
}

import { ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";

interface Props {
  label: string;
  value: string;
  options: readonly string[];
  format?: (value: string) => string;
  /** Shorter wording for the closed field, where a long name would be cut off. */
  formatChosen?: (value: string) => string;
  /** What an empty choice means. */
  emptyLabel?: string;
  onChange: (value: string) => void;
}
export function ScopePicker({label, value, options, format = v => v, formatChosen = format, emptyLabel = "All", onChange}: Props) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const selected = value === "All" || !value ? [] : value.split(",");
  const choices = [...new Set([...options, ...selected])];
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);
  function finish() { setOpen(false); trigger.current?.focus(); }
  return <div className="scope-picker" ref={root} onKeyDown={e=>{if(e.key==="Escape")finish()}}
    onBlur={e=>{if(e.relatedTarget && !e.currentTarget.contains(e.relatedTarget))setOpen(false)}}>
    <span>{label}</span>
    <button type="button" ref={trigger} aria-label={label} aria-expanded={open} onClick={()=>setOpen(!open)}>
      <span>{selected.length > 1 ? selected.length + " selected" : selected.length ? formatChosen(selected[0]) : emptyLabel}</span><ChevronDown size={16} aria-hidden="true"/>
    </button>
    {open && <div className="scope-picker__menu" role="group" aria-label={label}>
      <div><button type="button" onClick={()=>onChange("All")}>Clear</button><button type="button" onClick={finish}>Done</button></div>
      {choices.map(option=><label key={option}><input type="checkbox" checked={selected.includes(option)} onChange={e=>{
        const next = e.target.checked ? [...selected,option] : selected.filter(item=>item!==option);
        if(label==="Year")next.sort();
        onChange(next.join(",") || "All");
      }}/>{format(option)}</label>)}
      {!choices.length && <p>No options for this selection</p>}
    </div>}
  </div>;
}

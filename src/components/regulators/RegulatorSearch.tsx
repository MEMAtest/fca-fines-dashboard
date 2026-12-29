import { useId, useState, type KeyboardEvent } from "react";
import { Search } from "lucide-react";
import { RegulatorMark } from "../RegulatorMark.js";
import { findRegulators } from "./model.js";

/** Type a regulator or a country and pick from the list. */
export function RegulatorSearch({ onPick }: { onPick: (code: string) => void }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const id = useId();
  const options = findRegulators(query);

  const pick = (code: string) => {
    onPick(code);
    setQuery("");
    setOpen(false);
  };
  const move = (next: number) => {
    setActive(next);
    document.getElementById(`${id}-${next}`)?.scrollIntoView?.({ block: "nearest" });
  };
  const keys = (event: KeyboardEvent) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) { setOpen(true); return; }
      const step = event.key === "ArrowDown" ? 1 : -1;
      if (options.length) move((active + step + options.length) % options.length);
    } else if (event.key === "Enter" && open && options[active]) {
      event.preventDefault();
      pick(options[active].code);
    } else if (event.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <div className="reg-find">
      <div className="px-search">
        <Search size={19} aria-hidden="true" />
        <input
          role="combobox"
          aria-label="Find a regulator or country"
          aria-expanded={open}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={open && options[active] ? `${id}-${active}` : undefined}
          placeholder="Find a regulator or country"
          value={query}
          onChange={(event) => { setQuery(event.target.value); setOpen(true); setActive(0); }}
          onClick={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={keys}
        />
      </div>
      <ul id={`${id}-list`} role="listbox" aria-label="Regulators" hidden={!open || !options.length}>
        {open && options.map((item, index) => (
          <li
            key={item.code}
            id={`${id}-${index}`}
            role="option"
            aria-selected={index === active}
            // Keep focus in the box so the list does not close before the click lands.
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => pick(item.code)}
          >
            <RegulatorMark regulator={item.code} size="small" />
            <b>{item.code}</b>
            <span>{item.fullName}, {item.country}</span>
          </li>
        ))}
      </ul>
      {open && !options.length ? <p className="reg-find__none" role="status">No regulator matches that.</p> : null}
    </div>
  );
}

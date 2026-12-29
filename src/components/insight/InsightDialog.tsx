import { useEffect, useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import "../../styles/insight-dialog.css";

const FOCUSABLE = 'a[href], button:not([disabled]), select:not([disabled]), textarea:not([disabled]), input:not([disabled]), summary, [tabindex="0"]';

interface InsightDialogProps {
  eyebrow?: ReactNode;
  title: ReactNode;
  lead?: ReactNode;
  footer?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  /** Extra class on the panel, for a window that needs a different width. */
  className?: string;
}

/** A centred dialog: keeps focus inside, closes on Escape or a click outside, and hands focus back. */
export function InsightDialog({ eyebrow, title, lead, footer, onClose, children, className }: InsightDialogProps) {
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panel.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        close.current();
        return;
      }
      if (event.key !== "Tab" || !panel.current) return;
      const items = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;
      const current = document.activeElement;
      // Focus fell out of the window, for example when the button that had it was switched off. Bring it back to the one on top.
      const open = document.querySelectorAll(".insight-dialog__panel");
      if (!panel.current.contains(current)) {
        if (open[open.length - 1] !== panel.current) return;
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
        return;
      }
      if (event.shiftKey && (current === first || current === panel.current)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && current === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      opener?.focus?.();
    };
  }, []);

  return createPortal(
    <div className="insight-dialog" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className={`insight-dialog__panel${className ? ` ${className}` : ""}`} role="dialog" aria-modal="true" aria-labelledby={titleId} ref={panel} tabIndex={-1}>
        <header className="insight-dialog__head">
          <div>
            {eyebrow && <span className="insight-dialog__eyebrow">{eyebrow}</span>}
            <h2 id={titleId}>{title}</h2>
            {lead && <p>{lead}</p>}
          </div>
          <button type="button" className="insight-dialog__close" onClick={onClose} aria-label="Close">
            <X size={18} aria-hidden="true" />
          </button>
        </header>
        <div className="insight-dialog__body">{children}</div>
        {footer && <footer className="insight-dialog__foot">{footer}</footer>}
      </div>
    </div>,
    document.body,
  );
}

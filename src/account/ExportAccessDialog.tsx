import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { InsightDialog } from "../components/insight/InsightDialog.js";
import { accountCall, recordExport, verifyCode, type ExportRequest, type Reply } from "./accountApi.js";
import "../styles/export-access.css";

export const RESEND_WAIT_SECONDS = 30;

type Step = "email" | "code" | "details" | "failed";
const FORMATS: Record<string, string> = { csv: "CSV file", xlsx: "Excel file", json: "JSON file", pdf: "PDF", png: "image" };
/** The words for a reader who is signing in to keep something, not to take a file. */
const KEEP = {
  checklist: { title: "Keep it on every device", thing: "checklist", kept: "checklists", failed: "It is still saved on this device." },
  rating: { title: "Sign in to keep your ratings", thing: "rating", kept: "country ratings", failed: "Your reason is still on the page behind this window." },
} as const;
const NO_ANSWER = "We could not reach RegActions. Check your connection and try again.";

export function describeFile({ format, rows }: ExportRequest) {
  const name = FORMATS[format] ?? "file";
  const counted = ["csv", "xlsx", "json"].includes(format) && rows > 1;
  return counted ? `${name} (${rows.toLocaleString("en-GB")} rows)` : name;
}

const said = (reply: Reply) => reply.body.message ?? NO_ANSWER;

interface Props {
  request: ExportRequest;
  reason: "signed-out" | "failed";
  onDone: (allowed: boolean) => void;
}

export function ExportAccessDialog({ request, reason, onDone }: Props) {
  const [step, setStep] = useState<Step>(reason === "failed" ? "failed" : "email");
  const [email, setEmail] = useState("");
  const [digest, setDigest] = useState(false);
  const [website, setWebsite] = useState("");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [organisation, setOrganisation] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);
  const first = useRef<HTMLInputElement>(null);
  const open = useRef(true);

  const close = useCallback(() => onDone(false), [onDone]);

  useEffect(() => {
    open.current = true;
    // Escape closes this dialog only, not the drawer or modal it was opened from.
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopImmediatePropagation();
      close();
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      open.current = false;
      window.removeEventListener("keydown", onKey, true);
    };
  }, [close]);

  // Runs after InsightDialog has focused its panel, so the field wins.
  useEffect(() => first.current?.focus(), [step]);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = window.setTimeout(() => setWait((value) => value - 1), 1_000);
    return () => window.clearTimeout(timer);
  }, [wait]);

  const sendCode = async () => {
    const reply = await accountCall("start", { email: email.trim(), weeklyDigest: digest, website });
    if (reply.status !== 200) return said(reply);
    setCode("");
    setWait(RESEND_WAIT_SECONDS);
    return null;
  };

  /** Every button goes through here: one request at a time, one message at a time. */
  const run = async (work: () => Promise<string | null | void>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    const problem = await work();
    if (!open.current) return;
    setBusy(false);
    if (problem) setError(problem);
  };

  const finishExport = async () => {
    if (!open.current) return null;
    const outcome = await recordExport(request);
    if (!open.current) return null;
    if (outcome === "recorded") onDone(true);
    else if (outcome === "failed") setStep("failed");
    else {
      setStep("email");
      return step === "failed" ? null : "Your browser did not keep you signed in. Allow cookies for this site and try again.";
    }
    return null;
  };

  const submit = (work: () => Promise<string | null | void>) => (event: FormEvent) => {
    event.preventDefault();
    void run(work);
  };

  const submitEmail = submit(async () => {
    const problem = await sendCode();
    if (!problem) setStep("code");
    return problem;
  });

  const submitCode = submit(async () => {
    const details = step === "details" ? { name: name.trim(), organisation: organisation.trim() } : {};
    if (step === "details" && (!details.name || !details.organisation)) return "Enter your name and organisation.";
    if (code.length !== 6) return "Enter the 6-digit code from the email.";
    const reply = await verifyCode({ email: email.trim(), code, ...details });
    if (reply.status !== 200) {
      // The code ran out while the details were being typed.
      if (step === "details" && reply.body.error) setStep("code");
      return said(reply);
    }
    if (reply.body.needsDetails) {
      setStep("details");
      return null;
    }
    return finishExport();
  });

  const resend = () => void run(async () => {
    const problem = await sendCode();
    if (!problem) {
      setNotice("A new code is on its way.");
      first.current?.focus();
    }
    return problem;
  });

  // "Print / save PDF" ends in the browser's print window, not a download.
  const printing = request.what === "printed page";
  const keeping = request.keep && KEEP[request.keep];
  const then = keeping ? `Your ${keeping.thing} is saved to your account when you finish.` : printing ? "The print window opens when you finish." : `Your ${describeFile(request)} downloads when you finish.`;
  const title = { email: keeping ? keeping.title : "Sign up to export", code: "Check your email", details: "One last step", failed: keeping ? `Your ${keeping.thing} was not saved to your account` : "Your export did not start" }[step];
  const lead = {
    email: keeping ? `An account is free. ${then}` : `Exporting is free. We ask for your email so we know who uses the data. ${then}`,
    code: <>We sent a 6-digit code. It lasts 15 minutes.<b>{email.trim()}</b></>,
    details: `Your email is confirmed. Tell us who you are and ${keeping ? `your ${keeping.thing} will be saved` : printing ? "the print window will open" : "your file will download"}.`,
    failed: keeping ? `${keeping.failed} We could not reach RegActions to check your sign-in.` : "Nothing was exported. We could not reach RegActions to check your sign-in.",
  }[step];
  const message = (
    <>
      {error && <p className="export-access__error" role="alert">{error}</p>}
      {notice && <p className="export-access__notice" role="status">{notice}</p>}
    </>
  );

  return (
    <InsightDialog className="export-access" title={title} lead={lead} onClose={close}>
      {step === "email" && (
        <form onSubmit={submitEmail}>
          <div className="export-access__trap" aria-hidden="true">
            <label>Website<input name="website" tabIndex={-1} autoComplete="off" value={website} onChange={(event) => setWebsite(event.target.value)} /></label>
          </div>
          <label className="export-access__field">Email
            <input ref={first} type="email" name="email" autoComplete="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} />
          </label>
          <label className="export-access__tick">
            <input type="checkbox" checked={digest} onChange={(event) => setDigest(event.target.checked)} />
            <span>Also send me a weekly round-up of new fines</span>
          </label>
          {message}
          <button type="submit" className="export-access__main" disabled={busy} data-track="export email code">{busy ? "Sending…" : "Email me a code"}</button>
          <p className="export-access__small">No password. Signing up is not a marketing sign-up. Already signed up? Use the same email. <a href="/privacy" target="_blank" rel="noreferrer">Privacy notice</a></p>
        </form>
      )}
      {step === "code" && (
        <form onSubmit={submitCode} noValidate>
          <label className="export-access__field">6-digit code
            {/* No maxLength: a pasted "123 456" must not be cut short before the space is removed. */}
            <input ref={first} className="export-access__code" inputMode="numeric" autoComplete="one-time-code" name="code" value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} />
          </label>
          {message}
          <button type="submit" className="export-access__main" disabled={busy} data-track="export check code">{busy ? "Checking…" : "Continue"}</button>
          <div className="export-access__links">
            <button type="button" onClick={resend} disabled={busy || wait > 0} data-track="export resend code">{wait > 0 ? `Send a new code in ${wait}s` : "Send a new code"}</button>
            <button type="button" onClick={() => { setError(null); setNotice(null); setStep("email"); }}>Change email</button>
          </div>
          <p className="export-access__small">Nothing there? Look in your junk folder.</p>
        </form>
      )}
      {step === "details" && (
        <form onSubmit={submitCode}>
          <label className="export-access__field">Your name
            <input ref={first} name="name" autoComplete="name" required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} />
          </label>
          <label className="export-access__field">Organisation
            <input name="organisation" autoComplete="organization" required maxLength={200} value={organisation} onChange={(event) => setOrganisation(event.target.value)} />
          </label>
          {message}
          <button type="submit" className="export-access__main" disabled={busy} data-track="export finish sign up">{busy ? "Preparing…" : keeping ? `Save my ${keeping.thing}` : printing ? "Open print window" : "Download my file"}</button>
          <p className="export-access__small">{keeping ? `We keep these with your email and your saved ${keeping.kept}.` : "We keep these with your email and the exports you take."} <a href="/privacy" target="_blank" rel="noreferrer">Privacy notice</a></p>
        </form>
      )}
      {step === "failed" && (
        <form onSubmit={submit(finishExport)}>
          {message}
          <button type="submit" className="export-access__main" disabled={busy} data-track="export retry">{busy ? "Trying…" : "Try again"}</button>
        </form>
      )}
    </InsightDialog>
  );
}

/** Calls to /api/account/*, and who this tab knows is signed in (held in memory only). */
import { removeAccountCopies } from "../pages/countryHub/checklistCopies.js";

export interface ExportRequest {
  /** What is being taken, e.g. "fines records". */
  what: string;
  format: string;
  rows: number;
  /** Set when the reader is signing in to keep something, not to take a file. */
  keep?: "checklist" | "rating";
}

let signedInAs: string | null = null;
let checked: Promise<boolean> | null = null;
let signOuts = 0;
const listeners = new Set<() => void>();

function remember(email: string | null) {
  if (email === signedInAs) return;
  signedInAs = email;
  listeners.forEach((listener) => listener());
}

export const signedInEmail = () => signedInAs;
/** Counts deliberate sign-outs, so a page can put away what belonged to that reader. */
export const timesSignedOut = () => signOuts;
export function subscribeAccount(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
/** For tests. */
export function resetAccount() {
  checked = null;
  remember(null);
}

export interface Reply {
  status: number;
  body: { error?: string; message?: string; email?: string; signedIn?: boolean; needsDetails?: boolean; saved?: unknown; savedAt?: string | null; decisions?: unknown; decision?: unknown };
}

/** Status 0 means the request never got an answer. */
export async function accountCall(path: string, body?: object): Promise<Reply> {
  try {
    const response = await fetch(`/api/account/${path}`, {
      method: body ? "POST" : "GET",
      credentials: "same-origin",
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const parsed = await response.json().catch(() => null);
    // The sign-in ran out, or ended in another tab.
    if (response.status === 401) {
      checked = null;
      remember(null);
    }
    // A page or proxy error that answers 200 without JSON is not a yes.
    if (!parsed || typeof parsed !== "object") return { status: response.ok ? 0 : response.status, body: {} };
    return { status: response.status, body: parsed as Reply["body"] };
  } catch {
    return { status: 0, body: {} };
  }
}

export type RecordOutcome = "recorded" | "signed-out" | "failed";

/** Asks the server again whether this browser is signed in. */
async function confirmSignedIn(): Promise<RecordOutcome> {
  const { status, body } = await accountCall("session");
  if (status !== 200) return "failed";
  remember(body.signedIn ? body.email ?? null : null);
  return body.signedIn ? "recorded" : "signed-out";
}

export async function recordExport(request: ExportRequest): Promise<RecordOutcome> {
  if (request.keep) return confirmSignedIn();
  const { status, body } = await accountCall("export", { ...request, path: window.location.pathname });
  if (status === 200) {
    remember(body.email ?? signedInAs);
    return "recorded";
  }
  if (status === 401) {
    remember(null);
    return "signed-out";
  }
  return "failed";
}

export async function verifyCode(input: { email: string; code: string; name?: string; organisation?: string }) {
  const reply = await accountCall("verify", input);
  if (reply.status === 200 && reply.body.signedIn) remember(reply.body.email ?? input.email);
  return reply;
}

/** Another tab may have changed who is signed in, so ask again. */
export function recheckSession(): Promise<boolean> {
  checked = null;
  return checkSession();
}

/** Asks the server once per visit who is signed in. False when it could not be reached. */
export function checkSession(): Promise<boolean> {
  checked ??= accountCall("session").then(({ status, body }) => {
    if (status === 200) remember(body.signedIn ? body.email ?? null : null);
    else checked = null;
    return status === 200;
  });
  return checked;
}

export async function signOut(): Promise<boolean> {
  const { status } = await accountCall("sign-out", {});
  if (status !== 200) return false;
  checked = null;
  signOuts += 1;
  removeAccountCopies();
  remember(null);
  return true;
}

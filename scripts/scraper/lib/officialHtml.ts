import { classifyBlocked, SourceBlockedError } from "./sourceFetchGuard.js";

/** For official HTML registers. Never substitute a browser error or a snapshot for a refusal. */
export async function officialHtml(url: string, form?: URLSearchParams) {
  const response = await fetch(url, {
    method: form ? "POST" : "GET",
    headers: { "User-Agent": "RegActions-research", Accept: "text/html" },
    body: form,
    signal: AbortSignal.timeout(60_000),
  });
  const body = await response.text();
  const reason = classifyBlocked(response.status, body);
  if (reason) throw new SourceBlockedError(reason, new URL(url).host);
  if (!response.ok) throw new Error(`HTTP ${response.status} from ${url}`);
  if (response.url && new URL(response.url).origin !== new URL(url).origin)
    throw new Error("Official register redirected away from its own site");
  return body;
}

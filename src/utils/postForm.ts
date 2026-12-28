/**
 * Sends a form and gives back the answer. Whatever goes wrong, the error is a
 * sentence a reader can act on: a crash page or a lost connection never shows
 * its own wording.
 */
export async function postForm<T extends object>(path: string, body: unknown, failed: string): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("We could not reach RegActions. Check your connection and try again.");
  }
  const answer = await response.json().catch(() => null) as (T & { error?: string; message?: string }) | null;
  if (!response.ok || !answer) throw new Error((!response.ok && (answer?.message || answer?.error)) || failed);
  return answer;
}

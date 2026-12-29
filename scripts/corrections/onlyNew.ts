/** Drops from every list in `data` the entries that `before` already holds, so a run applies only what is new. */
export function onlyNew(data: Record<string, unknown[]>, before: Record<string, unknown[] | undefined>) {
  for (const [name, entries] of Object.entries(data)) {
    if (!Array.isArray(entries)) continue;
    const known = new Set((before[name] ?? []).map((entry) => JSON.stringify(entry)));
    data[name] = entries.filter((entry) => !known.has(JSON.stringify(entry)));
  }
  return data;
}

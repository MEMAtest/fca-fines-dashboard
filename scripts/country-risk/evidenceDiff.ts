import type { compile } from "./compileEvidence.js";
import type { Origin } from "./evidenceOrigins.js";
type Snapshot = ReturnType<typeof compile>;

function fields(s: Snapshot) {
  const m = new Map<string, unknown>();
  for (const key of ["eu", "fin", "reviews", "wci", "wires", "complaints", "toc", "protocol"] as const) {
    for (const [iso, value] of Object.entries(s[key])) m.set(key + ":" + iso, value);
  }
  for (const [key, codes] of Object.entries(s.regimes)) for (const iso of codes) m.set(key + ":" + iso, true);
  m.set("pa:PA", s.reports);
  m.set("panamaFraud:PA", s.panama);
  m.set("singapore:SG", s.singapore);
  for (const [iso, values] of Object.entries(s.offences)) m.set("estat:" + iso, values);
  for (const [iso, values] of Object.entries(s.findex)) m.set("findex:" + iso, values);
  for (const [iso, value] of Object.entries(s.territories)) m.set("ic3:" + iso, value);
  for (const id of ["vg", "ky", "bm", "bs", "gg", "je"] as const) {
    m.set(id + ":" + id.toUpperCase(), s.meta[id].fingerprint);
  }
  return m;
}
export function compareEvidence(before: Snapshot, after: Snapshot) {
  const a = fields(before),
    b = fields(after);
  // Missing evidence is never a removal. Keep comparing other publishers,
  // but the incomplete report must always require review.
  const missing = (Object.keys(before.meta) as Origin[]).filter(id => !after.meta[id]);
  const changes = [...new Set([...a.keys(), ...b.keys()])].sort().flatMap((key) => {
    if (missing.includes(key.split(":")[0] as Origin)) return [];
    const prior = a.get(key) ?? null,
      next = b.get(key) ?? null;
    if (JSON.stringify(prior) === JSON.stringify(next)) return [];
    const [type, iso] = key.split(":");
    const id = ({ reviews: "csv", complaints: "ic3", wires: "ic3" } as Record<string, string>)[type] ?? type;
    const source = after.meta[id as Origin];
    return [
      {
        type,
        iso,
        prior,
        next,
        url: source.url,
        observed: source.at,
        scoreChangedByMonitor: false,
        review:
          next === null
            ? "Confirm removal or incomplete capture before changing any controls."
            : type === "eu" || type === "fin" || ["ch", "jp", "au", "ca"].includes(type)
              ? "Check the legal instrument, exceptions and start date for customers with relevant links."
              : "Review new evidence against the previous assessment. No automatic customer decision.",
      },
    ];
  });
  const sources = (Object.keys(after.meta) as Origin[]).filter(
    (id) => before.meta[id].fingerprint !== after.meta[id].fingerprint,
  );
  return { reviewRequired: missing.length > 0 || sources.length > 0 || changes.length > 0, sources, changes, ...(missing.length ? { missing } : {}) };
}

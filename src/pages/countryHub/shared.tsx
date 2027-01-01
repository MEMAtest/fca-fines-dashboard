import { Activity, Flag, Landmark, Layers, Scale, ShieldCheck } from "lucide-react";
import { type RiskBand } from "../../data/countryRiskScore.js";
import { publicAuthoritySiteStatus } from "../../data/regulatorySignal.js";

/** Pillar → the kind of thing it measures. Institutions, law, practice, determination. */
export const PILLAR_ICON: Record<string, typeof Scale> = {
  effectiveness: ShieldCheck,
  safeguards: Scale,
  governance: Landmark,
  stability: Activity,
  icrg: Flag,
};

/** Consideration row → its subject, so the table can be scanned by eye. */
export const CONSIDER_ICON: Record<string, typeof Scale> = {
  sanctions: Scale,
  fatf: ShieldCheck,
  governance: Landmark,
  "beneficial-ownership": Layers,
};

export function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
}

/** A country's place in the world ranking (1 = highest risk), counted from the nearer end. */
export function rankLabel(rank: number | null, total: number): string {
  if (rank === null) return "Not ranked";
  if (rank === 1) return `Highest risk of ${total} ranked`;
  if (rank === total) return `Lowest risk of ${total} ranked`;
  return rank <= total / 2
    ? `${ordinal(rank)} highest risk of ${total} ranked`
    : `${ordinal(total - rank + 1)} lowest risk of ${total} ranked`;
}

export function controlTiles(band: RiskBand | null, headline: string): { name: string; blurb: string; priority: string }[] {
  const elevated = band === null || band === "very-high" || band === "high";
  return [
    {
      name: band === null
        ? "Complete Country Risk Assessment"
        : headline,
      blurb: band === null
        ? "Obtain an approved alternative assessment before assigning a low-risk treatment."
        : "Apply risk-based due diligence to new counterparties and higher-risk transactions.",
      priority: elevated ? "High" : "Medium",
    },
    {
      name: "Beneficial Ownership",
      blurb: "Verify ultimate beneficial owners and the control structure.",
      priority: "High",
    },
    {
      name: "Sanctions & PEP Screening",
      blurb: "Screen against OFAC, UN, UK and EU lists and relevant sectoral programmes.",
      priority: elevated ? "High" : "Medium",
    },
    {
      name: "Transaction Monitoring",
      blurb: "Monitor for trade-based money laundering, layering and unusual routing.",
      priority: "Medium",
    },
    {
      name: "Ongoing Monitoring",
      blurb: "Review policy changes, enforcement trends and counterparty profiles.",
      priority: "Medium",
    },
  ];
}

/**
 * What we could see of an authority's own site when we last looked.
 *
 * Two of the states are not access failures and must not be described as one:
 * an authority with no public website has nothing to fail, and an unobserved
 * one was never checked. Everything else is a limit on our check — the wording
 * says the publications could not be read, never that there were none.
 */
export function authoritySiteStatus(state: Parameters<typeof publicAuthoritySiteStatus>[0]): string {
  return publicAuthoritySiteStatus(state);
}

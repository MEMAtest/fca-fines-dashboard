export interface ArticleBrief {
  takeaway: string;
  points: string[];
  why: { compliance: string; management: string; board: string };
  consider: string[];
  /** Set only on the day the facts were checked again against the official source. */
  reviewed?: string;
  /** Official pages the figures were checked against. */
  sources?: Array<{ label: string; note: string; href: string }>;
  headings: { evidence: string; why: string; consider: string };
}

export type StepStatus = "gap" | "partial" | "not covered";

export interface CaseStudy {
  firm: string;
  regulator: string;
  outcome: string;
  amount: number;
  decisionDate: string;
  noticeUrl: string;
  pressUrl: string;
  timeline: Array<{ date: string; title: string; text: string; ref: string }>;
  journey: Array<{ step: string; status: StepStatus; finding: string; ref: string }>;
  chart: { title: string; unit: string; caption: string; items: Array<{ label: string; value: number; ref: string }> };
}

/**
 * Regulator blog generation.
 *
 * FCA uses a markdown-first article path for historical SEO preservation.
 * Non-FCA regulator guides use a richer structured article model with explicit
 * coverage assessment, practical watchpoints, and regulator-specific FAQ content.
 */

import { articleEvidence } from "./articleEvidence.js";
import {
  BLOG_REGULATOR_CODES,
  REGULATOR_COVERAGE,
} from "./regulatorCoverage.js";
import type { RegulatorCoverage } from "./regulatorCoverage.js";
import { publicRegulatorScope } from "./publicRegulatorScope.js";
import type {
  BlogArticleMeta,
  StructuredRegulatorArticle,
  StructuredRegulatorFaq,
  StructuredRegulatorLink,
  StructuredRegulatorMetric,
  StructuredRegulatorSection,
  StructuredRegulatorSignal,
} from "./blogArticles.js";

const PUBLICATION_DATE = "March 2026";
const PUBLICATION_DATE_ISO = "2026-03-27T00:00:00.000Z";

type RegulatorProfile = {
  eyebrow: string;
  introduction: string;
  executiveSummary: string[];
  sections: StructuredRegulatorSection[];
  signals: StructuredRegulatorSignal[];
  boardQuestions: string[];
  takeaways: string[];
  faqs: StructuredRegulatorFaq[];
  sourceLinks?: StructuredRegulatorLink[];
  crossLinks: StructuredRegulatorLink[];
};

function toCurrencyLabel(code: string, currency: string): string {
  if (code === "ESMA") return `${currency} (multi-jurisdiction)`;
  return currency;
}

function describePublicationSurface(coverage: RegulatorCoverage): string {
  switch (coverage.scrapeMode) {
    case "open_data":
    case "table":
      return "Structured official data";
    case "search_register":
      return "Official register";
    case "archive":
      return "Official publication archive";
    case "detail_pages":
      return "Individual official notices";
    case "mixed":
      return "Multiple official publication channels";
  }
}

function buildCrossLinks(
  code: string,
  label: string,
  benchmarkDescription: string,
): StructuredRegulatorLink[] {
  return [
    {
      label: `${label} regulator hub`,
      url: `/regulators/${code.toLowerCase()}`,
      description: `Open the live ${label} coverage page.`,
    },
    {
      label: "FCA enforcement guide",
      url: "/blog/fca-enforcement-trends-2013-2025",
      description: benchmarkDescription,
    },
    {
      label: "All research",
      url: "/blog",
      description: "Browse all published enforcement analysis.",
    },
  ];
}

/**
 * Helper functions for enhanced blog templates (Tier 2 & 3)
 */

/** How many actions we hold and for which years, counted from the record the charts use. */
function recordOf(coverage: RegulatorCoverage): { actions: string; years: string } {
  const [count, first, last] = articleEvidence.counts[coverage.code] ?? [];
  if (!count) return { actions: String(coverage.count), years: coverage.years };
  return { actions: count.toLocaleString("en-GB"), years: first === last ? String(first) : `${first}-${last}` };
}

function buildCoverageMetrics(
  code: string,
  coverage: RegulatorCoverage,
): StructuredRegulatorMetric[] {
  return [
    { label: "Years covered", value: recordOf(coverage).years },
    { label: "Actions tracked", value: recordOf(coverage).actions },
    { label: "Where cases are published", value: describePublicationSurface(coverage) },
    { label: "Native currency", value: coverage.nativeCurrency },
    {
      label: "Dashboard currency",
      value: toCurrencyLabel(code, coverage.defaultCurrency),
    },
  ];
}

function buildCoverageAssessment(
  coverage: RegulatorCoverage,
): StructuredRegulatorSection {
  return {
    heading: "What’s included",
    paragraphs: [
      `This guide covers ${coverage.fullName} records in RegActions from ${recordOf(coverage).years}.`,
      publicRegulatorScope(coverage),
    ],
    bullets: [
      `Where the regulator publishes cases: ${describePublicationSurface(coverage)}.`,
      `Jurisdiction: ${coverage.country} (${coverage.region}).`,
    ],
  };
}

function getRegulatorProfile(code: string): RegulatorProfile {
  switch (code) {
    case "BaFin":
      return {
        eyebrow: "German supervisory intelligence",
        introduction:
          "BaFin is one of the most useful European comparators when you want prudential and conduct outcomes in the same monitoring lane. It sits closer to the real operating complexity of a universal financial-services group than a pure securities regulator does.",
        executiveSummary: [
          "For cross-border compliance teams, **BaFin matters because Germany is large enough that supervisory pressure there can become group-wide governance work**, not just a local filing issue.",
          "The record is strongest when you use it to read **governance, prudential control, and market-conduct signals together**, rather than expecting a single unified sanctions ledger.",
        ],
        sections: [
          {
            heading: "Why BaFin Belongs On The Watchlist",
            intro:
              "BaFin is relevant well beyond firms headquartered in Germany because it often reveals how a major EU market treats control weaknesses that sit between prudential supervision and market conduct.",
            paragraphs: [
              "That makes it particularly useful for banks, insurers, and diversified financial groups that need to benchmark supervisory expectations across more than one business line.",
            ],
            bullets: [
              "Use BaFin when governance, remediation discipline, and supervisory credibility matter as much as the fine amount itself.",
              "Treat it as a German anchor for groups comparing UK, ECB, and domestic supervisory pressure.",
              "Expect cases that say more about control architecture than about a single isolated rule breach.",
            ],
          },
          {
            heading: "How The Public Record Behaves",
            intro:
              "BaFin publishes across measures, sanctions, databases, and reports rather than through one compact penalties register.",
            paragraphs: [
              "That distribution is not a weakness in itself, but it means the compliance team gets more value when the source is treated as a monitored publication map rather than a single page.",
            ],
            bullets: [
              "Measures and sanctions pages are the main decision trail.",
              "Registers and databases are useful supporting evidence for entity and status context.",
              "Annual reports are best read for supervisory emphasis, not case extraction.",
            ],
          },
          {
            heading: "How To Use This Guide",
            intro:
              "BaFin works best as a source of supervisory intelligence rather than a headline-fines leaderboard.",
            bullets: [
              "Benchmark whether German operations are exposed to the same governance themes appearing in UK and euro-area enforcement.",
              "Use BaFin alongside ECB coverage where bank governance and prudential remediation overlap.",
              "Escalate clusters of governance findings early, even where the public monetary footprint looks modest.",
            ],
          },
        ],
        signals: [
          {
            title: "Governance Under Supervisory Pressure",
            detail:
              "Look for cases where BaFin publishes action after repeated remediation friction rather than a single event-driven failure.",
          },
          {
            title: "Prudential And Conduct Cross-Over",
            detail:
              "The most useful BaFin signals often sit where prudential weakness spills into customer, market, or disclosure risk.",
          },
          {
            title: "Distributed Publication Trail",
            detail:
              "If the source trail starts fragmenting across pages or formats, monitoring discipline matters more than raw record volume.",
          },
        ],
        boardQuestions: [
          "Do German operations have a joined-up view of prudential findings and conduct findings, or are they still monitored in separate silos?",
          "If BaFin scrutiny intensified, could management evidence a remediation trail quickly and in one place?",
          "Are recurring control themes in Germany being compared against ECB and FCA expectations at group level?",
        ],
        takeaways: [
          "Use BaFin as a serious EU supervisory benchmark, not just a German sanctions list.",
          "Expect the strongest insights to come from governance and remediation patterns, not simply fine totals.",
          "Operationally, the record is valuable precisely because it captures a broader supervisory picture than a pure conduct register.",
        ],
        faqs: [
          {
            question:
              "Why does BaFin matter if a firm mainly benchmarks against the FCA?",
            answer:
              "Because BaFin gives a broader German supervisory view across banking, insurance, and capital markets. It is useful when a team wants to compare UK conduct enforcement with a regulator that often publishes governance and prudential pressure in the same public trail.",
          },
          {
            question: "Is the BaFin record mainly a fines register?",
            answer:
              "Not really. The value is in the wider sanctions and measures picture. The monetary outcome matters, but the richer insight usually comes from how BaFin frames governance, controls, and supervisory follow-up around the action.",
          },
        ],
        crossLinks: buildCrossLinks(
          code,
          "BaFin",
          "Compare BaFin patterns with other regulators.",
        ),
      };
    case "AMF":
      return {
        eyebrow: "French market-conduct intelligence",
        introduction:
          "The AMF is one of the clearest European market-conduct comparators available. It is a strong fit when the question is less about prudential supervision and more about investor protection, disclosure quality, and securities-market discipline.",
        executiveSummary: [
          "AMF coverage is most useful when you need a **clean securities-enforcement benchmark inside a major EU market**, especially for asset management, broking, and distribution risk.",
          "It is also a good test of whether a compliance team is treating **investor-protection and market-integrity themes as a live watchlist**, rather than as annual-report reading.",
        ],
        sections: [
          {
            heading: "Why AMF Matters",
            intro:
              "The AMF is a practical comparator for firms that distribute products into France, manage French-market exposures, or want a sharper securities lens than a mixed prudential supervisor can offer.",
            bullets: [
              "Useful for asset managers, brokers, market participants, and distribution businesses.",
              "Helpful for testing whether conduct surveillance is overly UK-centric.",
              "Strong on the investor-protection narrative that often sits behind enforcement messaging.",
            ],
          },
          {
            heading: "How Public Enforcement Appears",
            intro:
              "The public record is relatively readable because the AMF leans on enforcement committee releases and sanctions pages rather than a sprawling supervisory estate.",
            paragraphs: [
              "That gives the record a cleaner shape than some broader regulators, even though teams still need to map releases and sanctions pages together.",
            ],
            bullets: [
              "Enforcement committee releases are usually the first place to look for public case detail.",
              "Sanctions pages add procedural and publication context.",
              "Reports and research are useful for reading enforcement tone, not just counting actions.",
            ],
          },
          {
            heading: "How To Use This Guide",
            intro:
              "The AMF record is strongest when it is used to benchmark conduct controls and product-governance assumptions.",
            bullets: [
              "Use it to compare investor-protection themes against FCA and ESMA expectations.",
              "Track disclosure, conflict, and market-abuse patterns that may travel across EU jurisdictions.",
              "Bring it into board reporting where France is a meaningful distribution or capital-markets exposure.",
            ],
          },
        ],
        signals: [
          {
            title: "Investor-Protection Drift",
            detail:
              "Watch for cases that reveal weaknesses in transparency, disclosures, or suitability-style sales controls.",
          },
          {
            title: "Market-Integrity Themes",
            detail:
              "The AMF is a strong early-warning source for market-abuse, disclosure, and securities-conduct pressure.",
          },
          {
            title: "Conduct Before Prudential",
            detail:
              "Where a firm’s risk discussion is dominated by prudential metrics, the AMF can reintroduce customer and market-facing control failures into the picture.",
          },
        ],
        boardQuestions: [
          "If France is part of the firm’s distribution footprint, are AMF conduct themes visible in risk reporting or lost inside generic EU commentary?",
          "Would management identify AMF-style investor-protection weaknesses before they become regulatory findings?",
          "Are disclosure and market-abuse controls benchmarked against a continental comparator, or only against UK practice?",
        ],
        takeaways: [
          "Use AMF when the real question is securities conduct, not broad prudential supervision.",
          "The public record is structured enough to support routine monitoring without overengineering the source estate.",
          "It pairs particularly well with FCA and ESMA for cross-market conduct benchmarking.",
        ],
        faqs: [
          {
            question:
              "What does the AMF add that the FCA does not already show?",
            answer:
              "The AMF adds a continental securities-market perspective with strong emphasis on investor protection and market integrity. It helps teams test whether conduct assumptions are robust outside the UK framework.",
          },
          {
            question: "Is the AMF guide mainly relevant for French firms?",
            answer:
              "No. It is also useful for international firms that distribute products into France, serve French investors, or want a strong EU comparator for securities conduct and disclosure expectations.",
          },
        ],
        crossLinks: buildCrossLinks(
          code,
          "AMF",
          "Use the FCA as the main UK benchmark.",
        ),
      };
    case "CNMV":
      return {
        eyebrow: "Spanish securities-enforcement intelligence",
        introduction:
          "CNMV coverage is valuable when Spain is a meaningful market in its own right, or when the compliance team wants a public securities register that is narrower and more transparent than a mixed supervisory record.",
        executiveSummary: [
          "The CNMV guide is strongest as a **Spanish capital-markets and investment-services comparator**, especially for firms with distribution, brokerage, or advisory exposure in Spain.",
          "Its register structure makes it useful operationally, but the real value is comparative: **it shows how a major EU market presents investor-protection and procedural sanctions themes in public**.",
        ],
        sections: [
          {
            heading: "Why CNMV Matters",
            intro:
              "Spain is too large a market to ignore in a European monitoring set, and CNMV provides a clearer public securities view than many domestic regulators do.",
            bullets: [
              "Relevant for brokers, fund distributors, advisory businesses, and firms passporting or operating Spanish branches.",
              "Useful where compliance teams want a register-led source rather than a news-led narrative trail.",
              "Helpful for comparing Iberian securities conduct themes with wider EU expectations.",
            ],
          },
          {
            heading: "How Public Enforcement Appears",
            intro:
              "The CNMV sanctions register is the centre of gravity, which is operationally helpful because it behaves more like a classic register than a media archive.",
            paragraphs: [
              "That makes the source easier to monitor, but it also means teams should read it as formal sanctions intelligence rather than expecting every broader supervisory signal to appear there.",
            ],
            bullets: [
              "Register pages are the primary source of action detail.",
              "Entry pages and search flows matter because the register is the operating interface, not just a supporting asset.",
              "Publications add policy context, but the register carries the enforcement weight.",
            ],
          },
          {
            heading: "How To Use This Guide",
            intro:
              "CNMV is most useful as a clean regional benchmark for investment-services and investor-protection issues.",
            bullets: [
              "Use it when Spain is part of the live operating footprint rather than an occasional edge case.",
              "Read it for procedural and disclosure discipline, not only for absolute fine values.",
              "Combine it with FCA or AMF coverage when testing whether cross-border conduct controls are genuinely portable.",
            ],
          },
        ],
        signals: [
          {
            title: "Register-Led Sanctions Discipline",
            detail:
              "The register format is a strength, but it also means teams should focus on patterns in formal sanctions rather than expecting broader news-style context.",
          },
          {
            title: "Distribution And Disclosure Risk",
            detail:
              "The most relevant CNMV themes often sit around investor communications, disclosures, and investment-services discipline.",
          },
          {
            title: "Spain As A Distinct Market",
            detail:
              "Where Spain is treated as just another EU branch market, CNMV cases can expose blind spots in local conduct assumptions.",
          },
        ],
        boardQuestions: [
          "If Spain is a real revenue market, is CNMV enforcement monitored with the same discipline as FCA or AMF actions?",
          "Are disclosure and distribution controls tested against Spanish expectations, not just group policy wording?",
          "Would management spot a CNMV-style procedural or investor-protection failure early enough to intervene?",
        ],
        takeaways: [
          "CNMV is a serious regional comparator where Spain matters commercially or operationally.",
          "Its register structure is operationally clean, which makes it useful for steady compliance monitoring.",
          "The record adds value by making Spanish securities conduct visible in a broader European watchlist.",
        ],
        faqs: [
          {
            question:
              "Why track CNMV if the team already follows larger EU regulators?",
            answer:
              "Because Spain is a major market and CNMV provides a clear securities-enforcement lens that can expose local conduct and disclosure patterns missed by broader or more prudentially weighted regulators.",
          },
          {
            question: "Is the CNMV record mainly useful for fines totals?",
            answer:
              "No. The greater value is often in the structure of the register and the nature of the conduct findings. It is more useful as a benchmark for securities discipline than as a headline-fines scoreboard.",
          },
        ],
        crossLinks: buildCrossLinks(
          code,
          "CNMV",
          "Compare against the FCA baseline.",
        ),
      };
    case "CBI":
      return {
        eyebrow: "Irish supervisory and conduct intelligence",
        introduction:
          "The Central Bank of Ireland matters because Ireland is both a domestic market and a major booking centre for international financial firms. That makes CBI enforcement relevant well beyond purely Irish operations.",
        executiveSummary: [
          "CBI coverage is most useful when you need to understand **how Ireland’s role as an EU hub changes the weight of domestic enforcement outcomes**.",
          "It is also a strong read-through for firms where **banking, fund, and conduct exposure meet inside one legal-entity structure**, not just one business line.",
        ],
        sections: [
          {
            heading: "Why CBI Matters",
            intro:
              "Ireland is often operationally central even when it looks small on an org chart, so CBI actions can become relevant to group governance faster than their count alone suggests.",
            bullets: [
              "Important for firms using Ireland as an EU hub, fund domicile, or regulated servicing centre.",
              "Useful where ECB-linked banking pressure intersects with domestic supervisory expectations.",
              "A better benchmark than generic 'EU exposure' commentary when Irish authorisation actually matters.",
            ],
          },
          {
            heading: "How Public Enforcement Appears",
            intro:
              "CBI enforcement lives across published actions, legal notices, and broader regulatory context, so it needs to be read as a supervisory record rather than a single penalties page.",
            paragraphs: [
              "That mix is valuable because it gives more texture on legal framing and supervisory intent, not just a public penalty headline.",
            ],
            bullets: [
              "Enforcement actions and legal notices are the core action trail.",
              "Regulation and enforcement pages frame the sanctioning posture around those notices.",
              "Annual reports add context on why certain themes are moving higher up the agenda.",
            ],
          },
          {
            heading: "How To Use This Guide",
            intro:
              "This works best when it is used to test whether Irish entities are genuinely treated as first-order regulatory risk, not as administrative satellites.",
            bullets: [
              "Bring CBI coverage into board packs where Ireland is an authorisation or servicing hub.",
              "Track financial-crime, governance, and customer-protection themes together rather than splitting them by team.",
              "Use CBI alongside ECB and FCA coverage for a fuller UK/EU supervisory comparison.",
            ],
          },
        ],
        signals: [
          {
            title: "Ireland As A Real Operating Centre",
            detail:
              "Where firms downplay Ireland’s strategic role, CBI enforcement can show whether the regulator sees the entity very differently.",
          },
          {
            title: "Banking And Conduct In The Same Picture",
            detail:
              "CBI is especially useful when governance, consumer protection, and financial-crime themes cut across business lines.",
          },
          {
            title: "Supervisory Texture Beyond The Fine",
            detail:
              "Legal notices often carry as much analytical value as the monetary outcome because they show the supervisory posture surrounding the action.",
          },
        ],
        boardQuestions: [
          "If Ireland is a regulated hub, is CBI enforcement treated as core management information or occasional external news?",
          "Can the firm evidence how Irish governance and control findings are escalated at group level?",
          "Are Irish entities benchmarked against both domestic and euro-area supervisory expectations?",
        ],
        takeaways: [
          "CBI should be treated as a meaningful supervisory benchmark, not a peripheral national source.",
          "The strongest use case is where Irish entities carry material governance or servicing responsibility.",
          "Read the CBI record for supervisory texture and governance signals, not only for sanction size.",
        ],
        faqs: [
          {
            question:
              "Why is CBI relevant for firms that are not headquartered in Ireland?",
            answer:
              "Because many international groups use Ireland as a regulated hub for funds, servicing, payments, or broader EU operations. CBI findings can therefore be material to group governance and control oversight, not just local compliance.",
          },
          {
            question: "Is CBI mainly a banking regulator?",
            answer:
              "No. It is valuable precisely because it spans banking, consumer protection, governance, and wider supervisory enforcement themes. That mixed picture is what makes it useful for cross-border compliance teams.",
          },
        ],
        crossLinks: buildCrossLinks(
          code,
          "CBI",
          "Compare Ireland with the UK benchmark.",
        ),
      };
    case "SFC":
      return {
        eyebrow: "Hong Kong enforcement intelligence",
        introduction:
          "The SFC matters because Hong Kong remains a regional gateway, and SFC public discipline can reveal how conduct, market abuse, and intermediary standards are being enforced in a global financial centre.",
        executiveSummary: [
          "This guide is strongest when used as a **Hong Kong and wider APAC conduct benchmark**, especially for brokers, asset managers, sponsors, and licensed corporations.",
          "It also gives compliance teams a way to compare **market-facing discipline in Hong Kong with UK and EU enforcement tone**, rather than assuming the risk picture is interchangeable across centres.",
        ],
        sections: [
          {
            heading: "Why SFC Matters",
            intro:
              "Hong Kong remains strategically important for firms that serve Asian markets or manage APAC market activity through a recognised international centre.",
            bullets: [
              "Highly relevant for licensed corporations, brokers, asset managers, and market participants with Hong Kong exposure.",
              "Useful where management wants a non-European benchmark for public enforcement discipline.",
              "Particularly strong for teams monitoring sponsor work, intermediary standards, and market misconduct risk.",
            ],
          },
          {
            heading: "How Public Enforcement Appears",
            intro:
              "The SFC publishes through press releases, enforcement pages, and statistics.",
            paragraphs: [
              "That makes it practical to monitor without extraordinary manual effort.",
            ],
            bullets: [
              "Press releases surface current actions quickly.",
              "Enforcement pages provide the broader action trail and framework context.",
              "Statistics help teams read whether current case flow aligns with longer enforcement posture.",
            ],
          },
          {
            heading: "How To Use This Guide",
            intro:
              "SFC is a good candidate for recurring board and committee reporting where APAC exposure is material.",
            bullets: [
              "Use it to benchmark Hong Kong intermediary and market-conduct risk against UK and EU expectations.",
              "Track how sponsor, surveillance, and market-misconduct themes evolve across cycles.",
              "Use it as a regular public source of Hong Kong enforcement news.",
            ],
          },
        ],
        signals: [
          {
            title: "Intermediary Standards",
            detail:
              "SFC actions often give strong signals on the regulator’s expectations for licensed corporations and market intermediaries.",
          },
          {
            title: "Market Misconduct And Disclosure",
            detail:
              "Hong Kong enforcement remains a useful source for market-abuse, disclosure, and trading-conduct signals in APAC.",
          },
          {
            title: "Regional Benchmark Value",
            detail:
              "Where teams lack a strong APAC comparator, the SFC record can stop enforcement monitoring from being entirely UK/EU shaped.",
          },
        ],
        boardQuestions: [
          "If Hong Kong is strategically important, does management see SFC enforcement as core market intelligence or as regional background noise?",
          "Are intermediary and surveillance controls benchmarked against Hong Kong expectations as well as FCA-style expectations?",
          "Could the firm explain its APAC enforcement watchlist without defaulting back to UK or EU examples?",
        ],
        takeaways: [
          "The source estate is clear enough to support ongoing monitoring without disguising its market-specific character.",
          "Use SFC to add genuine geographic breadth to enforcement analysis, not just another UK/EU comparison.",
        ],
        faqs: [
          {
            question: "Why is the SFC guide important for non-Hong-Kong firms?",
            answer:
              "Because Hong Kong remains a major regional financial centre. Firms with APAC capital-markets, broking, or asset-management exposure often need a credible local enforcement benchmark rather than relying only on FCA or EU comparators.",
          },
          {
            question: "What is the strongest use case for the SFC record?",
            answer:
              "Its strongest use case is ongoing monitoring of intermediary standards, market misconduct, and Hong Kong conduct expectations for licensed entities and market participants with APAC exposure.",
          },
        ],
        crossLinks: buildCrossLinks(
          code,
          "SFC",
          "Compare Hong Kong patterns with other regulators.",
        ),
      };
    case "AFM":
      return {
        eyebrow: "Dutch conduct intelligence",
        introduction:
          "The AFM adds a Dutch conduct-supervision lens. The public cases covered here are few, so read them as a partial picture rather than a full Dutch enforcement archive.",
        executiveSummary: [
          "The AFM guide is most valuable as a **targeted Dutch conduct comparator**, not as a comprehensive sanctions database.",
          "Its current sample size is small, so the right use case is **signal detection and market comparison**, not heavy quantitative trend claims.",
        ],
        sections: [
          {
            heading: "Why AFM Still Matters",
            intro:
              "AFM is worth tracking because the Dutch market is important and because a conduct-only lens can reveal issues that broader prudential monitoring underplays.",
            bullets: [
              "Relevant for market participants, intermediaries, and firms with Dutch conduct exposure.",
              "Useful when teams want a conduct comparator separate from prudential supervision.",
              "Valuable even in a smaller sample because the cases are still high-signal.",
            ],
          },
          {
            heading: "How Public Enforcement Appears",
            intro:
              "The AFM publishes fines and other measures as news items on its website, which are the right public starting point, but the cases covered here are a selective slice rather than a full-history archive.",
            paragraphs: [
              "That distinction matters. The guide should help teams interpret what is present, not imply that every Dutch conduct action is already captured.",
            ],
            bullets: [
              "Read the coverage as a partial, selected picture.",
              "Check the AFM news item and attached decision for each case.",
              "Avoid overreading count-based conclusions from the current small sample.",
            ],
          },
          {
            heading: "How To Use This Guide",
            intro:
              "AFM is best used as an additional Dutch conduct signal inside a wider European dashboard.",
            bullets: [
              "Use it to supplement, not replace, larger UK and EU records.",
              "Treat it as a watchlist for notable Dutch conduct developments rather than a statistical baseline.",
              "Combine it with DNB when a Dutch conduct/prudential split matters to the analysis.",
            ],
          },
        ],
        signals: [
          {
            title: "Partial Rather Than Exhaustive",
            detail:
              "The AFM record here is still a limited sample, so its value lies in what it flags, not in pretending it already supports deep historical inference.",
          },
          {
            title: "Conduct Lens For The Netherlands",
            detail:
              "Even a smaller sample is useful because it isolates Dutch conduct issues from prudential supervision.",
          },
          {
            title: "Sample Quality Over Volume",
            detail:
              "The key question is whether the actions captured are high-signal enough to shape monitoring, not whether the count is large.",
          },
        ],
        boardQuestions: [
          "If the Netherlands matters to the firm, is AFM conduct risk visible separately from Dutch prudential risk?",
          "Could management explain the limits of the current AFM coverage without overstating its completeness?",
          "Are Dutch conduct signals being monitored as part of a broader EU watchlist or ignored because the sample is smaller?",
        ],
        takeaways: [
          "AFM is useful, but it should be presented candidly as partial coverage.",
          "The current sample is small, so the guide should inform watchlists more than executive trend claims.",
          "Its main value is a Dutch conduct lens that complements broader EU coverage.",
        ],
        faqs: [
          {
            question: "Why keep AFM live if the sample is small?",
            answer:
              "Because it still adds a meaningful Dutch conduct-supervision perspective. The key is to be explicit that the coverage is partial and selective rather than a full historical archive.",
          },
          {
            question: "How should a compliance team use the current AFM guide?",
            answer:
              "Use it as a watchlist for notable Dutch conduct cases and as a comparator alongside larger regulators. It is better for identifying meaningful signals than for making heavy quantitative claims from a small sample.",
          },
        ],
        crossLinks: buildCrossLinks(
          code,
          "AFM",
          "Compare with the UK enforcement baseline.",
        ),
      };
    case "DNB":
      return {
        eyebrow: "Dutch prudential intelligence",
        introduction:
          "DNB gives the site a Dutch prudential counterpart to AFM’s conduct lens, but the coverage here is still narrow. It is a prudential signal set, not yet a deep Dutch archive.",
        executiveSummary: [
          "DNB is worth tracking because it brings **banking, insurance, governance and anti-money laundering themes** into the Dutch view of enforcement.",
          "At the same time, the current sample is limited, so the guide is best read as **targeted prudential intelligence rather than exhaustive national coverage**.",
        ],
        sections: [
          {
            heading: "Why DNB Matters",
            intro:
              "A Dutch prudential lens matters whenever the Netherlands is part of the firm’s banking, insurance, or group-governance footprint.",
            bullets: [
              "Relevant for prudentially regulated businesses and governance-heavy control reviews.",
              "DNB also enforces the Dutch anti-money laundering law (Wwft), including for banks and payment institutions.",
              "Helpful where conduct-only monitoring would miss bank or stability-oriented supervisory pressure.",
              "Useful as the Dutch counterpart to AFM, not as a substitute for it.",
            ],
          },
          {
            heading: "How Public Enforcement Appears",
            intro:
              "DNB publishes fines and orders as individual notices on its website, grouped by year. The coverage here may not include every notice.",
            paragraphs: [
              "That means the guide should inform judgement and watchlists, not imply a level of completeness the present sample does not support.",
            ],
            bullets: [
              "Treat the current set as a partial sample that includes anti-money laundering cases as well as prudential ones.",
              "Use enforcement pages first and annual reports for supervisory backdrop only.",
              "Expect the monetary story to matter less than the governance and prudential context around the action.",
            ],
          },
          {
            heading: "How To Use This Guide",
            intro:
              "DNB works best when paired with AFM or ECB coverage to show how prudential and conduct issues can diverge across the same operating geography.",
            bullets: [
              "Use DNB to surface Dutch prudential issues that might otherwise disappear inside broader group reporting.",
              "Keep it as a governance and remediation watchlist while the sample remains small.",
              "Do not overclaim trend depth from the present sample.",
            ],
          },
        ],
        signals: [
          {
            title: "Prudential Context Over Volume",
            detail:
              "The current value is in the prudential and governance signal, not in case count or trend depth.",
          },
          {
            title: "Dutch Split Between Conduct And Prudential",
            detail:
              "DNB becomes more useful when read alongside AFM, because the two together show how the Dutch regulatory picture splits across institutions.",
          },
          {
            title: "High-Signal Notable Actions",
            detail:
              "A smaller set of major cases can still be analytically useful if the team focuses on what those cases say about governance and control resilience.",
          },
        ],
        boardQuestions: [
          "If Dutch prudential exposure exists, is DNB treated as a live governance input or just background reading?",
          "Can management separate Dutch prudential signals from Dutch conduct signals when discussing the Netherlands?",
          "Are major DNB-style governance failures incorporated into remediation planning even where the current sample is limited?",
        ],
        takeaways: [
          "DNB adds a valuable prudential lens, but the current guide should be read as partial rather than comprehensive.",
          "Its strength lies in governance and prudential interpretation, not statistical breadth.",
          "Use it with AFM and ECB when Dutch and euro-area supervisory themes need to be read together.",
        ],
        faqs: [
          {
            question: "Why track DNB separately from AFM?",
            answer:
              "Because they reflect different regulatory lenses. AFM is more conduct-focused, while DNB is the prudential and supervisory counterpart. Following both gives a more realistic view of Dutch regulatory pressure.",
          },
          {
            question: "Is the current DNB guide suitable for trend analysis?",
            answer:
              "Only in a limited way. The present sample is better used for prudential watchlist monitoring and qualitative comparison than for broad quantitative conclusions about Dutch enforcement over time.",
          },
        ],
        crossLinks: buildCrossLinks(
          code,
          "DNB",
          "Compare with the FCA baseline.",
        ),
      };
    case "FINMA":
      return {
        eyebrow: "Swiss wealth management supervisory intelligence",
        introduction:
          "Switzerland is a major centre for cross-border wealth management, which makes FINMA relevant for firms monitoring governance, AML standards, and operational resilience beyond Swiss borders. FINMA operates as an integrated supervisor covering banking, insurance, and securities markets under a unified framework, providing a holistic view of financial services regulation that few peers match. The regulator's enforcement approach emphasizes early intervention and reputational discipline over pure monetary penalties, reflecting Switzerland's strategic positioning as a premium financial center. For compliance teams tracking global wealth management risks, AML enforcement patterns, or systemically important bank governance, FINMA's public enforcement trail is a useful comparator.",
        executiveSummary: [
          "**Integrated Supervision:** FINMA oversees banking, insurance, securities, and asset management under a unified regulatory framework. In 2023 it averaged 583 full-time positions, with CHF 142 million operating costs.",
          "**Enforcement Philosophy:** FINMA separates preventive supervision from repressive enforcement, conducting 732 investigations in 2023 with 27 concluded proceedings. No statutory fining power—uses profit disgorgement (CHF 3.9-12.7 million recent cases), activity bans, and license revocation instead.",
          "**AML Priority:** Anti-money laundering represents core enforcement focus, with AML Act revisions in January 2023 imposing stricter beneficial ownership, client data updating, and suspicious activity reporting. A further revision and a federal beneficial ownership register took effect on 1 October 2026. The FATF follow-up report of October 2023 rated Switzerland 'compliant' on 8 and 'largely compliant' on 29 of its 40 Recommendations.",
        ],
        sections: [
          {
            heading: "Why FINMA Matters & Enforcement Approach",
            intro:
              "Switzerland's role in cross-border wealth management and FINMA's integrated supervision make it a useful comparator for UK, Singapore and Luxembourg firms.",
            paragraphs: [
              "**Wealth Management Hub & AML Leadership:** Decisions published in 2024: Banque Audi CHF 3.9M disgorgement + CHF 19M capital surcharge (AML breaches), Mirabaud CHF 12.7M confiscation (prolonged AML/governance violations), Leonteq CHF 9.3M disgorgement (risk management and suitability breaches). Revised AML Act (January 2023): stricter beneficial ownership, client data updating, suspicious activity reporting. FATF follow-up report (October 2023): 8 'compliant', 29 'largely compliant' of 40 Recommendations.",
              "**Enforcement Philosophy & Statistics:** 732 investigations 2023, 27 concluded proceedings; in 2023 the courts upheld FINMA's enforcement rulings in all contested cases. Over the ten years to 2024, banks in Categories 1 and 2 accounted for 20% of FINMA's investigations and proceedings despite being 2% of supervised institutions. FINMA lacks statutory fines; uses profit disgorgement (CHF 3.9-12.7M range), capital surcharges (CHF 19M Banque Audi), activity bans, industry bans (max 5 years), license revocation. Article 31 FINMASA requires FINMA to restore compliance with the law, and most tip-offs are resolved at the investigation stage, before any formal proceedings.",
              "**Post-Credit Suisse Context:** March 2023 resolution: CHF 16B AT1 bond write-down during UBS merger. On 1 October 2025 the Federal Administrative Court held in a partial decision that the write-down lacked a sufficient legal basis. The ruling is not final: FINMA has appealed to the Federal Supreme Court. Berne Financial Services Agreement with UK (entered force January 1, 2026): Swiss wealth managers serve UK high-net-worth clients (>£2M); reciprocal UK access. FINMA-FCA-PRA MoU (September 22, 2025).",
            ],
          },
          {
            heading: "Priorities & Practical Monitoring",
            bullets: [
              "**AML/Sanctions Priority:** Beneficial ownership verification, sanctions screening, correspondent banking due diligence, cash transaction monitoring. Recent cases: Banque Audi (CHF 3.9M + CHF 19M), Mirabaud (CHF 12.7M). Revised AML Act January 2023, with a further revision in force from 1 October 2026. Watch for: real estate, art, precious metals, virtual currency (CHF 1,000 threshold).",
              "**Governance Post-Credit Suisse:** Systemically important banks (UBS, Raiffeisen, ZKB, PostFinance) under heightened scrutiny. Leonteq CHF 9.3M (risk management and suitability breaches). Recovery planning and resolvability matter. Board oversight, independent control functions, effective challenge critical.",
              "**Operational Resilience & Cyber:** FINMA Circular 2023/1 on operational risks sets expectations: incident management, business continuity testing, ICT third-party risk, recovery capabilities.",
              "**Quarterly Monitoring:** finma.ch/en/enforcement, Annual Report (March/April) for strategic priorities. Compare against FCA/BaFin for universal themes (beneficial ownership, operational resilience), jurisdiction-specific (Swiss wealth management model).",
              "**Cross-Border Distribution:** Financial Services Act/Financial Institutions Act (in force 2020): suitability assessments, advice documentation, conflicts disclosure. BFSA UK framework (January 1, 2026): Swiss firms serving UK high-net-worth (>£2M). Watch for: complex structured products, alternative investments, ESG claims, cross-border suitability.",
            ],
          },
        ],
        signals: [
          {
            title: "AML/Sanctions Enforcement & Further Reforms",
            detail:
              "Beneficial ownership verification, sanctions screening, correspondent banking due diligence central to enforcement. Banque Audi CHF 3.9M disgorgement + CHF 19M capital surcharge, Mirabaud CHF 12.7M confiscation (prolonged AML violations). Revised AML Act (January 2023): stricter due diligence, client data updating, suspicious activity reporting. FATF follow-up report (October 2023): 37 of 40 'compliant' or 'largely compliant'. Watch for: real estate, art, precious metals, virtual currency (CHF 1,000 threshold), professional enablers (lawyers, notaries, trust companies).",
          },
          {
            title: "Post-Credit Suisse Governance & Systemic Bank Scrutiny",
            detail:
              "Banks in Categories 1 and 2 accounted for 20% of FINMA investigations and proceedings over the ten years to 2024, despite being 2% of supervised institutions. Leonteq CHF 9.3M (risk management and suitability breaches). March 2023 Credit Suisse resolution: CHF 16B AT1 write-down; the Federal Administrative Court ruled in October 2025 that it lacked a sufficient legal basis, and the ruling is under appeal. Watch for: board oversight inadequacy, non-independent directors, insufficient management challenge, recovery planning gaps, resolvability failures.",
          },
          {
            title: "Cross-Border Distribution & Operational Resilience",
            detail:
              "Financial Services/Institutions Act (2020): suitability, advice documentation, conflicts disclosure. BFSA with UK (January 1, 2026): Swiss firms serve UK high-net-worth (>£2M). FINMA Circular 2023/1: operational resilience, cybersecurity, business continuity, ICT third-party risk, incident management, testing protocols. Watch for: complex structured products, alternative investments, ESG claims, cross-border suitability, delayed incident reporting, inadequate cyber controls, insufficient business continuity testing, cloud/third-party gaps.",
          },
        ],
        boardQuestions: [
          "Does beneficial ownership verification meet FINMA standards (25% UBO threshold, enhanced due diligence, defined client data updating intervals)? Gaps in sanctions screening or correspondent banking due diligence?",
          "Post-Credit Suisse: Does board effectively challenge management on risk appetite/control effectiveness? Are control functions (risk, compliance, audit) genuinely independent with direct board reporting?",
          "For cross-border wealth management: Adequate processes for CRS/FATCA, cross-border reporting, source of wealth verification? BFSA UK market access (January 1, 2026)—controls aligned with FINMA?",
          "Can firm demonstrate operational resilience per FINMA Circular 2023/1—cyber incident response, business continuity testing, third-party risk management, critical function continuity after severe disruption?",
        ],
        takeaways: [
          "Wealth Comparator: Switzerland's cross-border wealth business makes FINMA relevant to UK, Singapore and Luxembourg firms—monitor quarterly",
          "AML Focus: Beneficial ownership, sanctions and correspondent banking are useful benchmarks for global programmes",
          "Governance Intensified: Post-Credit Suisse, board oversight, independent challenge, effective controls are priorities—expect similar themes across major regulators",
          "Operational Resilience Priority: FINMA's 2025-2028 strategic goals cover resilience, including cyber and outsourcing risk",
        ],
        faqs: [
          {
            question:
              "Why monitor FINMA if my firm isn't licensed in Switzerland?",
            answer:
              "Switzerland's large cross-border wealth business makes its client protection, AML and governance cases useful comparators. Direct relevance: correspondent banking with Swiss banks, third-party Swiss service providers, clients with Swiss accounts/beneficial ownership, UK BFSA operations (effective January 1, 2026). Benchmark value: integrated supervision (banking + insurance + securities) demonstrates prudential/conduct risk intersection at diversified financial groups.",
          },
          {
            question: "How does FINMA compare to FCA and BaFin?",
            answer:
              "**FINMA vs FCA:** More early intervention/non-public measures; FCA publishes detailed Final Notices. FINMA lacks statutory fines (disgorgement, activity bans, capital surcharges); FCA imposes monetary penalties. FINMA deeper wealth management focus; FCA broader retail lens. Both principles-based. **FINMA vs BaFin:** Both integrated supervisors, but BaFin has fining powers while FINMA relies on administrative measures.",
          },
          {
            question: "What's the best way to access FINMA enforcement data?",
            answer:
              "Three channels: (1) **Case report database (finma.ch/en/documentation/enforcement-reporting):** anonymised case summaries, filterable by topic, category and year; some final rulings are published with names. (2) **Annual Report (March/April):** 732 investigations, 27 proceedings 2023, strategic priorities, thematic analysis. (3) **Press Releases (finma.ch/en/news):** High-profile cases with institution names, penalty details (Banque Audi CHF 3.9M + CHF 19M, Mirabaud CHF 12.7M). Effective coverage: quarterly database checks + annual report review (March/April).",
          },
        ],
        crossLinks: buildCrossLinks(
          "FINMA",
          "Swiss Financial Market Supervisory Authority",
          "Compare FINMA's integrated supervision model and wealth management enforcement patterns with the UK baseline.",
        ),
      };
    case "MAS":
      return {
        eyebrow: "Singapore's single financial regulator",
        introduction:
          "The Monetary Authority of Singapore (MAS) is both the central bank and the regulator for banks, insurers, securities firms and payment firms. One regulator therefore sees the whole group, which makes its cases useful for any firm with a Singapore entity.",
        executiveSummary: [
          "**The largest recent action came in July 2025.** MAS imposed penalties totalling S$27.45 million on nine financial institutions for anti-money laundering breaches. All nine had links to people of interest in the major money laundering case of August 2023.",
          "**The same weaknesses came up again and again.** MAS found all nine fell short on checking where customers' wealth came from, eight on reviewing flagged transactions and five on rating customer risk.",
          "**Fines are only part of the picture.** Between July 2023 and December 2024 MAS opened 163 cases and secured 33 criminal convictions, alongside S$7.16 million in civil penalties.",
        ],
        sections: [
          {
            heading: "The July 2025 penalties on nine institutions",
            intro:
              "MAS announced the outcome on 4 July 2025, after reviewing institutions connected to the August 2023 case.",
            bullets: [
              "Credit Suisse, Singapore Branch: S$5.8 million. This also covers breaches on certain US customer accounts between 2017 and 2023.",
              "United Overseas Bank: S$5.6 million.",
              "UBS AG, Singapore Branch: S$3 million.",
              "UOB Kay Hian: S$2.85 million.",
              "Citibank's two Singapore entities: S$2.6 million.",
              "Bank Julius Baer, Singapore Branch: S$2.4 million.",
              "Blue Ocean Invest: S$2.4 million.",
              "Trident Trust Company (Singapore): S$1.8 million.",
              "LGT Bank (Singapore): S$1 million.",
            ],
            paragraphs: [
              "Individuals were held to account too. MAS issued four prohibition orders of three to six years, all concerning Blue Ocean Invest, and publicly reprimanded five people at Trident Trust and United Overseas Bank.",
              "Our own record does not yet hold these nine penalties, so they are missing from the chart and table on this page. [Read the MAS announcement](https://www.mas.gov.sg/regulation/enforcement/enforcement-actions/2025/mas-takes-regulatory-actions-against-9-financial-institutions-for-aml-related-breaches).",
            ],
          },
          {
            heading: "Other cases and the wider numbers",
            paragraphs: [
              "Two earlier bank and fund manager cases show different failures. Swiss-Asia paid S$2.5 million after its anti-money laundering controls did not grow with its business. JPMorgan paid S$2.4 million because it failed to prevent or detect misconduct by its relationship managers.",
              "The latest MAS enforcement report covers July 2023 to December 2024. The 163 cases opened included 58 on market misconduct, 19 on unlicensed activity and 16 on money laundering controls. [Read the MAS enforcement report](https://www.mas.gov.sg/publications/monographs-or-information-paper/2025/mas-enforcement-report-2023-2024).",
            ],
          },
        ],
        signals: [
          {
            title: "Source of wealth",
            detail:
              "MAS found this weakness at all nine institutions in July 2025. Look for files where wealth was described but never backed up with evidence.",
          },
          {
            title: "Flagged transactions",
            detail:
              "Eight of the nine did not properly review transactions their own systems had flagged. An alert that is closed without a reason is a finding waiting to happen.",
          },
          {
            title: "What happens after a suspicious transaction report",
            detail:
              "MAS criticised two institutions for weak follow-up once a report had been made. Filing the report is the start of the work, not the end.",
          },
        ],
        boardQuestions: [
          "For our highest-risk customers in Singapore, can we show evidence of where their wealth came from?",
          "Who checks that flagged transactions are reviewed properly, and what did the last check find?",
          "After we file a suspicious transaction report, who decides what happens to the customer?",
          "Have our controls grown at the same pace as our customers and transactions?",
        ],
        takeaways: [
          "Test source of wealth evidence first, because it failed at every institution in the July 2025 action.",
          "Check how alerts are closed as well as how many are open.",
          "Expect MAS to act against individuals as well as firms.",
        ],
        faqs: [
          {
            question: "What was the largest recent MAS enforcement action?",
            answer:
              "On 4 July 2025 MAS imposed penalties totalling S$27.45 million on nine financial institutions for anti-money laundering breaches. The largest single penalty was S$5.8 million, on Credit Suisse's Singapore branch.",
          },
          {
            question: "How is MAS different from the FCA?",
            answer:
              "MAS is the central bank and the regulator for every part of the financial sector in Singapore. In the UK that work is split between the Bank of England, the Prudential Regulation Authority and the FCA.",
          },
          {
            question: "Where does MAS publish its enforcement actions?",
            answer:
              "On its website at mas.gov.sg, under Regulation and then Enforcement. It also publishes a regular enforcement report with case numbers and priorities.",
          },
        ],
        crossLinks: buildCrossLinks(
          "MAS",
          "Monetary Authority of Singapore",
          "Compare MAS with the UK approach.",
        ),
        sourceLinks: [
          { label: "MAS: action against nine institutions, 4 July 2025", url: "https://www.mas.gov.sg/regulation/enforcement/enforcement-actions/2025/mas-takes-regulatory-actions-against-9-financial-institutions-for-aml-related-breaches", description: "Every penalty, the failures found and the action against individuals" },
          { label: "MAS Enforcement Report 2023/2024", url: "https://www.mas.gov.sg/publications/monographs-or-information-paper/2025/mas-enforcement-report-2023-2024", description: "Case numbers and priorities, July 2023 to December 2024" },
          { label: "MAS enforcement actions", url: "https://www.mas.gov.sg/regulation/enforcement/enforcement-actions", description: "The regulator's own list of cases" },
        ],
      };
    case "ASIC":
      return {
        eyebrow: "Australian securities and corporate enforcement intelligence",
        introduction:
          "Australia had A$4.7T in superannuation assets at 30 September 2026, and ASIC is essential reading for consumer protection, greenwashing and governance trends. Integrated regulator covering corporate, financial services, markets, consumer credit. 2025-26: 260 formal investigations commenced. Major consumer cases: NAB and AFSH $15.5M (2025, 345 hardship applications), Westpac $26M (2026, late hardship responses). Reportable situations in 2023-24: 12,298 reports and $92.1M compensation to 494K customers. Greenwashing: Vanguard $12.9M penalty (a record when imposed in 2024), 47 interventions in 15 months to June 2024, and Federal Court penalties against Mercer, Vanguard and Active Super. DDO regime (88 interim stop orders to September 2024), mandatory climate reporting phased in from 2025.",
        executiveSummary: [
          "**Scale:** A$4.7T superannuation (September 2026). Integrated mandate: corporate, financial services, markets, consumer credit",
          "**2025-26:** 260 formal investigations commenced, 32 civil proceedings, $830M in civil penalties imposed",
          "**Consumer Protection:** NAB and AFSH $15.5M (345 hardship applications), Westpac $26M (2026). Reportable situations in 2023-24: 12,298 reports, 79% customer impact, $92.1M compensation",
          "**Greenwashing:** Vanguard $12.9M (2024), 47 interventions (15 months to June 2024), Federal Court penalties against Mercer, Vanguard and Active Super. Mandatory climate reporting phased in from 2025",
        ],
        sections: [
          {
            heading: "Why ASIC Matters & Recent Enforcement Priorities",
            intro:
              "Australia's A$4.7T superannuation sector (September 2026) and ASIC's consumer protection work make it relevant beyond the region.",
            paragraphs: [
              "**Superannuation Sector & Consumer Protection Leadership:** Cbus $23.5M penalty (exceeding trustee revenue) for death benefits failures affecting 7,000+ members signals ASIC's zero-tolerance for operational execution gaps in retirement sector. Key frameworks include Design & Distribution Obligations (88 interim stop orders to September 2024, American Express $8M penalty), reportable situations regime (12,298 reports, $92.1M compensation to 494K customers), greenwashing enforcement (Vanguard $12.9M record, 47 interventions).",
              "**Recent Intensity & Major Cases:** 260 formal investigations commenced in 2025-26, NAB and AFSH $15.5M (2025, 345 hardship applications), Westpac $26M (2026, late hardship responses). Priorities: financial hardship under cost-of-living pressure, greenwashing (mandatory climate disclosures 2025), superannuation accountability, technology/operational resilience, market integrity (insider trading prosecutions: Duncan Stewart $65K profit conviction, Gabriel Govinda 2.5 years imprisonment for manipulation).",
              "**Cross-Border Relevance:** ASIC-FCA fintech cooperation (world's first, March 2016), IOSCO membership (130+ jurisdictions), EU benchmarks equivalence. Asset managers with Australian funds, UK/EU firms with subsidiaries, cross-listed companies (ASX + LSE/Euronext) face direct ASIC jurisdiction.",
            ],
          },
          {
            heading: "Practical Monitoring & Compliance Integration",
            bullets: [
              "**Quarterly Enforcement Review:** Monitor ASIC's enforcement outcomes pages for civil penalties and criminal prosecutions. Review the six-monthly enforcement reports (usually February and August) for statistics and trends. Track media releases (MR series) for significant cases and annual priorities (November).",
              "**Consumer Protection Benchmarking:** Compare the NAB ($15.5M, 345 applications) and Westpac ($26M) hardship failures against FCA Consumer Duty obligations. Reportable situations data (12,298 reports, 79% customer impact) reveals systemic harm—use as proactive monitoring benchmark.",
              "**Greenwashing Risk Assessment:** Vanguard $12.9M establishes high substantiation bar. ASIC scrutinizing exclusionary screens, ESG ratings disclosure, sustainability claims evidence. Prepare for mandatory climate reporting, phased in from 2025, with scope 3 emissions from an entity's second year.",
              "**Superannuation Lessons for Pension Sector:** Cbus penalty (exceeding revenue) demonstrates financially material sanctions when operational execution fails. UK pension providers, EU IORPs: monitor claims processing timelines, member services metrics, third-party administrator oversight.",
              "**Escalation Triggers:** Consumer protection metrics trending negative, sustainability claims lacking substantiation, product governance inadequate (DDO standards), reportable situations not escalated, corporate governance weaknesses (directors' duties elevated to enduring priority).",
            ],
          },
        ],
        signals: [
          {
            title: "Consumer Protection Under Cost-of-Living Pressure",
            detail:
              "NAB $15.5M (345 ignored hardship applications), Westpac $26M (late hardship responses), reportable situations $92.1M compensation to 494K customers signal ASIC prioritizing vulnerable customer protection. Watch for: hardship processing delays, inadequate vulnerable customer identification, unfair contract terms exploiting stress. ASIC expects proactive harm prevention, not reactive remediation after supervisory intervention—parallels FCA Consumer Duty foreseeable harm obligations.",
          },
          {
            title: "Greenwashing Enforcement & Mandatory Climate Disclosures",
            detail:
              "Vanguard $12.9M penalty (2024), 47 interventions (15 months to June 2024), Federal Court penalties against Mercer, Vanguard and Active Super. Mandatory climate reporting (AASB S2, based on ISSB standards) is phased in from 2025 for large entities, with scope 3 emissions from the second year. ASIC targeting managed funds, superannuation, green bonds across mining, metals, energy. Watch for: ESG ratings misrepresentation, exclusionary screen inaccuracies, sustainability claim substantiation failures, climate disclosure completeness/accuracy reviews.",
          },
          {
            title: "Superannuation Accountability & Product Governance",
            detail:
              "Cbus $23.5M (exceeding trustee revenue) for death benefits failures affecting 7,000+ members elevates superannuation (A$4.7T) to enforcement priority. DDO regime: 88 interim stop orders to September 2024, American Express $8M penalty for failing to review card target markets despite high cancellation rates. Watch for: death benefit/insurance claims timeline breaches, member communication failures, target market definitions too broad, distribution reaching consumers outside target market. ASIC expects operational excellence matching sector importance—governance frameworks insufficient without demonstrable execution.",
          },
        ],
        boardQuestions: [
          "Do our hardship application processes meet 21-day response timeframes (NAB $15.5M for 345 failures)? Are vulnerable customer protections operationalized with second-line monitoring?",
          "How robust is ESG claim substantiation given Vanguard $12.9M greenwashing penalty? Are we prepared for mandatory climate disclosures 2025 (Scope 1-3 emissions, transition planning)?",
          "For retirement products: Are death benefit/insurance claims timelines monitored with escalation protocols (Cbus $23.5M affecting 7,000+ members)? Do committees see member services metrics?",
          "Are target market definitions specific enough, and do we detect distribution outside target market (DDO: 88 interim stop orders to September 2024, American Express $8M penalty)?",
        ],
        takeaways: [
          "Consumer Protection Innovator: DDO regime, reportable situations (12,298 reports, $92.1M compensation), hardship obligations—useful comparisons for FCA Consumer Duty work",
          "Greenwashing Leadership: Vanguard $12.9M, 47 interventions, mandatory climate reporting from 2025 keep sustainability claims under scrutiny",
          "Superannuation Accountability: Cbus $23.5M (exceeding revenue) shows willingness for financially material pension sector sanctions—supervisory focus shifting from governance design to operational execution delivery",
          "Integrated Supervision: Corporate + markets + financial services + credit mandate shows how risk can compound across domains—relevant for universal banks navigating multi-domain expectations",
        ],
        faqs: [
          {
            question:
              "Why monitor ASIC if my firm doesn't operate in Australia?",
            answer:
              "ASIC's consumer protection frameworks offer useful comparisons: DDO product governance, reportable situations (12,298 reports, 79% customer impact), greenwashing enforcement (Vanguard $12.9M). Australia's A$4.7T superannuation sector creates retirement savings precedents. Direct relevance: UK/EU firms with Australian subsidiaries face ASIC jurisdiction; cross-listed companies (ASX + LSE/Euronext) have dual obligations; asset managers with Australian funds need ASIC licensing; IOSCO cooperation (130+ jurisdictions) enables cross-border information sharing.",
          },
          {
            question: "How does ASIC compare to UK FCA and US SEC?",
            answer:
              "**ASIC vs FCA:** ASIC broader mandate (corporate + financial services + consumer credit) vs FCA conduct focus (PRA handles prudential). ASIC has a large superannuation workload (A$4.7T sector). FCA product governance rules (PROD) predate Australia's DDO, which began in October 2021. **ASIC vs SEC:** ASIC includes superannuation, general insurance vs SEC's securities/public company focus. ASIC's reportable situations regime requires licensees to report significant breaches to it (12,298 reports in 2023-24).",
          },
          {
            question:
              "What's the best way to access ASIC enforcement information?",
            answer:
              "Three primary channels: (1) **Enforcement outcomes pages:** Half-yearly summaries of outcomes—best for a periodic review. (2) **Six-monthly enforcement reports (usually February and August):** Statistics (260 formal investigations and 32 civil proceedings in the 2025-26 year, per the annual report), case examples, thematic analysis—best for priorities and trends. (3) **Media Releases (MR series):** Individual case announcements (NAB $15.5M, Vanguard $12.9M), annual priorities (November)—subscribe for real-time notifications. Effective coverage: quarterly Enforcement Outcomes review + biannual REP analysis + media release subscription.",
          },
        ],
        crossLinks: buildCrossLinks(
          "ASIC",
          "Australian Securities and Investments Commission",
          "Compare ASIC's consumer protection innovation, greenwashing enforcement leadership, and superannuation supervision with the UK baseline.",
        ),
      };
    case "OCC":
      return {
        eyebrow: "US national bank supervisory intelligence",
        introduction:
          "At 30 September 2025 the OCC supervised 961 national banks and federal savings associations, plus 49 federal branches and agencies of foreign banks, holding $16.7 trillion (67% of all US bank assets). The largest single OCC penalty on our record is $750M on Bank of America in October 2026, over BSA/AML. The major 2024 cases were led by TD Bank, with a $450M OCC penalty within about $3.1B in total: 92% of transaction volume went unmonitored from January 2018 to April 2024, three laundering networks moved more than $670M through the bank, and it was the first time a national bank pleaded guilty to conspiring to launder money. The OCC also capped the bank's growth. Other major cases: JPMorgan Chase $250M (trade surveillance), Citibank $75M (remediation failures), City National Bank $65M (risk management). Recurring themes: BSA/AML, cybersecurity and fraud, third-party arrangements and commercial property.",
        executiveSummary: [
          "**Scope:** 961 banks and 49 foreign bank branches and agencies, $16.7T assets (67% of all US bank assets) at September 2025. Tiered: Large/Global ($500B+), Regional/Midsize ($30-500B), Community (<$30B)",
          "**Major Cases:** Bank of America $750M (October 2026, BSA/AML, the largest single OCC penalty on our record), TD Bank $450M OCC in 2024 (about $3.1B total), JPMorgan $250M, Citibank $75M, City National $65M",
          "**BSA/AML:** TD Bank: 92% of transaction volume unmonitored from January 2018 to April 2024 (about $18.3T of activity), more than $670M moved by laundering networks, first guilty plea by a national bank to conspiring to launder money, US$434B asset cap on its US banks",
          "**Operational Risk:** Cyber threats and fraud, third-party deposit arrangements (July 2024 joint statement), commercial property (office vacancy 13.5% at end 2023, per the OCC)",
        ],
        sections: [
          {
            heading: "Why OCC Matters Internationally",
            intro:
              "OCC's $16.7T of supervised assets (September 2025), Basel Committee role, and enforcement precedents (the TD Bank BSA case) make it essential monitoring for UK/EU banks with US operations or benchmarking against US regulatory standards.",
            paragraphs: [
              "**Global Reach:** OCC supervises 49 federal branches of foreign banks, creating direct touchpoints for UK/EU institutions. TD Bank paid about $3.1B in total, including a record FinCEN penalty for a depository institution, pleaded guilty and accepted a US$434B asset cap on its US banks.",
              "**Basel III Leadership:** OCC serves on Basel Committee alongside Federal Reserve, FDIC. In March 2026 US agencies replaced the July 2023 'Basel III Endgame' proposal with a new one. The Risk Governance Framework (formal risk appetite, capital/liquidity buffers, board oversight) influences UK/EU enterprise risk management approaches.",
            ],
            bullets: [
              "UK/EU banks with US federal branches: Direct OCC supervision for BSA/AML, operational resilience, third-party risk—the TD Bank case demonstrates enforcement severity",
              "Basel III monitoring: OCC implementation guidance previews international capital standards affecting globally active banks",
              "Correspondent banking: US correspondents under OCC face heightened scrutiny—ensure counterparty AML adequacy",
              "Fintech partnerships: the July 2024 joint statement on third-party deposit arrangements applies to bank-fintech models",
            ],
          },
          {
            heading: "Key Enforcement Priorities",
            intro:
              "Intensified focus on BSA/AML, operational risk, CRE, third-party relationships.",
            paragraphs: [
              "**BSA/AML:** TD Bank, about $3.1B total ($450M OCC): 92% of transaction volume unmonitored from January 2018 to April 2024 (about $18.3T of activity), more than $670M moved by laundering networks, guilty plea, US$434B asset cap. The Fall 2024 Semiannual Risk Perspective highlighted data governance gaps, transaction exclusions increasing SAR noncompliance. Message: systemic AML failures trigger criminal referrals, asset caps, growth restrictions.",
              "**Operational Risk:** The Fall 2026 Semiannual Risk Perspective says advanced AI (which it calls Super Intelligence) used by threat actors amplifies cyber and fraud concerns. JPMorgan $250M trade surveillance deficiency demonstrates expectations for technology controls, automated monitoring accuracy.",
              "**Third-Party Fintech Risk:** A July 2024 joint statement (OCC Bulletin 2024-20) says using third parties does not diminish a bank's responsibility to comply with the law. Risks include operational, compliance, liquidity, concentration and deposit insurance misrepresentation. It points to due diligence, ongoing monitoring and contingency planning.",
              "**Commercial Property:** The Spring 2024 Semiannual Risk Perspective put office vacancy at 13.5% at end 2023 and the national average office price about 13% below its late 2021 peak. The Fall 2026 edition expects markets to keep stabilising, with vacancy still elevated in office and multifamily.",
            ],
            bullets: [
              "Review BSA/AML monitoring exclusions regularly: TD Bank left 92% of transaction volume unmonitored",
              "Cyber controls: multifactor authentication, hardened configurations, timely patching and segregated backups",
              "Bank-fintech partnerships: enhanced due diligence, cannot outsource accountability despite innovation goals",
              "Commercial property screening criteria: construction loans at 100% of total risk-based capital, or total CRE at 300% with 50% or more growth over 36 months",
              "Governance failures: Citibank $75M for remediation slippage, City National $65M for risk management and internal control failings",
            ],
          },
          {
            heading: "Supervisory Structure & International Coordination",
            intro:
              "Tiered supervision (Large/Global $500B+, Regional/Midsize $30-500B, Community <$30B), Basel Committee role, and supervision of 49 foreign bank federal branches create international touchpoints.",
            paragraphs: [
              "**Risk-Based Approach:** Banks generally receive a full-scope on-site examination every 12 months, extendable to 18 months for eligible community banks with up to $6B in assets. Heightened risk governance standards apply from $50B in assets; in December 2025 the OCC proposed raising this to $700B. The 2024 Semiannual Risk Perspectives covered credit (including commercial property), market, operational and compliance risks.",
              "**Basel III & Cross-Border Coordination:** OCC serves on Basel Committee with Federal Reserve, FDIC. A March 2026 proposal replaced the July 2023 'Basel III Endgame' proposal. OCC supervises 49 federal branches and agencies of foreign banks.",
            ],
          },
          {
            heading: "How to Use OCC Intelligence",
            bullets: [
              "**Quarterly Enforcement Review:** Monitor apps.occ.gov/EASearch (updated January 2025 with subject search since 2012) and monthly press releases.",
              "**Semiannual Risk Perspective:** The latest edition (Fall 2026, published November 2026) covers credit, market, operational and compliance risks. Use as 6-month forward indicator for control investments, board reporting.",
              "**BSA/AML Benchmarking:** Test the lessons of TD Bank: monitoring coverage with justified exclusions, SAR processes with human oversight, quarterly OFAC testing, board metrics on coverage/SAR filings/alerts.",
              "**Third-Party Risk (July 2024 joint statement):** Due diligence (financial condition, compliance), contract terms (roles, performance, audit rights), ongoing monitoring (metrics, complaints), contingency planning (service transition).",
              "**CRE Concentration:** Screening criteria are construction loans at 100% of total risk-based capital, or total CRE at 300% with 50% or more growth over 36 months. Stress test property declines, tenant defaults, refinancing challenges.",
              "**Escalation Triggers:** BSA/AML exclusions without risk assessment; weak cyber controls; fintech partnerships lacking due diligence; CRE office concentration; remediation slippage (Citibank $75M).",
            ],
          },
        ],
        signals: [
          {
            title: "BSA/AML Systemic Failures",
            detail:
              "TD Bank, about $3.1B total (OCC $450M): 92% of transaction volume unmonitored from January 2018 to April 2024, more than $670M moved by laundering networks, guilty plea, US$434B asset cap. Demonstrates criminal referrals, growth restrictions when AML failures systemic. OCC Semiannual Risk Perspective: data governance gaps, transaction exclusions increase SAR noncompliance. Watch: incomplete monitoring coverage, SAR process inadequacies, OFAC screening gaps, board oversight failures.",
          },
          {
            title: "Cybersecurity and Fraud",
            detail:
              "Cyber threats and fraud remain concerns in the 2026 Semiannual Risk Perspectives. Controls to check: access management, identity verification, multifactor authentication and patching. Watch: inadequate cyber controls, delayed incident response, insufficient backup testing, fraud monitoring gaps. Relevant for UK/EU: previews DORA, FCA operational resilience enforcement.",
          },
          {
            title: "Third-Party Bank-Fintech Arrangements Scrutiny",
            detail:
              "The July 2024 joint statement (Bulletin 2024-20) restates existing expectations for deposit products offered through third parties. Elevated risks: operational (technology failures), compliance (deposit insurance misrepresentation), strategic (reputational), liquidity (volatility), concentration (single-channel). Watch: inadequate vendor due diligence, insufficient ongoing monitoring, lack of contingency plans, FDIC coverage confusion.",
          },
          {
            title: "CRE Stress—Office/Multifamily Concentrations",
            detail:
              "Office vacancy reached 13.5% at end 2023 (Spring 2024 Semiannual Risk Perspective) and remained elevated in office and multifamily in Fall 2026. Watch: concentrations near the screening criteria (100% of capital for construction; 300% for total CRE with 50% growth over 36 months), stress testing property declines/defaults/refinancing challenges, appraisal quality, loan workouts. Relevant for UK/EU with US CRE or European office portfolios facing remote work pressures.",
          },
        ],
        boardQuestions: [
          "Does BSA/AML monitoring cover 100% in-scope transactions (TD Bank left 92% of transaction volume unmonitored) with documented risk rationale for exclusions? Do SAR processes include investigation, escalation, senior review beyond automated alerts? Does board receive quarterly metrics on coverage, SAR volumes, OFAC alerts?",
          "For US operations/correspondent banking: Are cyber controls adequate (access management, multifactor authentication, patching, backups)? Is operational resilience testing validating critical function continuity under severe scenarios?",
          "For fintech partnerships/BaaS: Does third-party risk framework reflect the OCC's third-party guidance and the July 2024 joint statement (due diligence, contract terms, ongoing monitoring, contingency planning)? Are elevated risks addressed: deposit insurance misrepresentation, consumer confusion, liquidity/concentration from single-channel dependency?",
          "For CRE exposures: Are concentrations approaching thresholds (100% capital construction, 300% total CRE)? Does stress testing model office value declines, tenant defaults and refinancing challenges? Are loan workout capabilities adequate—staffing, appraisals, collateral monitoring?",
        ],
        takeaways: [
          "OCC as US Benchmark: $16.7T assets (September 2025), Basel Committee membership and the TD Bank BSA case shape global expectations—monitor quarterly for US regulatory direction",
          "BSA/AML: TD Bank's guilty plea and asset cap show systemic AML failures trigger criminal referrals, growth restrictions, multi-billion penalties when laundering occurs",
          "Operational Risk: Cyber threats, fraud and bank-fintech arrangements remain in focus—relevant for UK/EU as DORA, FCA operational resilience intensify",
          "Commercial Property: The OCC still reports elevated office and multifamily vacancy (Fall 2026), so test office concentrations and refinancing risk",
        ],
        faqs: [
          {
            question:
              "Why monitor OCC if my firm doesn't have US national bank charter?",
            answer:
              "**Scale:** OCC-supervised institutions held $16.7T of assets at September 2025, 67% of all US bank assets. **Basel III:** OCC serves on the Basel Committee; a March 2026 proposal replaced the July 2023 'Basel III Endgame' proposal. **Cross-Border:** UK/EU banks with US federal branches (49 supervised) face direct OCC oversight. **Enforcement Precedents:** The TD Bank case (about $3.1B in total) shows how severe US BSA enforcement can be. **Correspondent Banking:** International banks using US correspondents must ensure counterparty AML adequacy. **Forward View:** Semiannual Risk Perspectives set out the risks the OCC is watching.",
          },
          {
            question:
              "How does OCC compare to UK PRA and EU ECB Banking Supervision?",
            answer:
              "**OCC vs PRA:** OCC combines prudential + conduct (BSA/AML, consumer protection); PRA focuses prudential (FCA handles conduct). OCC: 1,010 institutions, $16.7T (September 2025); PRA: UK deposit-takers, insurers and major investment firms. OCC charters national banks; PRA authorises firms. Both risk-based with tiers (OCC: Large/Global, Regional, Community; PRA: Cat 1-4). **OCC vs ECB:** ECB directly supervises significant institutions (112 from January 2026); OCC all national banks regardless of size. ECB uses Joint Supervisory Teams; OCC dedicated exam teams (large) or periodic exams. ECB priorities centre on financial and operational resilience; OCC themes include BSA/AML, commercial property, cybersecurity and third-party risk. **Geography:** OCC covers US federal banks; PRA covers UK; ECB covers 21 Euro Area countries.",
          },
          {
            question:
              "What's the best way to access OCC enforcement and regulatory guidance?",
            answer:
              "**Primary channels:** (1) **Enforcement Actions Database** (apps.occ.gov/EASearch): Searchable archive, updated January 2025 with subject search since 2012. Monthly press releases. (2) **Semiannual Risk Perspective** (Spring/Fall): Top risks to federal banking. The latest is Fall 2026, published November 2026. Best for 6-12 month forward priorities. (3) **Comptroller's Handbook**: Supervisory guidance on Corporate/Risk Governance, BSA/AML, Cybersecurity, Fair Lending. (4) **OCC Bulletins**: Policy updates (for example Bulletin 2024-20 on third-party deposit arrangements). Subscribe for notifications. (5) **Annual Report**: Statistics (961 banks and 49 foreign branches and agencies, $16.7T assets at September 2025), strategic priorities. **Effective monitoring:** Quarterly enforcement + biannual Risk Perspective + annual report + Bulletin subscription.",
          },
        ],
        crossLinks: buildCrossLinks(
          "OCC",
          "Office of the Comptroller of the Currency",
          "Compare OCC's US national bank supervision, BSA/AML enforcement intensity, and operational risk priorities with the UK baseline.",
        ),
      };
    case "HKMA":
      return {
        eyebrow: "Hong Kong Asian financial hub intelligence",
        introduction:
          "Hong Kong ranks third globally in the Global Financial Centres Index (GFCI 40, September 2026) with about HK$30.6 trillion in banking assets (end-2025). The regulator combines monetary policy (US dollar peg) with banking supervision of 176 authorized institutions including 8 virtual banks. 2024 enforcement concentrated on AML/CFT continuous monitoring (HK$27M+ penalties: DBS HK$10M, Hua Nan HK$9M, China CITIC HK$4M, Fubon HK$4M), alongside stablecoin licensing (effective August 2025), AI governance, and Greater Bay Area financial connectivity.",
        executiveSummary: [
          "**Asian Financial Hub:** Third globally in GFCI 40, first in Asia-Pacific. HK$30.6T banking assets and 176 institutions (149 licensed banks, including 8 virtual banks) at end-2025, HK$42.2T assets under management",
          "**AML/CFT Enforcement:** HK$27M+ penalties 2024 targeting continuous monitoring failures spanning 2012-2022—transaction monitoring errors, weak due diligence and record keeping",
          "**Innovation Leadership:** Stablecoin licensing August 2025 (HK$25M capital, reserve assets at par value). Eight virtual banks: HK$37.5B customer deposits (up 23%) and 2.2M depositors at end-2023. GenAI Sandbox, AI board accountability",
          "**Greater Bay Area Gateway:** Wealth Management Connect quota RMB 3M, Bond/Stock Connect expansion. GBA: about 87M people, GDP over US$2 trillion—Hong Kong 'super connector' to Mainland China market",
        ],
        sections: [
          {
            heading: "Why HKMA Matters: Asia-Pacific Gateway",
            intro:
              "HKMA's relevance extends beyond Hong Kong through three dimensions: London-Hong Kong financial centre rivalry (#2 and #3 in GFCI 40), Greater Bay Area integration creating China market access, and regulatory innovation in virtual banking, stablecoins, AI governance.",
            paragraphs: [
              "**Hong Kong-London Competition:** GFCI 40 (September 2026) positions Hong Kong third (756 points), behind New York and London. Over 70 of world's largest 100 banks operate in Hong Kong. HKMA regulatory standards directly impact UK banks' Hong Kong subsidiaries, wealth management operations, capital markets activities. Hong Kong managed HK$42.2T in assets at end-2025 (20% growth), competing with London, Singapore, Switzerland for Asian UHNW wealth.",
              "**Greater Bay Area—China Access:** GBA: about 87M people and GDP over US$2 trillion across 11 cities. Wealth Management Connect quota increased to RMB 3M (February 2024), scheme expanded to securities firms. Bond Connect expanded to fund companies, insurance companies, wealth managers. Stock Connect added 91 ETFs (July 2024). Provides UK/EU asset managers structured access to Mainland China's wealth management market while maintaining international AML/CFT controls.",
              "**Regulatory Innovation:** (1) Virtual banking—8 licensed digital banks had 2.2M depositors and HK$37.5B deposits (up 23%) at end-2023; none was profitable by then. (2) Stablecoin licensing (August 2025)—HK$25M capital, reserve assets at least at par, regular independent attestation. First licences granted 10 April 2026 to HSBC and Anchorpoint Financial. (3) AI governance—GenAI guidance (August 2024), board accountability for AI decisions.",
            ],
            bullets: [
              "UK/EU banks with Hong Kong operations: Direct HKMA supervision for continuous monitoring (DBS HK$10M penalty), operational resilience (SPM OR-2, in force since the May 2026 deadline), cyber risk",
              "Asset managers accessing China: Wealth Management Connect and mutual recognition of funds offer cross-border distribution routes, with HKMA or SFC requirements depending on the firm and product",
              "Stablecoin issuers: August 2025 licensing establishes Asia-Pacific template for fiat-referenced stablecoins alongside UK/EU frameworks",
              "RMB internationalization: Hong Kong is the largest offshore RMB centre, relevant for UK/EU China trade financing",
            ],
          },
          {
            heading: "2024 AML/CFT Enforcement—Continuous Monitoring Focus",
            intro:
              "HK$27M+ 2024 penalties concentrated on continuous monitoring failures spanning 2012-2022—transaction monitoring errors, weak due diligence and record keeping.",
            paragraphs: [
              "**Major Cases:** DBS HK$10M (April 2012-April 2019): inadequate ongoing monitoring, insufficient enhanced due diligence in higher-risk situations, record-keeping gaps. Hua Nan HK$9M (April 2012-July 2018): failures to monitor customer relationships and, in 2018, missing recipient details on some wire transfers. China CITIC HK$4M (November 2015-July 2018): automated monitoring detection rule errors, transactions escaping scrutiny. Fubon HK$4M (April 2019-July 2022): ineffective continuous monitoring procedures, no effective process for changes to its monitoring system, and no customer due diligence updates after trigger events.",
              "**Supervisory Intensification:** FINEST, a bank-to-bank information-sharing platform supported by Hong Kong Police, launched in June 2023. The HKMA required AI feasibility studies by March 2025, expecting technology to help detection and reduce false positives. AML/CFT RegTech Lab sandbox for AI/ML tools.",
            ],
            bullets: [
              "Continuous monitoring system configuration must be correct (China CITIC HK$4M for detection rule errors)—control failure sanctionable even when money laundering not proven",
              "Risk-based enhanced due diligence for higher-risk customers (PEPs, cross-border, cash-intensive)—standardized monitoring insufficient (DBS HK$10M)",
              "CDD reviews triggered by time and by events—failure to update after trigger events featured in the Fubon case (HK$4M)",
              "Wire transfers must carry the required recipient information (part of the Hua Nan HK$9M case)",
            ],
          },
          {
            heading: "Operational Resilience & Technology Governance",
            intro:
              "SPM OR-2 operational resilience framework (May 2026 deadline), updated cyber risk approach (November 2024) and AI governance guidance cover similar ground to UK FCA/PRA PS21/3 and EU DORA.",
            paragraphs: [
              "**SPM OR-2 Framework:** Deadline May 31, 2026. Requirements: critical business operations identified with impact tolerances, scenario testing for severe disruptions (cyber, pandemic, vendor failure), recovery plans documented/tested, board oversight with quarterly metrics. Comparable to UK FCA/PRA operational resilience rules (PS21/3, published March 2021, in force March 2022).",
              "**Cyber Risk & AI Governance:** SPM module TM-C-1 (November 2024) sets out the HKMA's risk-based supervisory approach to cyber risk. AI governance (August 2024): board accountability for AI decisions, explainability requirements, bias monitoring, customer disclosure. AI for AML/CFT feasibility studies were due by March 2025.",
            ],
          },
          {
            heading: "Virtual Banking & Stablecoin Licensing",
            intro:
              "Eight virtual banks (2.2M depositors, HK$37.5B deposits at end-2023) and stablecoin licensing regime (August 2025) position Hong Kong as Asia-Pacific digital finance leader.",
            paragraphs: [
              "**Virtual Banking:** Review (August 2024): moderate business growth, net interest margin up from 0.36% in 2021 to 2.54% in 2023, and none profitable by the end of 2023.",
              "**Stablecoin Licensing (August 2025):** HK$25M capital, reserve assets at least at par (segregated, with regular independent attestation), AML/CFT standards, risk management and consumer protection disclosures. First licences were granted on 10 April 2026 to HSBC and Anchorpoint Financial. Sandbox participants: JINGDONG, RD InnoTech, Standard Chartered-Animoca. Runs parallel to UK FSM Act 2023 and EU MiCA (June 2024).",
            ],
          },
          {
            heading: "How to Use HKMA Intelligence",
            intro:
              "Monitor HKMA for continuous monitoring benchmarks, operational resilience alignment, Greater Bay Area expansion planning, stablecoin strategy.",
            bullets: [
              "Quarterly enforcement review (hkma.gov.hk/eng/news-and-media/press-releases/enforcement/)—track penalty themes, assess AML/CFT program gaps vs HKMA cases",
              "Continuous monitoring benchmarks: automated systems configured correctly, risk-based enhanced due diligence, CDD refresh on time intervals + events, complete records",
              "SPM OR-2 alignment (deadline passed May 2026): critical operations identified, impact tolerances, scenario testing, recovery plans, board oversight",
              "GBA expansion: Wealth Management Connect (RMB 3M quota), Bond/Stock Connect carry their own eligibility rules, cross-border regulatory coordination with Mainland authorities",
              "Stablecoin licensing: August 2025 regime for fiat-referenced stablecoins targeting Hong Kong market—assess HKMA requirements vs home-country regulation",
            ],
          },
        ],
        signals: [
          {
            title:
              "AML/CFT Continuous Monitoring—Zero Tolerance for Multi-Year Gaps",
            detail:
              "HK$27M+ 2024 penalties: DBS HK$10M (2012-2019), Hua Nan HK$9M (2012-2018), China CITIC HK$4M (2015-2018 detection rule errors), Fubon HK$4M (2019-2022). The gaps ran over several years. Key themes: transaction monitoring configuration errors sanctionable even when money laundering not proven (China CITIC), risk-based enhanced due diligence required for PEPs/cross-border (DBS), CDD updates after trigger events (Fubon), complete wire transfer information (Hua Nan).",
          },
          {
            title: "Operational Resilience—SPM OR-2 May 2026 Deadline",
            detail:
              "SPM OR-2 deadline May 31, 2026. Similar themes to UK FCA/PRA PS21/3 and EU DORA: critical operations identified with impact tolerances, scenario testing (cyber, pandemic, vendor failure), recovery plans documented/tested, board oversight. SPM TM-C-1 (November 2024) covers cyber risk supervision. The HKMA's focus since the deadline is keeping resilience in place.",
          },
          {
            title: "Stablecoin Licensing—August 2025 Asia-Pacific Template",
            detail:
              "August 1, 2025 licensing effective: HK$25M capital, reserve assets at least at par (regular independent attestation), AML/CFT standards, risk management, consumer protection. First licences went to HSBC and Anchorpoint Financial on 10 April 2026. Runs parallel to UK FSM Act 2023, EU MiCA (June 2024). Watch for enforcement against unlicensed distribution post-August 2025, reserve adequacy scrutiny, cross-border GBA usage requiring Mainland coordination.",
          },
          {
            title: "Greater Bay Area—China Market Access Pathway",
            detail:
              "Wealth Management Connect RMB 3M quota (February 2024), expanded to securities firms. Bond Connect to fund companies, insurance, wealth managers. Stock Connect added 91 ETFs (July 2024). GBA: about 87M people, GDP over US$2 trillion. Hong Kong largest offshore RMB center. Watch for UK/EU wealth managers, asset managers using GBA schemes for China entry.",
          },
        ],
        boardQuestions: [
          "Does AML/CFT continuous monitoring align with HKMA expectations: transaction monitoring configured correctly (China CITIC HK$4M), risk-based enhanced due diligence for higher-risk customers (DBS HK$10M), CDD refresh on time intervals + events (Fubon HK$4M), complete wire transfer information (Hua Nan HK$9M)?",
          "For Hong Kong operations or GBA expansion: Does the framework still meet SPM OR-2 (deadline May 2026)—critical operations identified, impact tolerances, scenario testing, recovery plans, board oversight? Does cyber risk align with November 2024 approach?",
          "For stablecoin issuance/distribution in Hong Kong (August 2025): HKMA licensing required? How do requirements (HK$25M capital, reserve at least at par, regular attestation) compare to home-country regulation? Stablecoin Sandbox participation?",
          "For China market access: Do GBA schemes (Wealth Management Connect RMB 3M, Bond/Stock Connect) align with strategy? Cross-border regulatory coordination understood? Technology infrastructure adequate?",
        ],
        takeaways: [
          "London-Hong Kong Rivalry: GFCI 40 ranks them #2 and #3—HKMA regulatory standards directly impact London-based institutions' Asia-Pacific operations",
          "Continuous Monitoring Non-Negotiable: HK$27M+ 2024 penalties for multi-year gaps (2012-2022) show the cost of long-running weaknesses",
          "Operational Resilience & Stablecoin Leadership: SPM OR-2 (May 2026) aligns with UK/EU; stablecoin licensing (August 2025) runs parallel to UK/EU—Asia-Pacific regulatory template",
          "GBA China Gateway: Wealth Management Connect (RMB 3M), Bond/Stock Connect create structured China access for UK/EU institutions. Hong Kong 'super connector' to about 87M people, GDP over US$2 trillion",
        ],
        faqs: [
          {
            question:
              "Why monitor HKMA if my firm doesn't have Hong Kong operations?",
            answer:
              "HKMA's enforcement patterns and regulatory innovations inform global financial center supervision despite direct jurisdiction limited to Hong Kong. Reasons to monitor: (1) **London-Hong Kong Competition:** GFCI 40 ranks London second and Hong Kong third—regulatory standards in both centers directly comparable for institutions competing for Asian mandates. HKMA enforcement on continuous monitoring, operational resilience, cyber risk influence London-based banks' Asia-Pacific strategies; (2) **Greater Bay Area Gateway:** GBA connectivity schemes (Wealth Management Connect, Bond Connect, Stock Connect, mutual recognition of funds) provide structured China market access—UK/EU wealth managers, asset managers and insurers need to check which Hong Kong regulator's requirements apply; (3) **Regulatory Innovation Leadership:** The HKMA supervises 8 virtual banks, runs a stablecoin licensing regime (from August 2025) and has issued AI guidance, all useful comparisons for home-country work; (4) **RMB Internationalization:** Hong Kong is the world's largest offshore RMB centre. UK/EU firms managing RMB exposure, China trade financing, offshore RMB bond issuance require understanding of Hong Kong's RMB clearing infrastructure under HKMA oversight; (5) **AML/CFT Benchmarking:** HKMA's continuous monitoring enforcement (HK$27M+ 2024 penalties, multi-year monitoring gap intolerance) establishes Asia-Pacific AML/CFT standards. UK/EU banks with Asian operations benchmark against HKMA expectations—inadequate continuous monitoring triggering enforcement in Hong Kong signals similar risk elsewhere.",
          },
          {
            question: "How does HKMA compare to Singapore MAS and UK FCA?",
            answer:
              "**HKMA vs MAS:** Both integrate central banking with financial supervision (HKMA: 176 institutions, HK$30.6T assets at end-2025; MAS: broader scope with insurance/securities, Singapore AUM S$6.7T in 2025). Both have licensed digital banks (HKMA: 8) and stablecoin regulation (HKMA: August 2025, MAS: Payment Services Act). HKMA emphasizes Greater Bay Area integration (Wealth Management Connect, Bond Connect); MAS focuses on ASEAN. Both enforce aggressively on AML/CFT (HKMA: HK$27M+ 2024). **HKMA vs FCA:** HKMA integrates prudential + conduct supervision; FCA separates (FCA conduct, PRA prudential). HKMA focuses on banking; FCA covers broader financial services. Both prioritize operational resilience (HKMA: SPM OR-2 May 2026, FCA: PS21/3). GFCI 40 rankings: London #2, Hong Kong #3, Singapore #4.",
          },
          {
            question:
              "What's the best way to access HKMA enforcement and regulatory guidance?",
            answer:
              "**Primary channels:** (1) **HKMA Press Releases—Enforcement** (hkma.gov.hk/eng/news-and-media/press-releases/enforcement/): Chronological enforcement actions with penalty details, violation descriptions, legal basis. Best for case-by-case monitoring. (2) **Supervisory Policy Manual (SPM)**: Comprehensive guidance on capital adequacy, AML/CFT, operational resilience (OR series), cyber risk. SPM OR-2 deadline: May 31, 2026. (3) **HKMA Annual Report**: Banking statistics (176 institutions, HK$30.6T assets at end-2025), enforcement totals (2024: HK$27M+), strategic priorities. Best for annual planning. (4) **Circulars & Guidelines**: AI governance (August 2024), stablecoin licensing, virtual banking reviews. **Effective monitoring:** Quarterly enforcement reviews + biannual SPM updates + annual report + circular subscription.",
          },
        ],
        crossLinks: buildCrossLinks(
          "HKMA",
          "Hong Kong Monetary Authority",
          "Compare HKMA's Asian financial hub role, Greater Bay Area integration, and continuous monitoring enforcement with the UK baseline.",
        ),
      };
    case "ESMA":
      return {
        eyebrow: "EU-wide securities supervision intelligence",
        introduction:
          "ESMA sets EU-wide regulatory standards above 30 EEA national regulators, coordinates supervisory convergence across 6,000+ investment firms, and directly supervises ~60 entities (credit rating agencies, trade repositories, benchmarks). 2024 enforcement: €100M+ fines across 970+ sanctions (vs €71M in 2023), France €29.4M aggregate, Germany €12.9M single penalty (Citigroup algorithmic trading). DORA operational resilience (January 2025 application), MiCA crypto-assets (December 2024 full regime), and greenwashing priority (2025-2026) position EU as global standard-setter. For firms across multiple EU markets, ESMA technical standards create compliance floor all NCAs must enforce—ESMA guidance often previews FCA, MAS, ASIC approaches 12-24 months ahead.",
        executiveSummary: [
          "**Supranational Model:** ESMA sets technical standards binding 30 EEA NCAs, creating harmonized framework affecting 6,000+ investment firms",
          "**Direct Authority:** Supervises 60+ entities (28 CRAs, 8 TRs, benchmarks), penalties up to 10% annual turnover",
          "**2024 Enforcement:** €100M+ fines, 970+ sanctions (41% increase from 2023). France €29.4M, Germany €12.9M (Citigroup MiFID II)",
          "**ESG/Digital Leadership:** Greenwashing priority 2025-2026, DORA (January 2025), MiCA (December 2024)—EU leading global sustainable finance and crypto regulation",
        ],
        sections: [
          {
            heading: "Why ESMA Matters Internationally",
            intro:
              "ESMA's supranational authority creates regulatory floor across 30 EEA jurisdictions, coordinates cross-border enforcement, and directly supervises 60+ EU-critical entities with penalties up to 10% annual turnover.",
            paragraphs: [
              "**Supranational Standard-Setting:** ESMA technical standards (MiFID II, EMIR, SFDR) bind all 30 NCAs—creates harmonized compliance floor across EU's second-largest capital market. 2024: 970+ sanctions across 29 member states with standardized breach categories (MAR, MiFID II). Breach in one jurisdiction increasingly triggers coordinated investigations EU-wide.",
              "**Direct Supervision:** ESMA supervises 28 CRAs (S&P, Moody's, Fitch), 8 trade repositories (EMIR/SFTR), benchmarks (EURIBOR). Penalties up to €5M or 10% turnover for CRAs. 2024 S&P case (premature rating release) demonstrates willingness to sanction systemically important entities. Product intervention powers can ban/restrict products EU-wide (rarely used but creates disciplinary effect).",
            ],
            bullets: [
              "EU multi-market operators: ESMA standards define compliance floor—NCAs set higher, never lower expectations",
              "Third-country firms: ESMA assesses equivalence, maintains register for EU professional market access",
              "Global asset managers: SFDR greenwashing (2025-2026 priority), fund naming guidelines affect any EU marketing",
              "Regulatory direction: DORA (January 2025), MiCA (December 2024) preview FCA, MAS, ASIC approaches 12-24 months ahead",
            ],
          },
          {
            heading: "2024 Enforcement & Common Supervisory Actions",
            intro:
              "€100M+ fines across 970+ sanctions (41% increase from €71M in 2023). France €29.4M aggregate, Germany €12.9M single penalty (Citigroup MiFID II algorithmic trading). Common Supervisory Actions coordinate EU-wide investigations triggering unified enforcement waves.",
            paragraphs: [
              "**Breach Categories:** MAR dominated with €45.5M across 377 actions (Article 15 market manipulation, Article 19 managers' transactions, Article 14 insider dealing). MiFID II/MiFIR: €44.5M across 294 actions. Citigroup €12.9M represents 29% of total MiFID penalties. Hungary highest sanction count (182), followed by Greece (93), Italy (84). ESMA notes: 'still room for more convergence'—Western Europe favors high-value/low-volume systemic fines; Central/Eastern Europe more numerous technical breach sanctions.",
              "**Direct Supervision:** 2024 S&P case (premature rating release) demonstrates CRA enforcement. Trade repositories: Fifth Data Quality Report assessed 7.7 billion EMIR transactions. Common Supervisory Actions coordinate 15-25 NCAs simultaneously—2023-2024 Marketing CSA (19 NCAs) found non-compliant sustainability claims without evidence, triggering coordinated enforcement. Sustainability Risks CSA found SFDR Article 6 funds inappropriately using ESG terms/imagery.",
            ],
          },
          {
            heading: "DORA, MiCA, ESG Enforcement (2024-2026 Priorities)",
            intro:
              "EU leads global standard-setting: DORA operational resilience (January 2025), MiCA crypto regulation (December 2024), greenwashing enforcement (2025-2026 priority confirmed).",
            paragraphs: [
              "**DORA (January 17, 2025):** ESMA supervises 12 entity types (investment firms, CASPs, CRAs, TRs). Critical ICT Third-Party Provider oversight began January 2025 (first designated list November 18, 2025). Requirements: ICT risk management, incident reporting (24-72 hour notification), third-party risk, resilience testing. April 30, 2025: DORA register collection. Proportionality: small firms lighter testing than G-SIBs.",
              "**MiCA (December 30, 2024 Full):** ESMA published 30+ technical standards for CASPs, crypto issuance, market abuse, custody. December 2024: central register of white papers launched. June 30, 2025: market abuse guidelines due. Regulatory passporting: one-state authorization enables EU-wide service. Priorities: market manipulation, custody segregation, exchange/broker conflicts. First major jurisdiction comprehensive crypto framework—likely influences FCA, MAS, HKMA.",
              "**Greenwashing (2025-2026):** Fund Naming Guidelines deadline May 21, 2025 (existing funds). Analysis of 25 largest managers (€7.5T AUM): 66% changed names, 50%+ updated policies (fossil-fuel exclusions). June 2025: SFDR assessment found Article 6 funds inappropriately using ESG terms. NCAs warnings 2023-2024; formal sanctions phase 2025 onward. ESMA: 'non-compliant sustainability claims without supporting evidence' signals zero-tolerance.",
            ],
          },
          {
            heading: "How to Use ESMA Intelligence",
            bullets: [
              "**Quarterly Review:** Annual Sanctions Report (October, comprehensive 30-NCA statistics); CSA Final Reports (12-18 months post-launch reveal compliance gaps NCAs will enforce); Press Releases/Speeches (ESMA Chair telegraphs priorities before Work Programme)",
              "**Risk Assessment Integration:** Map Annual Work Programme (September) priorities to firm's risk matrix. If ESMA designates 'conflicts of interest' as 2025 CSA, escalate in risk register. 2024 data: MAR €45.5M, MiFID II €44.5M—audit plan should allocate proportional resources",
              "**Benchmark Comparison:** Cross-check ESMA vs FCA vs BaFin. Universal themes (ESG greenwashing in all three) = immediate action. EU-specific (MiFIR transaction reporting) = prioritize if serving EU clients. Leading indicators (DORA previewed FCA by 18 months)",
              "**Escalation Triggers:** Similar business model to ESMA target (Citigroup €12.9M); CSA findings reveal gaps (marketing CSA found unbalanced ESG—if materials similar, escalate); ESMA mid-cycle priority shift; home NCA appears in lagging enforcement (zero MAR sanctions despite ESMA priority signals catch-up wave)",
            ],
          },
        ],
        signals: [
          {
            title: "Greenwashing Enforcement (2025-2026 Priority)",
            detail:
              "Fund Naming Guidelines deadline May 21, 2025. Analysis of 25 largest managers (€7.5T AUM): 66% changed names, 50%+ updated policies. June 2025: SFDR Article 6 funds inappropriately using ESG terms. Warnings 2023-2024; sanctions phase 2025 onward. Watch: NCA enforcement against misleading sustainability claims, ESMA Q1 2026 progress report.",
          },
          {
            title: "DORA Operational Resilience (January 2025)",
            detail:
              "January 17, 2025 application. ESMA supervises 12 entity types. Critical ICT Third-Party Provider oversight began January 2025 (first list November 18, 2025). Themes: ICT risk management, incident reporting (24-72 hour), third-party concentration, resilience testing. First pan-EU convergence action expected late 2025. Watch: incident reporting compliance during market stress, proportionality disputes.",
          },
          {
            title: "MiCA Crypto Supervision (December 2024 Full)",
            detail:
              "December 30, 2024 full application. Central register of white papers, CASP authorization consistency, market abuse prevention. June 30, 2025: market abuse guidelines due. Watch: CASP authorization patterns, market manipulation in crypto (MAR application to digital assets), custody segregation, exchange/broker conflicts. MiCA likely influences FCA, MAS, HKMA—EU standard becoming global benchmark.",
          },
          {
            title: "NCA Enforcement Divergence",
            detail:
              "France €29.4M, Germany €12.9M (Citigroup), Hungary 182 sanctions, multiple NCAs zero MAR sanctions despite priority. ESMA: 'still room for more convergence.' Watch: peer reviews identifying lagging NCAs, Q3-Q4 2025 catch-up enforcement wave, breach-shop risk (firms exploiting lenient NCAs face ESMA intervention).",
          },
        ],
        boardQuestions: [
          "Do we have processes to comply with May 21, 2025 Fund Naming Guidelines deadline, and have we assessed fund names/marketing materials for non-compliant sustainability claims per ESMA's June 2025 SFDR assessment?",
          "Following DORA January 17, 2025 application, can management demonstrate ICT risk management framework, 24-72 hour incident reporting readiness, third-party concentration assessment, and proportionate resilience testing plans?",
          "If operating across multiple EU jurisdictions, how do we monitor ESMA priorities and CSA findings to anticipate coordinated NCA enforcement—and ensure consistent compliance vs. exploiting divergent NCA intensity?",
          "For MiFID II algorithmic trading: Following Citigroup €12.9M (Article 17(1)), have we reviewed algorithmic controls, order-to-trade ratios, market-making obligations per ESMA technical standards?",
        ],
        takeaways: [
          "ESMA as Leading Indicator: September Work Programme priorities become NCA enforcement themes 6-12 months later; CSA findings trigger coordinated sanctions waves across 30 jurisdictions",
          "Greenwashing Deadline May 21, 2025: Existing funds must comply with Fund Naming Guidelines; Article 6 funds using inappropriate ESG terminology face sanctions 2025 onward; supporting evidence required for all sustainability claims",
          "DORA Mandatory January 17, 2025: Enforceable ICT risk management, incident reporting, third-party oversight; ESMA supervising 12 entity types with first convergence action late 2025",
          "NCA Divergence Risks: France €29.4M vs multiple NCAs zero MAR sanctions signals catch-up waves 2025-2026; ESMA peer reviews identify lagging jurisdictions for enhanced pressure",
        ],
        faqs: [
          {
            question:
              "Why monitor ESMA if my firm is already subject to direct FCA supervision in the UK?",
            answer:
              "**Regulatory Direction:** ESMA previews FCA approaches 6-24 months ahead. DORA operational resilience (EU January 2025) previewed FCA regime; MiCA crypto (December 2024) likely influences FCA; greenwashing (2025-2026 priority) signals global trend. **Cross-Border:** If providing services into EU (third-country regime), ESMA standards apply directly—maintains register, can suspend access. **EU Subsidiaries:** UK firms with EU-authorized subsidiaries face ESMA standards via host NCA—monitoring helps anticipate subsidiary burdens and group control frameworks.",
          },
          {
            question:
              "How does ESMA's enforcement authority differ from national regulators like BaFin or AMF?",
            answer:
              "Two channels: (1) **Direct Supervision** (~60 entities): CRAs, TRs, benchmarks, third-country CCPs—sole supervisor with penalties up to 10% turnover (e.g., S&P premature rating release). (2) **Supervisory Convergence** (6,000+ investment firms): ESMA coordinates NCAs through CSAs, technical standards, guidelines. BaFin/AMF have direct enforcement; ESMA influences through standard-setting. ESMA possesses EU-wide product intervention powers overriding NCAs—ban/restrict products across 30 jurisdictions (rarely used, disciplinary effect).",
          },
          {
            question:
              "What are ESMA's Common Supervisory Actions and why do they matter for compliance programs?",
            answer:
              "Coordinated thematic investigations by 15-25 NCAs simultaneously using ESMA methodology. Three risks: (1) **Simultaneous Review**: If operating in 5 EU countries, all 5 NCAs review concurrently—no opportunity to fix Country A before Country B reviews. (2) **Convergent Enforcement**: ESMA publishes findings (May 2024 marketing: non-compliant sustainability claims)—blueprint for NCA sanctions. Firms with similar issues face coordinated penalties. (3) **Early Warning**: Topics announced 12-18 months before final report—use to remediate proactively. Recent: marketing (May 2024), sustainability (June 2025), conflicts (ongoing). Monitor September Work Programme for upcoming CSAs.",
          },
        ],
        sourceLinks: [
          {
            label: "ESMA Annual Sanctions Report 2025 (Most Recent)",
            url: "https://www.esma.europa.eu/press-news/esma-news/esma-publishes-second-consolidated-report-sanctions",
            description:
              "Comprehensive October 2025 report covering 970+ sanctions, €100M+ fines across 30 EEA jurisdictions—primary source for 2024 enforcement statistics and NCA-by-NCA breakdown",
          },
          {
            label: "ESMA Annual Report 2024",
            url: "https://www.esma.europa.eu/document/annual-report-2024",
            description:
              "Published June 2025, includes supervisory priorities, strategic initiatives (DORA, MiCA, ESAP), budget/staffing, direct supervision activities (CRAs, TRs, benchmarks)",
          },
          {
            label: "ESMA Work Programme 2025",
            url: "https://www.esma.europa.eu/document/2025-annual-work-programme",
            description:
              "Published September each year, outlines upcoming supervisory priorities, Common Supervisory Action topics, regulatory deliverables—essential for compliance planning",
          },
          {
            label:
              "DORA (Digital Operational Resilience Act) Implementation Hub",
            url: "https://www.esma.europa.eu/esmas-activities/digital-finance-and-innovation/digital-operational-resilience-act-dora",
            description:
              "Technical standards, guidelines, Q&As for DORA compliance—covers ICT risk management, incident reporting, third-party oversight, resilience testing requirements",
          },
        ],
        crossLinks: buildCrossLinks(
          "ESMA",
          "European Securities and Markets Authority",
          "Compare ESMA's EU-wide standard-setting, greenwashing enforcement priority, and DORA/MiCA implementation with the UK baseline.",
        ),
      };
    case "SESC":
      return {
        eyebrow: "Japanese securities enforcement intelligence",
        introduction:
          "The Securities and Exchange Surveillance Commission (SESC) operates as Japan's specialized securities watchdog within the Financial Services Agency (FSA), investigating misconduct in Japan's securities markets. Unlike integrated regulators with direct penalty powers, SESC investigates violations and recommends enforcement actions to the FSA Commissioner, who conducts administrative trials and issues final orders. This unique two-stage architecture—SESC investigates, FSA punishes—creates transparency through published recommendations while maintaining investigative independence. For firms with Tokyo market exposure, SESC enforcement patterns reveal supervisory priorities: insider trading dominates (12 of 14 market misconduct penalty recommendations in FY2024), particularly M&A-related violations involving tender offers and corporate transactions. In July 2026 Japan enacted a ban on insider trading in crypto-assets.",
        executiveSummary: [
          "**Insider Trading Enforcement Dominance:** 12 of 14 market misconduct penalty recommendations in FY2024 concerned insider trading, and three of seven criminal cases concerned tender offers—signals aggressive prosecution of M&A information flows and zero tolerance for trading on material non-public information during corporate transactions",
          "**Two-Stage Enforcement Model:** SESC investigates and recommends, FSA decides and punishes—SESC has no direct penalty authority but possesses criminal investigation powers (court-authorized search and seizure under FIEA Article 211), with recommendations publicly disclosed before FSA administrative trials commence",
          "**Crypto Insider Trading (2026):** An amendment enacted on 15 July 2026 and promulgated on 23 July (Act No. 64) brings crypto-assets under the Financial Instruments and Exchange Act, including a ban on insider trading",
        ],
        sections: [
          {
            heading: "Why SESC Matters & Recent Enforcement",
            intro:
              "IOSCO cross-border cooperation (130+ authorities) and Japan's new crypto rules make SESC relevant beyond Tokyo-listed firms.",
            paragraphs: [
              "**Insider Trading Dominance & M&A Focus:** 12 of 14 market misconduct penalty recommendations in FY2024 concerned insider trading, with 3 of 7 criminal cases concerning tender offers. December 2024 criminal charges against FSA official and Tokyo Stock Exchange employee signal zero tolerance extends to regulatory insiders. 2023 cases against individuals living in China (insider trading in ZOZO stock; manipulation involving Pacific Metals CFDs) show the SESC pursuing cross-border conduct with help from foreign regulators. Firms acquiring Japanese targets or partnering with Japanese companies need robust information barriers—SESC pursues those who receive inside information directly from insiders, as well as insiders.",
              "**Crypto Insider Trading:** The July 2026 amendment (Act No. 64) adds insider trading rules for crypto-assets to the Financial Instruments and Exchange Act. Check the commencement date and scope before relying on them.",
              "**Two-Stage Enforcement Model:** SESC investigates and recommends, FSA decides and punishes—no direct penalty authority but possesses criminal investigation powers (court-authorized search/seizure under FIEA Article 211). Recommendations publicly disclosed before FSA administrative trials commence, creating transparency. Fixed income oversight: September 2024 Nomura ¥21.76M JGB futures manipulation penalty demonstrates multi-asset market conduct scrutiny.",
            ],
          },
          {
            heading: "Monitoring & Compliance Integration",
            bullets: [
              "**Quarterly Review:** Monitor SESC English press releases (www.fsa.go.jp/sesc/english/news/reco.html) for recommendations and criminal complaints. The annual report (usually around June, covering April to March) provides statistics. Note: Not all press releases translated—English coverage subset of total enforcement.",
              "**M&A Compliance Lessons:** Liability reaches people who receive inside information directly from insiders; SESC prosecutes small trading profits when material non-public information identified; FSA/TSE employees subject to same standards (insider status no defense). Use SESC tender offer cases to validate information barriers, disclosure timing, blackout periods for Japan transactions.",
              "**Crypto Regime Preparation:** Japan's July 2026 FIEA amendment adds insider trading rules for crypto-assets. Watch for the commencement date and guidance on what counts as material information and who is an insider.",
              "**IOSCO Cross-Border Cooperation:** SESC participates in multilateral frameworks with 130+ authorities—can share information with FCA, SEC, MAS for coordinated investigations. Extraterritorial reach demonstrated in 2023 cases against non-residents.",
            ],
          },
        ],
        signals: [
          {
            title:
              "M&A Insider Trading Crackdown & Regulatory Insider Prosecutions",
            detail:
              "3 of 7 criminal cases in FY2024 involved tender offer violations—the cases involved an FSA official, a Tokyo Stock Exchange employee and a relative, and a trust bank employee. December 2024 criminal charges against FSA official and Tokyo Stock Exchange employee demonstrate zero tolerance extends to regulatory insiders. Pattern: SESC aggressively investigates information flows during Japanese corporate transactions, particularly tender offers. Compliance implication: Enhanced information barriers, trading restrictions required for Japan-related M&A. 2023 cases involving individuals in China (ZOZO, Pacific Metals) show cooperation with foreign regulators in cross-border investigations.",
          },
          {
            title: "Crypto Insider Trading Regime (2026)",
            detail:
              "An amendment enacted on 15 July 2026 (Act No. 64) brings crypto-assets under the Financial Instruments and Exchange Act, including a ban on insider trading. Watch for the commencement date and supporting rules.",
          },
        ],
        boardQuestions: [
          "Japan M&A transactions: Adequate information barriers, trading restrictions, tippee liability controls (SESC prosecuted 3 of 7 FY2024 criminal cases for tender offer violations)?",
          "Understand SESC two-stage model (investigates/recommends → FSA decides/punishes) and criminal investigation powers (court-authorized search/seizure)?",
          "Crypto trading with Japan nexus: Prepared for SESC digital asset insider trading enforcement (July 2026 amendment)—token listings, exchange operations?",
        ],
        takeaways: [
          "M&A insider trading focus—12 of 14 FY2024 market misconduct penalty recommendations were insider trading, and 3 of 7 criminal cases concerned tender offers; benchmark information barriers for Japan transactions",
          "Crypto regulation—a July 2026 amendment brings crypto-assets under insider trading rules; watch for commencement",
          "Two-stage transparency—SESC recommendations public before FSA trials, enabling advance tracking of enforcement initiated vs final penalties",
        ],
        faqs: [
          {
            question:
              "How does SESC differ from FSA in Japan's two-stage enforcement?",
            answer:
              "SESC investigates and recommends, FSA decides and punishes—separation established 1992 following securities scandals to ensure market surveillance independence. SESC has no direct penalty power but possesses criminal investigation powers (court-authorized search/seizure under FIEA Article 211), referring severe cases to public prosecutor. FSA conducts administrative trial via independent examiners, issues final payment orders. For monitoring: track SESC recommendations (enforcement initiated, legal interpretation) and FSA orders (final penalties). Transparency advantage: SESC recommendations publicly disclosed before FSA trials.",
          },
          {
            question: "Why monitor SESC without Tokyo Stock Exchange listings?",
            answer:
              "Three cross-border exposures: (1) **M&A Transactions**: Acquiring Japanese targets or partnering with Japanese companies requires information barriers aligned with SESC tender offer enforcement (3 of 7 FY2024 criminal cases). (2) **IOSCO Cooperation**: SESC shares information with 130+ authorities including FCA, SEC, MAS—2023 cases (individuals abroad trading Japanese stocks and CFDs) show cross-border cooperation. (3) **Crypto Regulation**: the July 2026 amendment adding insider trading rules for crypto-assets is relevant to crypto firms with a Japan nexus.",
          },
        ],
        sourceLinks: [
          {
            label: "SESC Enforcement Actions (English)",
            url: "https://www.fsa.go.jp/sesc/english/news/reco.html",
            description:
              "Official SESC administrative actions and criminal investigation archive—primary source for recommendations and charges filed (note: subset of total enforcement, not all press releases translated to English)",
          },
          {
            label: "SESC Annual Reports",
            url: "https://www.fsa.go.jp/sesc/english/reports/reports.html",
            description:
              "Comprehensive annual statistics and thematic analysis, usually published around June, covering the prior fiscal year (April-March)—includes aggregate enforcement data, strategic priorities, emerging trends not visible in individual press releases",
          },
        ],
        crossLinks: buildCrossLinks(
          "SESC",
          "Securities and Exchange Surveillance Commission",
          "Compare SESC's M&A insider trading enforcement, two-stage investigation model, and crypto regulation leadership with the UK baseline.",
        ),
      };
    case "TWFSC":
      return {
        eyebrow: "Taiwan integrated financial supervision intelligence",
        introduction:
          "Taiwan's Financial Supervisory Commission (FSC) is an integrated regulator of banking, securities, futures and insurance, working through four bureaus. In March 2025 the FSC fined Bank of Taiwan NT$22 million over off-site account opening, deposit and remittance transactions, ongoing customer due diligence, account monitoring and the handling of unusual staff behaviour. Offering virtual asset services without anti-money laundering registration has been a criminal offence since 30 November 2024. The Virtual Asset Services Act, promulgated in July 2026, will replace registration with FSC licensing. Its commencement date is to be set by the Executive Yuan. All TWSE-listed companies have had to file sustainability reports since 2025.",
        executiveSummary: [
          "**Integrated Supervision Model:** The FSC oversees banking, securities, futures and insurance through four bureaus: Banking, Securities and Futures, Insurance, and Financial Examination",
          "**Virtual Assets:** July 2024 amendments to the Money Laundering Control Act require virtual asset service providers to register before operating, and overseas providers to set up a Taiwan company or branch. In force from 30 November 2024. The Virtual Asset Services Act, promulgated in July 2026, will replace registration with FSC licensing. Its commencement date is to be set by the Executive Yuan",
          "**Sustainability Reporting:** All TWSE-listed companies must file sustainability reports from 2025, by 31 August each year. Greenhouse gas inventory disclosure is phased in under the FSC roadmap, reaching all listed companies by 2027. The FSC published its Green and Transition Finance Action Plan in October 2024",
        ],
        sections: [
          {
            heading: "Why FSC Taiwan Matters & 2024-2025 Priorities",
            intro:
              "Virtual asset licensing, sustainability reporting and IOSCO cooperation make the FSC relevant beyond Taiwan.",
            paragraphs: [
              "**Virtual Asset Registration and Licensing:** Since 30 November 2024, providing virtual asset services without registration can bring up to two years' imprisonment, a fine of up to NT$5 million, or both, and a company can be fined up to ten times that amount. Overseas providers must set up a Taiwan company or branch and register. The Virtual Asset Services Act, promulgated in July 2026, will replace registration with FSC licensing. Its commencement date is to be set by the Executive Yuan. Providers already registered must apply for a licence within 12 months of commencement and obtain it within 21 months, with one possible three-month extension. Firms offering crypto services to Taiwan customers should check their position now.",
              "**Sustainability Reporting and Bank of Taiwan:** All TWSE-listed companies file sustainability reports by 31 August, with greenhouse gas disclosure phased in to 2027. In March 2025 the FSC fined Bank of Taiwan NT$22 million over off-site account opening, deposit and remittance transactions, ongoing customer due diligence, account monitoring and the handling of unusual staff behaviour. According to the FSC, staff at two branches had improper fund dealings with customers between April 2021 and July 2024, and alerts on related accounts were not substantively checked because the account holder was a colleague.",
              "**Integrated Supervision:** The FSC's four bureaus cover banking, securities and futures, insurance and financial examination. The FSC is a signatory to the IOSCO MMoU on cooperation and information exchange.",
            ],
          },
          {
            heading: "Monitoring & Compliance Integration",
            bullets: [
              "**Quarterly Review:** Check FSC press releases and penalty notices from the Banking, Securities and Futures, and Insurance bureaus. The Chinese pages carry more detail than the English site.",
              "**Virtual Asset Compliance:** Confirm that any group entity serving Taiwan customers is registered, and prepare a licence application under the Virtual Asset Services Act. Track the commencement date.",
              "**Sustainability Reporting:** TWSE-listed companies, including listed Taiwan subsidiaries, file sustainability reports by 31 August. Check the phase of the greenhouse gas roadmap that applies to each company.",
              "**AML Benchmarking:** The Bank of Taiwan case shows the need to test alerts substantively, including where a colleague is involved, and to have head office review suspicious transaction judgements.",
            ],
          },
        ],
        signals: [
          {
            title:
              "Virtual Assets: Registration Now, Licensing Next",
            detail:
              "Since 30 November 2024, virtual asset service providers must be registered, and overseas providers need a Taiwan company or branch. Unregistered operation is a criminal offence. The Virtual Asset Services Act, promulgated in July 2026, moves the sector to FSC licensing once it takes effect. Registered providers then have 12 months to apply and 21 months to obtain a licence.",
          },
          {
            title: "Bank of Taiwan NT$22M Fine (March 2025)",
            detail:
              "In March 2025 the FSC fined Bank of Taiwan NT$22 million over off-site account opening, deposit and remittance transactions, ongoing customer due diligence, account monitoring and the handling of unusual staff behaviour. Staff at the Songshan and Renai branches had improper fund dealings with customers between April 2021 and July 2024. Related accounts had triggered anti-money laundering alerts, which branch staff and managers did not substantively check because the account holder was a colleague. The FSC required head office to take over the review of suspected money laundering transactions.",
          },
        ],
        boardQuestions: [
          "Taiwan operations, clients or payments: do our alert reviews work when the account holder is a member of staff, and do we meet Taiwan's virtual asset registration rules?",
          "Crypto services with a Taiwan link: are we registered with a Taiwan company or branch, and ready to apply for a licence under the 2026 Act?",
          "Taiwan-listed subsidiaries: are sustainability reports filed by 31 August, and is greenhouse gas work on the right phase of the roadmap?",
        ],
        takeaways: [
          "Virtual assets: registration has been compulsory since 30 November 2024, and the Virtual Asset Services Act of July 2026 will require licences",
          "All TWSE-listed companies file sustainability reports from 2025, with greenhouse gas disclosure phased in",
          "The March 2025 NT$22M Bank of Taiwan fine shows that state ownership does not remove enforcement risk",
        ],
        faqs: [
          {
            question: "Why monitor Taiwan's FSC without major Taiwan exposure?",
            answer:
              "Three reasons: (1) **Virtual assets**: overseas providers need a Taiwan company or branch and registration, and licensing follows under the 2026 Act. (2) **IOSCO cooperation**: the FSC is a signatory to the IOSCO MMoU, so information can be shared across borders in securities cases. (3) **Sustainability reporting**: all TWSE-listed companies file reports, which matters to investors and groups with listed Taiwan entities.",
          },
          {
            question:
              "What sustainability reporting does Taiwan require from listed companies?",
            answer:
              "All TWSE-listed companies must file a sustainability report from 2025, by 31 August each year. Greenhouse gas inventory disclosure is phased in under the FSC roadmap, reaching all listed companies by 2027, with assurance following later. Check the TWSE rules for the content and assurance requirements that apply to a company's industry and size.",
          },
        ],
        sourceLinks: [
          {
            label: "FSC Taiwan Official Website (English)",
            url: "https://www.fsc.gov.tw/en/",
            description:
              "Primary source for enforcement press releases across banking, securities, insurance bureaus; annual regulatory plans; strategic priorities—main limitation is not all enforcement disclosed in English",
          },
          {
            label: "Banking Bureau Enforcement Archive",
            url: "https://www.banking.gov.tw/en/",
            description:
              "Banking Bureau pages with banking sector notices and rules",
          },
        ],
        crossLinks: buildCrossLinks(
          "TWFSC",
          "Financial Supervisory Commission",
          "Compare FSC's virtual asset rules, sustainability reporting and integrated supervision model with the UK baseline.",
        ),
      };
    case "CVM":
      return {
        eyebrow: "Brazil securities market enforcement intelligence",
        introduction:
          "Brazil's Comissão de Valores Mobiliários (CVM) is the country's securities regulator, with investigative and sanctioning powers over listed companies, investment funds and market intermediaries. In 2025 its board decided 49 sanctioning cases, sanctioning 65 people and acquitting 67, with fines totalling R$511.5 million. On the Americanas scandal, the CVM accused eight former directors and employees of insider trading in October 2024 and fined a former investor relations director R$340,000 for a disclosure failure in December 2024. Sustainability reporting under ISSB-based standards is voluntary: Resolution CVM 244 of May 2026 removed the planned mandatory requirement.",
        executiveSummary: [
          "**2025 Sanctioning Record:** 49 cases decided, 65 people sanctioned and 67 acquitted, with R$511.5 million in fines against 45 people. In 2024 the figures were 94 cases and about R$1.05 billion. 804 administrative processes with sanctioning potential were open at the end of 2025",
          "**Corporate Fraud & Disclosure Focus:** In October 2024 the CVM accused eight former Americanas directors and employees of insider trading before the company disclosed accounting inconsistencies estimated at R$20 billion. In December 2024 it fined former investor relations director João Guerra R$340,000 for failing to disclose a material fact promptly, and acquitted former chief executive Sergio Rial",
          "**Sustainability Reporting Now Voluntary:** Resolution CVM 193 (October 2023) had made ISSB-based reporting mandatory for publicly held companies from 2026. Resolution CVM 244 (29 May 2026) removed that requirement. From 1 January 2027 a publicly held company that does not file a sustainability report must explain why in a market announcement",
        ],
        sections: [
          {
            heading: "Why CVM Matters & 2025 Enforcement Priorities",
            intro:
              "IOSCO cooperation, the voluntary ISSB-based reporting regime and the CVM's cryptoasset guidance (Opinion No. 40/2022) make the CVM relevant beyond Brazil.",
            paragraphs: [
              "**Sustainability Reporting:** Publicly held companies, investment funds and securitisation companies may report under ISSB-based standards. CVM Resolutions 217 and 218 (October 2024) approved the Brazilian standards CBPS 01 (general requirements) and CBPS 02 (climate). Resolution CVM 244 (May 2026) removed the mandatory requirement for publicly held companies. Those that choose to report must do so for at least three consecutive financial years.",
              "**Americanas Scandal & Corporate Fraud Enforcement:** Americanas disclosed accounting inconsistencies estimated at R$20 billion in January 2023. In October 2024 the CVM accused eight former directors and employees, including former chief executive Miguel Gutierrez, of insider trading. In December 2024 it fined João Guerra R$340,000 for a disclosure failure and acquitted Sergio Rial. Further Americanas inquiries were opened in 2026. Foreign companies that list on B3 or raise capital from Brazilian investors can fall under CVM jurisdiction.",
              "**Cryptoasset Jurisdiction:** CVM Opinion No. 40/2022 groups tokens into payment, utility and asset-referenced tokens, which can overlap. An asset-referenced token may or may not be a security, depending on the rights it gives. Where a token is a security offered to the public, issuers and the offer are subject to securities rules. In September 2025 the CVM opened a consultation on reforming Resolution 88, which governs crowdfunding.",
            ],
          },
          {
            heading: "Monitoring & Compliance Integration",
            bullets: [
              "**Quarterly Review:** Check the CVM's Portuguese news pages and its quarterly sanctioning activity report (Relatório de Atividade Sancionadora), which includes an annual consolidation. Engage local counsel for detailed tracking.",
              "**Sustainability Reporting Decision:** Decide whether a Brazilian publicly held company will file an ISSB-based report. Those that file need independent assurance, which is reasonable assurance for financial years from 1 January 2026. From 2027 those that do not file must explain why.",
              "**Cryptoasset Monitoring:** Opinion No. 40/2022 is the CVM's guidance on when a cryptoasset is a security. Assess token offers to Brazilian investors against it and follow the outcome of the Resolution 88 reform.",
              "**Cross-Border Coordination:** The CVM is a signatory to the IOSCO MMoU, which supports information sharing between securities regulators. Use the Americanas case to test disclosure controls and insider dealing restrictions around material events.",
            ],
          },
        ],
        signals: [
          {
            title:
              "Americanas R$20B Scandal—Multi-Year Corporate Fraud Pursuit",
            detail:
              "Americanas disclosed accounting inconsistencies estimated at R$20 billion in January 2023 and entered judicial reorganisation. In October 2024 the CVM accused eight former directors and employees, including former chief executive Miguel Gutierrez, of insider trading. In December 2024 it fined former investor relations director João Guerra R$340,000 for failing to disclose a material fact promptly after the company's January 2023 conference call. Other Americanas proceedings and inquiries remain open, so check their status before relying on any outcome.",
          },
          {
            title:
              "ISSB-Based Reporting Now Voluntary",
            detail:
              "CVM Resolution 193 (October 2023) introduced voluntary ISSB-based reporting and planned to make it mandatory for publicly held companies from 2026. Resolution CVM 244 (29 May 2026) removed the mandatory requirement. Companies that do not report must explain their choice from 2027.",
          },
        ],
        boardQuestions: [
          "B3 listings or Brazilian capital raising: have we decided whether to report under ISSB-based standards, and can we explain that choice from 2027 if we do not?",
          "Have we assessed whether any token offered to Brazilian investors is a security under CVM Opinion No. 40/2022?",
          "Have we tested disclosure controls and insider trading restrictions against the lessons of the Americanas case?",
        ],
        takeaways: [
          "Sustainability reporting under ISSB-based standards is voluntary since Resolution CVM 244 (May 2026), with explanations required from 2027 for companies that do not file",
          "Cryptoasset guidance: Opinion No. 40/2022 looks at the rights a token gives to decide whether it is a security",
          "IOSCO cross-border coordination: the CVM is an MMoU signatory",
        ],
        faqs: [
          {
            question: "Why monitor CVM without Brazil operations?",
            answer:
              "Three reasons: (1) **Cooperation**: the CVM is a signatory to the IOSCO MMoU, so it can share information with other securities regulators. (2) **Jurisdiction**: listing in Brazil or raising capital from Brazilian investors can bring a foreign firm within CVM rules. (3) **Disclosure lessons**: the Americanas proceedings show how the CVM examines disclosure and insider trading during a corporate crisis.",
          },
          {
            question:
              "How does Brazil's sustainability reporting differ from the EU's CSRD?",
            answer:
              "Brazil: ISSB-based standards, voluntary for publicly held companies since Resolution CVM 244 (May 2026), with an explanation required from 2027 from those that do not file. EU: the Corporate Sustainability Reporting Directive uses the European Sustainability Reporting Standards and double materiality. Following the 2026 amendments it applies to companies with more than 1,000 employees and net annual turnover above €450 million, with separate tests for non-EU groups.",
          },
        ],
        sourceLinks: [
          {
            label: "CVM Official Website (English)",
            url: "https://www.gov.br/cvm/en",
            description:
              "Primary source for enforcement press releases, administrative proceeding decisions, regulatory resolutions, annual reports—main limitation is not all enforcement disclosed in English",
          },
          {
            label: "CVM Enforcement Archive (Portuguese)",
            url: "https://www.gov.br/cvm/pt-br/assuntos/noticias",
            description:
              "Portuguese-language news pages with investigation announcements and sanction decisions",
          },
        ],
        crossLinks: buildCrossLinks(
          "CVM",
          "Comissão de Valores Mobiliários",
          "Compare CVM's sustainability reporting rules, cryptoasset guidance and enforcement with the UK baseline.",
        ),
      };
    case "CNBV":
      return {
        eyebrow: "Mexico integrated banking and securities intelligence",
        introduction:
          "Mexico's Comisión Nacional Bancaria y de Valores (CNBV) is the banking and securities regulator, a body of the Ministry of Finance (SHCP) with technical autonomy, established in 1995. It supervises banks, brokerage firms, investment funds and fintech institutions, but not insurers or pension fund managers. The Ministry reported MXN 185 million of CNBV fines on CI Banco, Intercam and Vector for failures in administrative processes found in regular reviews. After U.S. Treasury measures against the three firms, the CNBV took temporary management of CI Banco and Intercam Banco in June 2025. CNBV fraud rules published in June 2024, with deadlines amended in March 2025, apply to banks.",
        executiveSummary: [
          "**2025 Fines:** The Ministry of Finance reported MXN 185 million of fines on CI Banco, Intercam and Vector, a total cut at the end of June 2025. In July 2025 the sanctions register published anti-money laundering fines of about MXN 86.2M on Intercam's bank and brokerage and MXN 52.2M on CI Banco's bank, and MXN 26.5M of fines on Vector for investment fund rule breaches. The CNBV took temporary management of CI Banco and Intercam Banco on 26 June 2025, after measures announced by the U.S. Treasury",
          "**Licence Revocation:** In December 2024 the CNBV revoked the authorisation of Financiera Auxi, a popular finance company (SOFIPO), under article 37(V) of the Popular Savings and Credit Law. The entity was placed into dissolution and liquidation",
          "**Fraud Prevention Rules (June 2024):** In force from 15 June 2024 and amended on 31 March 2025. The first fraud management plan was due within 180 days. After the amendment, commercial banks had until 1 April 2025 to meet most rules, 1 October 2025 to have the infrastructure for user transaction limits, and 1 January 2026 to set limits on accounts contracted up to 30 September 2025. From 1 January 2027 the plan must include further evaluation and fraud data",
        ],
        sections: [
          {
            heading: "Why CNBV Matters & 2025 Enforcement Priorities",
            intro:
              "Its sanctions register, its intervention powers and the 2025 U.S. measures against Mexican firms make the CNBV relevant to firms with Mexican counterparties.",
            paragraphs: [
              "**Temporary Management and Fines:** On 26 June 2025 the CNBV took temporary management of CI Banco and Intercam Banco to protect savers and creditors, given the possible effects of measures announced by the U.S. Treasury. In July 2025 the sanctions register published anti-money laundering fines of about MXN 86.2M on Intercam's bank and brokerage and MXN 52.2M on CI Banco's bank, and MXN 26.5M of fines on Vector for investment fund rule breaches. The Ministry of Finance said the fines arose from regular reviews and that it then had no information proving illicit activity. CI Banco's banking licence was revoked in October 2025 at its shareholders' request, and Vector's brokerage licence in December 2025, also on request. Firms with correspondent banking or payment corridors into Mexico should review sanctions screening, beneficial ownership checks and reporting thresholds.",
              "**Fraud Prevention Rules:** The June 2024 amendments require banks to manage fraud through a plan, internal controls and user transaction limits. Following the March 2025 amendment, commercial banks had until 1 April 2025 to meet most rules, 1 October 2025 to have the infrastructure for user transaction limits, and 1 January 2026 to set limits on accounts contracted up to 30 September 2025. Development banks have later dates, running to 1 January 2027.",
              "**Capital and Licensing:** The CNBV can revoke authorisations. In December 2024 it revoked Financiera Auxi's authorisation as a popular finance company.",
            ],
          },
          {
            heading: "Monitoring & Compliance Integration",
            bullets: [
              "**Quarterly Review:** Check the CNBV sanctions register and its Spanish press releases. Engage local counsel for detailed tracking.",
              "**AML Controls:** For correspondent banking, payment processing or remittance links, check sanctions screening, beneficial ownership processes, reporting thresholds and responses to CNBV requests. Temporary management shows that the CNBV can intervene as well as fine.",
              "**Fraud Prevention Implementation:** Confirm that the fraud plan, controls and transaction limit dates of April 2025, October 2025 and January 2026 have been met, and plan for the added plan content due from 1 January 2027.",
              
            ],
          },
        ],
        signals: [
          {
            title: "U.S.-Mexico AML Coordination & Temporary Management (2025)",
            detail:
              "The CNBV took temporary management of CI Banco and Intercam Banco on 26 June 2025, after measures announced by the U.S. Treasury. In July 2025 the sanctions register published anti-money laundering fines of about MXN 86.2M on Intercam's bank and brokerage and MXN 52.2M on CI Banco's bank, and MXN 26.5M of fines on Vector for investment fund rule breaches. The Ministry of Finance put fines on the three groups at MXN 185M and described them as arising from regular reviews of administrative processes. Signal: foreign measures against a counterparty can be followed quickly by intervention in Mexico.",
          },
          {
            title:
              "Licence Revocation: Financiera Auxi (December 2024)",
            detail:
              "The CNBV revoked Financiera Auxi's authorisation as a popular finance company in December 2024, and the entity was placed into dissolution and liquidation. The sanctions register also published fines on it in 2025, including for failing to hold the minimum capital. Signal: capital shortfalls and related party lending can sit alongside loss of authorisation.",
          },
        ],
        boardQuestions: [
          "Mexico operations or correspondent banking: have we checked that AML controls take account of U.S. sanctions and FinCEN measures, and what we would do if a counterparty were placed under temporary management?",
          "Mexico operations: have we met the fraud prevention dates up to January 2026 and prepared for the plan content due from January 2027?",
          "Do our Mexican subsidiaries hold capital with an adequate buffer, and who escalates a shortfall?",
        ],
        takeaways: [
          "2025 showed that U.S. measures against a Mexican counterparty can be followed by CNBV intervention, so correspondent and payment corridors need close due diligence",
          "Fintech institutions are within CNBV supervision under Mexico's 2018 Fintech Law",
          "Fraud prevention dates for commercial banks: first plan within 180 days of June 2024, then April 2025, October 2025 and January 2026, with added plan content from January 2027",
        ],
        faqs: [
          {
            question: "Why monitor CNBV without Mexico operations?",
            answer:
              "Three reasons: (1) **USMCA**: Chapter 17 covers financial services across the U.S., Mexico and Canada. (2) **Counterparty risk**: the 2025 temporary management of CI Banco and Intercam Banco affects anyone with correspondent or payment links to Mexico. (3) **AML controls**: the fines published in July 2025 show what the CNBV penalises.",
          },
          {
            question:
              "How does CNBV's temporary management differ from standard enforcement?",
            answer:
              "Temporary management goes beyond a fine: the CNBV replaces the institution's administrative bodies and legal representatives to protect savers and creditors, as it did at CI Banco and Intercam Banco in June 2025. A fine leaves existing management in place. In CI Banco's case the intervention ended in October 2025, when its licence was revoked at the shareholders' request.",
          },
        ],
        sourceLinks: [
          {
            label: "CNBV Official Website",
            url: "https://www.gob.mx/cnbv",
            description:
              "CNBV communications, rules and reports (Spanish)",
          },
        ],
        crossLinks: buildCrossLinks(
          "CNBV",
          "Comisión Nacional Bancaria y de Valores",
          "Compare CNBV's anti-money laundering fines, temporary management powers and supervision model with the UK baseline.",
        ),
      };
    case "CMF":
      return {
        eyebrow: "Chile integrated financial market supervision intelligence",
        introduction:
          "Chile's Comisión para el Mercado Financiero (CMF) operates as Latin America's first integrated financial supervisor, established in 2019 to oversee securities, insurance, and banking markets under unified regulatory framework. The CMF supervises approximately 2,400 entities across Chile's financial sector (23 banks including 6 systemically important institutions, 50 insurance companies, 1,900+ securities market entities) with mandate encompassing prudential supervision, market conduct oversight, and financial market development. In August 2025, CMF imposed its largest penalty—UF 60,000 (approximately USD $2.4 million) against LarrainVial Activos fund manager for inducing investors through deceptive practices involving overvalued fund assets, demonstrating willingness to pursue both corporate entities and individual executives (general manager fined UF 15,000, five directors UF 5,000 each). Chile's Unidad de Fomento (UF) penalty system ensures inflation-adjusted enforcement, with Basel III implementation requiring systemically important banks to maintain additional core equity (1%-1.75%).",
        executiveSummary: [
          "**Integrated Supervision Architecture:** CMF consolidates banking, securities, insurance supervision under single regulator since 2019, supervising 2,400+ entities including 6 systemically important banks (Banco de Chile, BCI, Banco del Estado, Itaú, Santander-Chile, Scotiabank) with enhanced capital requirements 1%-1.75% above standard ratios",
          "**UF-Denominated Enforcement System:** All penalties measured in Unidades de Fomento (inflation-indexed units, 1 UF ≈ USD $40 as of March 2025), ensuring economic deterrent value maintained over time—largest 2025 penalty UF 60,000 ($2.4M USD) against LarrainVial for fund asset overvaluation and investor deception",
          "**2024-2025 Regulatory Priorities:** Open Finance System implementation, Basel III capital standards phase-in (75% by December 2024), Financial Resiliency Act deployment, conduct standards for banks/insurers/fund managers, parametric insurance regulation—CMF active in IOSCO, ASBA, Basel Committee positioning Chile as Latin American financial integration leader",
        ],
        sections: [
          {
            heading: "Why CMF Matters & 2024-2025 Enforcement Priorities",
            intro:
              "Latin America's first integrated supervisor (2019), UF inflation-indexed penalty system, and Open Finance/Basel III leadership make CMF relevant beyond Chile for integrated supervision insights and LATAM regulatory direction.",
            paragraphs: [
              "**Integrated Supervision & UF Penalty Innovation:** CMF consolidated banking, securities, insurance (2,400+ entities, 6 systemically important banks) reducing regulatory arbitrage, enabling cross-sector risk identification. UF (Unidad de Fomento) inflation-indexed penalties ensure deterrent value maintained regardless of peso devaluation/inflation. 1 UF ≈ $40 USD (March 2025), adjusts daily per CPI. System: UF 700 simplified procedures vs UF 60,000+ ordinary (largest 2025: LarrainVial UF 60,000/$2.4M for fund asset overvaluation). International relevance: template for jurisdictions facing currency volatility/high inflation preserving enforcement impact.",
              "**2024-2025 Priorities & Regional Leadership:** LarrainVial UF 60,000 (inducing investors via deceptive practices, overvalued fund assets), insider trading UF 14,000 total (Felipe Navarrete director + sisters tippees, criminal referrals), reporting failures UF 3,720 (Santander, COOPEUCH debtor registry; 13 fund managers Article 94). IOSCO, ASBA, Basel Committee participation positions CMF as LATAM standard-setter. Open Finance implementation, Basel III capital standards (75% December 2024), parametric insurance frameworks preview regional CVM (Brazil), CNBV (Mexico), Superfinanciera (Colombia) approaches.",
              "**Fund Management & Insider Trading Enforcement:** LarrainVial demonstrates priorities: accurate asset valuation for illiquid/distressed holdings, conflicts of interest in related-party transactions, investor protection from misrepresentation. Navarrete case (traced information through family, dual administrative/criminal approach) shows capability to pursue directors, tippees during corporate transactions. UK fund managers with Chile exposure: validate valuation policies, insider lists, information barriers.",
            ],
          },
          {
            heading: "Monitoring & Compliance Integration",
            bullets: [
              "**Quarterly Review:** www.cmfchile.cl/portal/prensa/ for major enforcement (Comunicados de Prensa—Spanish). Q1-Q2 annual reports: statistics, priorities. CMF 2024-2025 Regulatory Plan outlines upcoming initiatives. English navigation available but detailed rulings Spanish-only—local counsel for direct exposure.",
              "**Publication Structure:** High-profile cases receive press releases (UF amounts, legal basis, individual sanctions). Administrative proceedings: formal Resoluciones. Enforcement archive chronological (www.cmfchile.cl/portal/principal/613/)—manual review for themes. Major cases may receive English summaries via LATAM financial press.",
              "**Fund Compliance (LarrainVial Lessons):** Accurate valuation for illiquid assets (treating deteriorated loans as equity = violation), related-party transaction protocols preventing conflicts, marketing material accuracy (misleading institutional participation info = violation). Review: valuation policies, fiduciary duty frameworks, disclosure accuracy.",
              "**Insider Trading Benchmarking:** Navarrete UF 10,000 + sisters UF 2,000 each + criminal referrals (Articles 60(E), (G), (H) Securities Market Law) demonstrate family network tracing, dual administrative/criminal approach. Validate: insider lists, personal account dealing restrictions, information barriers for M&A/corporate transactions.",
            ],
          },
        ],
        signals: [
          {
            title: "LarrainVial Fund Manager UF 60,000—Largest 2024-25 Penalty",
            detail:
              "August 2025 CMF imposed UF 60,000 (~$2.4M) on LarrainVial Activos + UF 8,000 on STF Capital for inducing investors via deceptive practices: overvaluing Capital Estructurado I fund assets (treating deteriorated loans as equity), acquiring impaired debt without risk discounts, breaching fiduciary duties, misleading institutional participation information. Individual sanctions: former general manager UF 15,000, five directors UF 5,000 each, STF general manager UF 8,000. Demonstrates CMF pursues corporate entities + individual executives. Signals: fund asset valuation accuracy, conflicts of interest, investor protection from misrepresentation top priorities. Watch for heightened fund management supervision 2025-2026.",
          },
          {
            title: "Insider Trading with Criminal Referrals & Tippee Liability",
            detail:
              "CMF sanctioned Invercap director Felipe Navarrete UF 10,000 for purchasing CAP stock with material nonpublic information (Invercap's planned 6.77% CAP acquisition, December 2020). Navarrete disclosed to sisters Ruth and Anamaría Navarrete (January 2021)—each fined UF 2,000 as tippees, same-day stock purchases. CMF reported Navarrete to Public Prosecutor for criminal violations (Articles 60(E), (G), (H) Securities Market Law). Demonstrates: (1) capability to trace information flows through family networks, (2) dual administrative/criminal enforcement, (3) willingness to sanction primary insiders + tippees. Signals enhanced director trading scrutiny during corporate transactions.",
          },
        ],
        boardQuestions: [
          "Chile funds/investors: Reviewed fund asset valuation for illiquid/distressed assets, conflicts of interest protocols, marketing accuracy (LarrainVial UF 60,000 for investor deception)?",
          "Understand CMF insider trading capability (Navarrete traced family network, UF 14,000, criminal referrals)—personal account dealing, information barriers adequate for Articles 60(E), (G), (H)?",
          "Chile operations: Meeting CMF reporting obligations (debtor registry for banks, Article 94 for fund managers) given UF 3,720 sanctions across 15 entities (2023-2024)?",
        ],
        takeaways: [
          "Integrated supervision model—LATAM's first consolidated banking/securities/insurance (2019) demonstrates unified prudential/conduct oversight, cross-sector risk identification",
          "UF inflation-indexed penalties—measured in Unidades de Fomento (1 UF ≈ $40, daily CPI adjustment) maintain deterrent value regardless of inflation; template for currency-volatile jurisdictions",
          "LATAM regulatory preview—Open Finance, Basel III, parametric insurance often set precedent for regional CVM (Brazil), CNBV (Mexico), Superfinanciera (Colombia)",
        ],
        faqs: [
          {
            question:
              "How does CMF's UF (Unidad de Fomento) penalty system work?",
            answer:
              "CMF measures penalties in Unidades de Fomento (UF), inflation-indexed units adjusted daily per Consumer Price Index. 1 UF ≈ $40 USD (March 2025), so UF 10,000 = $400,000. System ensures economic deterrent maintained regardless of peso devaluation/inflation. Simplified procedures: up to UF 700 (~$28,000). Ordinary procedures: UF 60,000+ (LarrainVial $2.4M). **Practical implications:** (1) Inflation protection unlike fixed-currency fines, (2) Proportional calibration to firm size/violation, (3) Transparent historical comparison via standardized values. CMF uses UF for capital requirements, technical reserves, regulatory metrics. International firms: budgeting requires accounting for peso-dollar exchange AND CPI movements.",
          },
          {
            question:
              "Why monitor CMF for Latin American regulatory direction?",
            answer:
              "CMF participates in IOSCO, ASBA (Association of Banking Supervisors of the Americas), IAIS, Basel Committee—positioning Chile as LATAM standard-setter. 2024-2025 priorities often preview regional approaches: (1) Open Finance System implementation (broader LATAM adoption likely), (2) Basel III capital standards (75% December 2024 phase-in), (3) parametric insurance regulation (innovative framework). CMF's integrated supervision model (2019, banking/securities/insurance consolidation) influences regional consolidation debates. Firms with LATAM strategies: CMF enforcement themes (fund valuation, insider trading, reporting) signal emerging regional priorities at CVM (Brazil), CNBV (Mexico), Superfinanciera (Colombia). IOSCO cooperation enables cross-border information sharing—CMF findings can inform peer regulator investigations.",
          },
        ],
        sourceLinks: [
          {
            label: "CMF Official Website",
            url: "https://www.cmfchile.cl/",
            description:
              "Primary source for enforcement communications (Comunicados), regulatory resolutions, annual reports, 2024-2025 Regulatory Plan—most content Spanish-only, English navigation available",
          },
          {
            label: "CMF 2024-2025 Regulatory Plan",
            url: "https://www.cmfchile.cl/portal/principal/613/w3-article-80862.html",
            description:
              "Forward-looking priorities including Open Finance System, Basel III implementation, Financial Resiliency Act, conduct standards—useful for compliance planning",
          },
        ],
        crossLinks: buildCrossLinks(
          "CMF",
          "Comisión para el Mercado Financiero",
          "Compare CMF's integrated supervision model, UF inflation-indexed penalties, and Latin American financial innovation leadership with the UK baseline.",
        ),
      };
    case "FDIC":
      return {
        eyebrow: "US state-chartered bank supervision intelligence",
        introduction:
          "The Federal Deposit Insurance Corporation (FDIC) operates as primary federal supervisor for approximately 3,200 state-chartered banks that are not Federal Reserve members, complementing OCC (national banks) and Federal Reserve (state member banks, holding companies) oversight. In 2024, FDIC issued 60-70 enforcement actions with particular focus on Bank Secrecy Act compliance (30+ actions across federal regulators), third-party risk management in fintech partnerships (consent orders against Piermont Bank, Sutton Bank, Thread Bank, Lineage Bank for banking-as-a-service unsafe practices), and consumer protection violations (1,275 violations identified, 470 Truth in Lending Act cases representing 37%). FDIC leadership signals 2025 supervisory recalibration emphasizing actual financial risks over process compliance, with plans to overhaul CAMELS rating implementation and adopt more permissive stance toward fintech/blockchain adoption while addressing 'debanking' practices affecting cryptocurrency sector.",
        executiveSummary: [
          "**Enforcement Volume & Focus:** 60-70 enforcement actions annually (2023-2024) including consent orders, civil money penalties, prohibition orders, deposit insurance terminations; 30+ BSA/AML actions across federal regulators in 2024 with deficient independent testing and inadequate training programs representing common violations",
          "**Fintech Third-Party Risk Management Crackdown:** February-May 2024 consent orders against Piermont Bank, Sutton Bank, Thread Bank, Lineage Bank for unsafe/unsound banking-as-a-service practices—inadequate internal controls and information systems commensurate with third-party relationship scope; implements June 2023 Interagency Guidance on Third-Party Relationships with complaints involving third-parties up 13% in 2024",
          "**Consumer Protection Enforcement:** 1,275 violations identified in 2024 examinations; Truth in Lending Act violations 470 cases (37% of total); Consumer Response Unit processed 26,451 complaints/inquiries (14% increase YoY); credit reporting disputes 18%, transaction errors 9%—97% of FDIC-supervised institutions received satisfactory or better consumer compliance ratings",
        ],
        sections: [
          {
            heading: "Why FDIC Matters & 2024 Enforcement Priorities",
            intro:
              "BaaS fintech partnership oversight, consumer protection (TILA/credit reporting), and deposit insurance authority across all insured institutions create comprehensive U.S. banking enforcement view complementing OCC/Federal Reserve.",
            paragraphs: [
              "**BaaS Crackdown & Third-Party Risk:** February-May 2024 consent orders against Piermont, Sutton, Thread, Lineage Banks for unsafe BaaS practices: inadequate fintech partner due diligence, insufficient third-party compliance monitoring, weak information systems aggregating partner activity, unclear outsourced function accountability. June 2023 Interagency Guidance implementation visible—third-party complaints up 13% (116 apparent violations 2024). UK firms partnering with U.S. banks for payment processing, card issuance, lending should validate partner bank third-party risk framework, particularly state non-member banks under direct FDIC supervision.",
              "**Consumer Compliance & BSA/AML Intensity:** 1,275 violations identified 2024—TILA 470 cases (37%, disclosure/APR calculation errors), credit reporting 18%, transaction errors 9%. 97% satisfactory consumer compliance ratings suggest examination-driven correction vs formal enforcement. 30+ BSA/AML actions 2024 (deficient independent testing, inadequate training programs common violations). Consumer Response Unit processed 26,451 complaints/inquiries (14% increase YoY). Complements CFPB primary consumer authority; FDIC examines state non-member banks for TILA, FCRA, ECOA.",
              "**Deposit Insurance Authority & Systemic View:** FDIC administers deposit insurance for ALL insured institutions regardless of charter (OCC national banks, Federal Reserve state members, FDIC state non-members)—creates overarching enforcement authority for deposit insurance violations affecting fund safety. FDIC enforcement (3,200 state non-member banks) + OCC + Federal Reserve provides complete U.S. banking picture.",
            ],
          },
          {
            heading: "Monitoring & Compliance Integration",
            bullets: [
              "**Monthly Database Review:** orders.fdic.gov/s/ for consent orders (BaaS banks, BSA/AML failures, consumer compliance). Subscribe to FDIC press release emails for real-time notifications. January-February: Consumer Compliance Supervisory Highlights annual statistics (violation types, complaint trends, priorities).",
              "**BaaS Partnership Due Diligence:** FDIC 2024 orders mandate: (1) third-party risk management proportional to complexity, (2) ongoing partner compliance monitoring, (3) information systems aggregating partner activity, (4) clear outsourced function accountability. Validate partner bank framework if state non-member (FDIC supervision). Request: third-party policies, recent examination findings, remediation status.",
              "**Consumer Compliance Benchmarking:** TILA 470 violations concentrate in disclosure accuracy, APR calculation, rescission rights. Credit reporting (18% complaints): FCRA accuracy, corrections, notifications. UK firms with U.S. consumer credit: validate disclosure templates, credit bureau processes, transaction error correction.",
              "**Regulatory Assignment:** FDIC supervises state-chartered non-Federal Reserve member banks. OCC: national banks. Federal Reserve: state members + ALL holding companies. Identify which regulator(s) supervise U.S. banking partners for appropriate enforcement monitoring.",
            ],
          },
        ],
        signals: [
          {
            title: "BaaS Consent Orders & Third-Party Risk (Feb-May 2024)",
            detail:
              "FDIC issued consent orders against Piermont Bank (Feb 26), Sutton Bank (Feb 1), Thread Bank (May 21), Lineage Bank for unsafe BaaS practices: inadequate controls commensurate with third-party risk, insufficient information systems monitoring fintech partners, weak due diligence on partner compliance. Implements June 2023 Interagency Guidance on Third-Party Relationships. Third-party complaints up 13% (116 violations 2024). Signals: (1) FDIC intensifying BaaS supervision, (2) banks cannot outsource compliance accountability, (3) information systems must aggregate partner activity. Watch for additional BaaS enforcement 2025-2026.",
          },
          {
            title: "BSA/AML Wave & Consumer Compliance Concentration (2024)",
            detail:
              "30+ BSA/AML actions across federal regulators (FDIC, OCC, Federal Reserve)—deficient independent testing, inadequate training programs common violations. FDIC institutions cited for: insufficient transaction monitoring, weak customer due diligence, ineffective SAR, poor AML governance. 1,275 consumer compliance violations 2024: TILA 470 (37%, APR calculation/disclosure errors), credit reporting 18%, transaction errors 9%. Despite violations, 97% institutions received satisfactory ratings—suggests examination-driven correction. Signals: BSA/AML top priority across regulators; independent testing must be truly independent; consumer violations concentrated in TILA/FCRA. Watch for repeat violator enforcement.",
          },
        ],
        boardQuestions: [
          "U.S. bank fintech partnerships (BaaS, payments, embedded finance): Partner bank third-party risk framework meets June 2023 Interagency Guidance (particularly state non-members under FDIC supervision)?",
          "U.S. consumer credit operations: TILA disclosures, credit bureau reporting, transaction error processes aligned with FDIC 2024 patterns (470 TILA, 18% reporting, 9% transaction errors)?",
          "Identified which regulator(s) supervise U.S. banking partners (FDIC state non-members, OCC national banks, Federal Reserve state members/holding companies)?",
        ],
        takeaways: [
          "BaaS partnership risk—Feb-May 2024 consent orders (Piermont, Sutton, Thread, Lineage) mandate third-party risk management, partner monitoring, oversight systems; complaints up 13%",
          "Consumer compliance patterns—470 TILA violations (37% 2024), 18% credit reporting, 9% transaction errors benchmark disclosure accuracy, FCRA compliance",
          "Completes U.S. banking picture—3,200 state non-member banks + deposit insurance authority across all insured institutions (OCC national, Federal Reserve state members, FDIC state non-members)",
        ],
        faqs: [
          {
            question:
              "How do FDIC, OCC, and Federal Reserve banking supervision differ?",
            answer:
              "U.S. 'dual banking system' by charter/membership: (1) **OCC**: Nationally-chartered banks and federal savings associations (~1,000 institutions)—'National Association' or 'N.A.' in name signals OCC supervision. (2) **Federal Reserve**: State-chartered banks joining Federal Reserve System PLUS ALL bank holding companies—holding company authority makes Federal Reserve consolidated supervisor for largest institutions. (3) **FDIC**: State-chartered banks NOT in Federal Reserve System (~3,200 institutions)—state banks choosing non-membership get FDIC federal supervision. Jurisdictions rarely overlap: state banks choose membership (Federal Reserve) or not (FDIC); national banks always OCC. All maintain FDIC deposit insurance, but examination authority distinct.",
          },
          {
            question:
              "Why monitor FDIC for BaaS/fintech partnership compliance?",
            answer:
              "Feb-May 2024 consent orders against Piermont, Sutton, Thread, Lineage Banks demonstrate FDIC BaaS enforcement intensity. Common deficiencies: inadequate third-party risk management, insufficient fintech partner monitoring, weak information systems aggregating partner activity, unclear outsourced function accountability. June 2023 Interagency Guidance (FDIC, OCC, Federal Reserve) requires sound third-party risk management across lifecycle. Third-party complaints up 13% (116 violations 2024). UK firms partnering with U.S. banks for payments, lending, card issuance should validate partner bank framework—particularly state non-members under direct FDIC supervision. Request: third-party policies, recent examination findings, remediation status.",
          },
        ],
        sourceLinks: [
          {
            label: "FDIC Enforcement Decisions and Orders Database",
            url: "https://orders.fdic.gov/s/",
            description:
              "Real-time searchable database of consent orders, civil money penalties, prohibition orders, deposit insurance terminations—freely accessible, no registration required",
          },
          {
            label: "FDIC Consumer Compliance Supervisory Highlights",
            url: "https://www.fdic.gov/news/financial-institution-letters/",
            description:
              "Annual publication (January-February) with comprehensive consumer compliance statistics, violation trends, supervisory focus areas—published as Financial Institution Letter (FIL)",
          },
        ],
        crossLinks: buildCrossLinks(
          "FDIC",
          "Federal Deposit Insurance Corporation",
          "Compare FDIC's BaaS fintech enforcement, consumer compliance focus, and state non-member bank supervision with the UK baseline.",
        ),
      };
    case "FRB":
      return {
        eyebrow: "US Federal Reserve banking supervision intelligence",
        introduction:
          "The Federal Reserve Board operates as primary regulator of bank holding companies and state-chartered banks that are Federal Reserve members, serving as consolidated supervisor for the nation's largest financial institutions through exclusive federal jurisdiction over holding company structures. In 2024, the Federal Reserve completed 58 formal enforcement actions with $372 million in civil money penalties, with AML/BSA compliance among the issues (including cease and desist orders against state banks), operational resilience (Citigroup $60.6 million penalty for violating 2020 enforcement action on data quality management failures), and supervisory ratings (about two-thirds of large institutions were less than satisfactory in at least one LFI component in 2023 and 2024, though by end 2025 most were satisfactory across all three). Late 2025 supervisory focus shifts toward material financial risks affecting safety and soundness, complementing OCC's national bank oversight and FDIC's state non-member supervision.",
        executiveSummary: [
          "**Enforcement Volume & Penalties:** 58 formal enforcement actions and 113 informal actions in 2024; $372,065,956 in civil money penalties assessed; 316 state member bank examinations, 2,894 bank holding company inspections, 120 savings and loan holding company inspections completed",
          "**Major Institution Operational Resilience:** July 2024 Citigroup $60.6 million penalty for violating 2020 enforcement action following 2023 Federal Reserve Bank of New York examination identifying ongoing data quality management deficiencies and ineffective compensating controls—concurrent with OCC $75 million penalty against Citibank demonstrates Federal Reserve willingness to escalate enforcement against systemically important institutions failing remediation",
          "**AML/BSA Compliance:** A November 2024 cease and desist order against Small Business Bank of Lenexa, Kansas, cited new and continuing BSA/AML deficiencies and required work on the compliance officer role, independent testing and suspicious activity monitoring",
        ],
        sections: [
          {
            heading: "Why Federal Reserve Matters & 2024 Enforcement",
            intro:
              "Exclusive jurisdiction over ALL bank holding companies (regardless of subsidiary charter) and 8 U.S. G-SIBs creates consolidated supervisory view with group-wide control expectations.",
            paragraphs: [
              "**Holding Company & G-SIB Supervision:** Federal Reserve supervises all holding companies regardless of subsidiary charter (national bank→OCC, state member→FRB, state non-member→FDIC, but holding company always FRB). 8 G-SIBs: JPMorgan Chase, Bank of America, Citigroup, Wells Fargo, Goldman Sachs, Morgan Stanley, BNY Mellon, State Street. Enhanced prudential standards: higher capital/liquidity buffers, resolution planning (living wills), stress testing (CCAR/DFAST), single-counterparty limits. Citigroup $60.6M (July 2024) for violating 2020 enforcement action demonstrates escalation against G-SIBs failing multi-year remediation.",
              "**2024 Priorities:** 58 formal actions, $372M penalties. Citigroup $60.6M (data quality/risk governance—concurrent with OCC $75M against Citibank). A November 2024 BSA/AML cease and desist order against a Kansas state member bank. Ratings: about two-thirds of large institutions were less than satisfactory in at least one LFI component in 2023 and 2024; by end 2025 most were satisfactory across all three. Post-SVB reforms emphasize uninsured deposit concentrations, interest rate risk, social media-driven flight.",
            ],
          },
          {
            heading: "Monitoring & Compliance Integration",
            bullets: [
              "**Quarterly Database Review:** www.federalreserve.gov/supervisionreg/enforcementactions.htm for holding company capital planning, state member BSA/AML, G-SIB operational resilience violations. Supervision and Regulation Report: published twice a year (for example December 2025 and June 2026).",
              "**Citigroup Escalation Model:** Initial 2020 consent order → 2023 NY Fed exam finds ongoing deficiencies → July 2024 $60.6M penalty. Lessons: remediation must address root causes (compensating controls insufficient), consent order violations trigger monetary penalties at G-SIBs.",
              "**Capital/Liquidity Benchmarking:** By end 2025 most large institutions were satisfactory across all three LFI components, after about two-thirds fell short on at least one in 2023 and 2024. CCAR/DFAST stress testing evaluates capital adequacy. Monitor for enforcement against repeat stress testing deficiencies (post-SVB liquidity/interest rate risk focus).",
              "**Complement OCC/FDIC:** Federal Reserve (holding companies + state member banks) + OCC (national banks) + FDIC (state non-member) provides complete U.S. banking enforcement picture. Holding company consolidated view reveals group-wide expectations vs bank-level focus.",
            ],
          },
        ],
        signals: [
          {
            title: "Citigroup $60.6M Escalation & G-SIB Operational Resilience",
            detail:
              "July 2024 Citigroup $60.6M penalty for violating 2020 enforcement action (data quality/risk governance). 2023 NY Fed exam found ongoing deficiencies, ineffective compensating controls. Concurrent OCC $75M against Citibank. Demonstrates: Federal Reserve escalates against G-SIBs failing multi-year remediation, compensating controls insufficient if root causes unresolved, holding company + bank parallel penalties. Watch for further action if remediation stalls.",
          },
          {
            title: "BSA/AML Orders & Large Bank Ratings",
            detail:
              "A November 2024 order against Small Business Bank (Kansas) cited new and continuing BSA/AML deficiencies. In June 2026 the Federal Reserve reported that most large institutions were satisfactory across all three LFI components at end 2025, with remaining weaknesses including capital planning and liquidity, operational resilience and BSA/AML. Watch uninsured deposits, interest rate risk and fast deposit flight.",
          },
        ],
        boardQuestions: [
          "For U.S. bank holding company/G-SIB operations: Do operational resilience, data quality, technology risk controls meet Federal Reserve expectations (Citigroup $60.6M for violating multi-year remediation)?",
          "Understand Federal Reserve escalation (consent order → exam → penalty if non-compliance)? Do remediation processes address root causes vs compensating controls (proved insufficient at Citigroup)?",
          "For CCAR/DFAST firms: Validated capital planning, liquidity risk management, governance adequacy, given the weaknesses supervisors still report at some large institutions?",
        ],
        takeaways: [
          "Monitor Federal Reserve for holding company consolidated supervision—ALL bank holding companies under FRB jurisdiction regardless of subsidiary charter (complements OCC/FDIC bank-level oversight)",
          "Citigroup $60.6M escalation demonstrates Federal Reserve imposes monetary penalties on G-SIBs failing multi-year remediation (concurrent with OCC $75M against Citibank subsidiary)",
          "Most large institutions were satisfactory across all three LFI components at end 2025, but supervisors still report liquidity, resilience and BSA/AML weaknesses at some",
        ],
        faqs: [
          {
            question:
              "How do Federal Reserve, OCC, and FDIC supervision differ?",
            answer:
              "U.S. banking divides by charter and structure: **OCC** supervises national banks and federal savings associations (961 at September 2025). **FDIC** supervises state non-member institutions (2,772 at September 2025) and runs deposit insurance. **Federal Reserve** supervises state member banks PLUS ALL bank holding companies regardless of subsidiary charter. Large banks face multiple regulators: subsidiary examined by OCC/FDIC for safety/soundness, holding company by Federal Reserve for consolidated supervision. Federal Reserve's unique holding company authority makes it consolidated supervisor for 8 G-SIBs (JPMorgan Chase, Bank of America, Citigroup, Wells Fargo, Goldman Sachs, Morgan Stanley, BNY Mellon, State Street) conducting capital planning, stress testing, resolution planning at enterprise level.",
          },
          {
            question:
              "Why monitor Federal Reserve if my firm isn't a U.S. bank?",
            answer:
              "Federal Reserve enforcement reveals group-wide control expectations at G-SIBs with UK operations. Citigroup $60.6M (data quality/risk governance) concurrent with OCC $75M against Citibank demonstrates parent holding company + subsidiary parallel enforcement. JPMorgan, Bank of America, Goldman Sachs, Morgan Stanley operate in London—Federal Reserve operational resilience, capital planning, liquidity standards apply enterprise-wide. UK firms with U.S. intermediate holding companies (IHC requirement for foreign banks with $50B or more in US non-branch assets) face direct Federal Reserve supervision. BSA/AML, capital stress testing and technology risk themes are useful comparators.",
          },
        ],
        sourceLinks: [
          {
            label: "Federal Reserve Enforcement Actions Database",
            url: "https://www.federalreserve.gov/supervisionreg/enforcementactions.htm",
            description:
              "Chronological archive of formal actions (cease and desist orders, civil money penalties, prohibition orders) with full-text documents—real-time updated, freely accessible",
          },
          {
            label: "Federal Reserve Supervision and Regulation Report",
            url: "https://www.federalreserve.gov/publications/supervision-and-regulation-report.htm",
            description:
              "Twice-yearly report on banking system conditions and supervisory developments; annual enforcement and examination counts are in the Board's Annual Report",
          },
        ],
        crossLinks: buildCrossLinks(
          "FRB",
          "Federal Reserve Board",
          "Compare Federal Reserve's holding company consolidated supervision, G-SIB enforcement, and liquidity risk management focus with the UK baseline.",
        ),
      };
    case "CSRC":
      return {
        eyebrow: "China securities and futures regulatory intelligence",
        introduction:
          "The China Securities Regulatory Commission (CSRC) operates as China's primary securities and futures regulator, functioning as government agency directly under the State Council since 2023 institutional upgrade absorbing corporate bond issuance approval authority from National Development and Reform Commission. In 2024, CSRC demonstrated intensified enforcement escalation: 739 cases handled (up from 717 in 2023), 592 punishment decisions issued, aggregate penalties reaching ¥15.3 billion yuan (approximately $2.13 billion)—139% increase from ¥6.39 billion in 2023. The landmark May 2024 Evergrande enforcement imposed ¥4.18 billion yuan ($577 million) on Hengda Real Estate Group for inflating revenue by ¥564 billion yuan across 2019-2020 (50-78.5% overstatement), with founder Hui Ka Yan receiving ¥47 million fine and lifetime market ban. CSRC's October 2024 quantitative trading regulation (effective October 8) requires 'reporting before trading' for algorithmic strategies, mandatory disclosure of account/financial/trade/software information, addressing high-frequency trading risks.",
        executiveSummary: [
          "**Enforcement Intensity Doubling:** 739 cases handled in 2024 (vs 717 in 2023), 592 punishment decisions, ¥15.3 billion yuan ($2.13B USD) aggregate penalties representing 139% increase from ¥6.39 billion in 2023; financial fraud focus generated 658 cases with ¥11 billion yuan ($1.52B USD) fines in first 10 months 2024",
          "**Evergrande Landmark Enforcement (May 2024):** ¥4.18 billion yuan ($577M USD) fine against Hengda Real Estate Group for inflating revenue ¥213.99 billion (50% in 2019) and ¥350 billion (78.5% in 2020) plus failure to disclose annual results, lawsuits, outstanding debts; founder Hui Ka Yan ¥47 million fine and lifetime market ban—strictest penalty in China bond market regulatory history",
          "**Quantitative Trading Regulation (October 8, 2024):** Comprehensive framework requiring 'reporting before trading' for quant traders with mandatory disclosure of account, financial, trade, software information; activities must not affect exchange system security or normal trading orders—addresses algorithmic/high-frequency trading risks with unprecedented transparency requirements",
        ],
        sections: [
          {
            heading: "Why CSRC Matters & 2024 Enforcement Priorities",
            intro:
              "Overseas listing jurisdiction (PRC companies + foreign underwriters file with CSRC), FCA-CSRC cooperation framework (MoU enables cross-border surveillance), supply chain risk (corporate fraud affects UK counterparties), and Mutual Recognition of Funds (Mainland-Hong Kong distribution) create direct relevance.",
            paragraphs: [
              "**Overseas Listing Jurisdiction & Evergrande Lessons:** PRC companies listing overseas must file with CSRC; sponsors/underwriters file within 10 days of engagement, annual reports by January 31. UK investment banks underwriting Chinese IPOs in London/New York/Hong Kong face direct CSRC exposure. Evergrande ¥4.18B (revenue inflation ¥564B across 2019-2020, 50-78.5% overstatement) + PwC ¥400M audit penalty demonstrate reputational/regulatory risk from fraudulent issuer association. Enhanced due diligence essential: independent financial verification beyond auditor, related-party transaction analysis, disclosure completeness validation.",
              "**2024 Enforcement Intensity & Corporate Fraud Detection:** 739 cases handled (vs 717 in 2023), 592 punishment decisions, ¥15.3B penalties (139% increase from ¥6.39B 2023). Financial fraud focus: 658 cases, ¥11B fines (first 10 months 2024). Systematic detection via double-random inspection policy (DRIP): provincial branches randomly audit 5%+ listed firms annually. Quantitative trading regulation (October 2024): 'reporting before trading' requires algorithmic strategy disclosure (account, financial, trade, software information) addressing HFT risks. May 2024 insider trading crackdown: 50+ arrests, cases exceeding ¥9B.",
              "**UK Firm Cross-Border Exposure:** (1) FCA-CSRC MoU enables information sharing for market abuse investigations—CSRC findings can trigger parallel UK enforcement. (2) Supply chain risk: Evergrande bankruptcy/defaults affecting international counterparties—UK firms with China subsidiaries/JVs should stress-test financial statements, related-party controls. (3) MRF cross-border funds: UK asset managers distributing via Hong Kong into Mainland face CSRC oversight of structures, restrictions, disclosures. CSRC maintains 67 bilateral MoUs globally for cross-border cooperation.",
            ],
          },
          {
            heading: "Monitoring & Compliance Integration",
            bullets: [
              "**Quarterly Review:** Monitor CSRC English website (www.csrc.gov.cn/csrc_en/) for major enforcement press releases. November-December: review annual statistics (cases, penalties, themes). English coverage: Global Times, China Daily financial sections. Granular details often Chinese-only—engage local counsel where direct exposure exists.",
              "**Overseas Listing Filing Compliance:** UK investment banks must ensure 10-day sponsor filing, January 31 annual reports. Evergrande ¥4.18B + PwC ¥400M penalties demonstrate reputational risk. Due diligence: independent financial verification, related-party analysis, disclosure completeness, beneficial ownership transparency.",
              "**China Subsidiary Governance:** CSRC's 658 fraud cases (¥11B fines) + DRIP audits (5%+ firms annually) signal detection capabilities. Validate: board independence, financial statement accuracy (revenue, assets, liabilities), related-party arms-length pricing, internal audit effectiveness. Request CSRC examination findings, remediation status.",
              "**Quantitative Trading Regulation:** October 2024 'reporting before trading' framework may preview UK FCA, EU ESMA HFT approaches. If operating China trading desks, ensure algorithmic strategy disclosure compliance.",
            ],
          },
        ],
        signals: [
          {
            title:
              "Evergrande ¥4.18B Revenue Inflation & Auditor Accountability",
            detail:
              "May 2024 CSRC fined Hengda Real Estate Group ¥4.18B ($577M) for inflating revenue ¥564B across 2019-2020 (50-78.5% overstatement), failure to disclose annual results, lawsuits, debts. Founder Hui Ka Yan: ¥47M fine + lifetime market ban. PwC: ¥400M penalty, 6-month ban for inadequate audit. Strictest China bond market penalty. Demonstrates: zero-tolerance for systemic disclosure fraud, C-suite accountability (lifetime bans), gatekeeper enforcement (auditor penalties). Corporate governance, financial statement accuracy, related-party disclosure top priorities. Watch property sector, systemically important company enforcement 2025-2026.",
          },
          {
            title:
              "Quantitative Trading Regulation & Insider Trading Crackdown",
            detail:
              "October 2024 CSRC implemented 'reporting before trading'—algorithmic traders must disclose account, financial, trade, software information before deployment. Addresses HFT risks, algorithmic manipulation, flash crash vulnerabilities. Unprecedented proprietary strategy transparency. May 2024 insider trading crackdown: 50+ arrests, cases exceeding ¥9B. Signals: (1) algorithmic trading heightened scrutiny, (2) HFT market manipulation enforcement priority, (3) exchange operational resilience protection. Watch enforcement against non-compliant quant funds, proprietary desks 2025.",
          },
        ],
        boardQuestions: [
          "For Chinese IPO underwriting: Enhanced due diligence addresses Evergrande lessons (independent financial verification, related-party analysis, disclosure completeness, beneficial ownership transparency)?",
          "China subsidiaries/supply chain: Validated financial statement accuracy, related-party controls given CSRC's 658 fraud cases (¥11B fines) and double-random inspection audits?",
          "China trading desks: Complied with October 2024 quantitative trading regulation ('reporting before trading', algorithmic strategy disclosure)?",
        ],
        takeaways: [
          "Corporate fraud intensity—¥15.3B penalties 2024 (139% increase), 658 cases, Evergrande ¥564B revenue inflation; stress-test China subsidiary/supplier financial statements",
          "Overseas listing filing compliance critical—PRC companies + foreign underwriters file with CSRC; Evergrande ¥4.18B, PwC ¥400M demonstrate reputational/regulatory risk",
          "Quantitative trading precedent—October 2024 'reporting before trading' algorithmic disclosure may preview UK FCA, EU ESMA HFT approaches",
        ],
        faqs: [
          {
            question:
              "Why monitor CSRC if my firm doesn't have China operations?",
            answer:
              "Four cross-border exposures: (1) **Overseas Listing Intermediaries**: UK investment banks underwriting Chinese IPOs in London/New York/Hong Kong must comply with CSRC filing (10-day sponsor filing, January 31 annual reports)—Evergrande ¥4.18B demonstrates reputational risk. (2) **FCA-CSRC MoU**: Cross-border surveillance coordination enables information sharing; CSRC market abuse findings can trigger parallel FCA investigations. (3) **Supply Chain Risk**: Major corporate fraud (Evergrande ¥564B revenue inflation) triggers defaults affecting UK firms with China subsidiaries/JVs/suppliers. (4) **MRF Cross-Border Funds**: UK asset managers distributing via Mutual Recognition of Funds face CSRC oversight. 2024 enforcement doubling (¥15.3B, 739 cases) elevates all exposures.",
          },
          {
            question:
              "How does CSRC's quantitative trading regulation compare to UK approaches?",
            answer:
              "CSRC's October 2024 'reporting before trading' framework requires unprecedented algorithmic strategy transparency (account, financial, trade, software information disclosure before deployment) addressing HFT risks. UK FCA currently uses MiFID II transaction reporting, algorithm testing/monitoring requirements, but no pre-deployment strategy disclosure. CSRC approach more prescriptive than UK principles-based regime. May preview EU ESMA, UK FCA evolution toward algorithmic transparency as HFT market manipulation concerns grow. China enforcement against non-compliant quant funds 2025 will test framework effectiveness—watch for lessons applicable to UK HFT oversight.",
          },
        ],
        sourceLinks: [
          {
            label: "CSRC Official Website (English)",
            url: "http://www.csrc.gov.cn/csrc_en/",
            description:
              "Primary source for major enforcement press releases, policy initiatives, annual statistics—granular case details often Chinese-only; rely on financial press (CNBC, Bloomberg) for English coverage of major cases",
          },
        ],
        crossLinks: buildCrossLinks(
          "CSRC",
          "China Securities Regulatory Commission",
          "Compare CSRC's corporate fraud enforcement intensity, quantitative trading regulation, and overseas listing jurisdiction with the UK baseline.",
        ),
      };
    case "FSCA":
      return {
        eyebrow: "South African conduct supervisory intelligence",
        introduction:
          "The Financial Sector Conduct Authority (FSCA) is South Africa's market conduct regulator under the Twin Peaks model introduced in April 2018, with prudential supervision handled by the Prudential Authority at the South African Reserve Bank. Its administrative penalties were R943 million in 2023/24, R119.8 million in 2024/25 and R2.8 billion in 2025/26. On 19 March 2024 the FSCA fined the late Markus Jooste, former Steinhoff chief executive, R475 million for publishing false financial statements between 2014 and the 2017 half year. In 2025/26 the Banxso case alone produced penalties of more than R2 billion. As at 1 December 2026 the FSCA had approved 350 of 595 crypto asset service provider licence applications.",
        executiveSummary: [
          "**Twin Peaks Conduct Mandate:** The FSCA oversees market conduct in financial services, including capital markets, collective investment schemes and retirement funds, while the Prudential Authority at the South African Reserve Bank handles prudential supervision",
          "**Penalty Totals:** R943 million in 2023/24, R119.8 million in 2024/25 and R2.8 billion in 2025/26. The 2023/24 total included R475 million on Markus Jooste; more than R2 billion of the 2025/26 total arose from the Banxso case",
          "**After the Grey List:** South Africa was on the FATF grey list from February 2023 until 24 October 2025. Its next FATF mutual evaluation was expected to start in the first half of 2026 and conclude in October 2027, so anti-money laundering controls still matter",
        ],
        sections: [
          {
            heading: "Why FSCA Matters",
            intro:
              "South Africa hosts the JSE and a large asset management sector, so FSCA enforcement matters to firms with South African clients, listings or investments.",
            paragraphs: [
              "**The JSE:** Companies listed on the JSE had a market capitalisation of R19 trillion at 31 December 2023, and there were 284 listed companies. The FSCA's R475 million penalty on Markus Jooste shows that publishing false financial statements can carry very large penalties.",
              "**Anti-Money Laundering in Asset Management:** The FSCA fined Ashburton Fund Managers R16 million, of which R6 million was suspended for three years, for a deficient risk management programme, customer due diligence failures and failure to screen clients against the targeted financial sanctions list. Asset managers should test their risk management and compliance programme, client due diligence and sanctions screening.",
              "**Crypto Asset Licensing:** The FSCA declared crypto assets financial products on 19 October 2022 and began licensing crypto asset service providers on 1 June 2023. As at 1 December 2026 it had received 595 applications, approved 350 and declined 24, and 145 had been withdrawn. Unlicensed activity is subject to enforcement.",
            ],
            bullets: [
              "Monitor the FSCA when your firm has South African clients, a JSE listing or South African asset management operations",
              "Use FSCA anti-money laundering cases to check your own controls: the Ashburton penalty covered the risk management programme, customer due diligence and sanctions screening",
              "Track crypto licensing: 350 crypto asset service provider applications had been approved as at 1 December 2026",
              "For Africa market entry, treat FSCA themes as South African expectations and check each other country separately",
            ],
          },
          {
            heading: "Enforcement Philosophy & Publication Structure",
            intro:
              "The FSCA can impose administrative penalties, debar individuals and suspend or withdraw licences under the Financial Sector Regulation Act 2017 and other financial sector laws. It publishes outcomes in press releases and an annual Regulatory Actions Report. Penalty totals move sharply with individual cases: R943 million in 2023/24, R119.8 million in 2024/25 and R2.8 billion in 2025/26.",
            paragraphs: [
              "**Publication Model:** The FSCA publishes press releases, enforcement matters and an annual Regulatory Actions Report covering April to March. Its annual report is tabled in Parliament in September and published online in October.",
              "**Recent Activity:** In 2025/26 the FSCA finalised 678 investigations, imposed R2.8 billion in penalties on 76 persons and entities, debarred 68 individuals, suspended 31 licences and withdrew 14. In 2023/24 it finalised 418 investigations, suspended 1,061 licences, 97% of them for missing statutory returns or unpaid levies, and debarred 156 individuals.",
            ],
          },
          {
            heading: "How to Use FSCA Intelligence Strategically",
            intro:
              "FSCA monitoring shows South African conduct, crypto licensing and anti-money laundering priorities.",
            paragraphs: [
              "**Quarterly Review:** Check FSCA press releases each quarter and read the annual Regulatory Actions Report for penalties, debarments and licence actions. Focus on market abuse, anti-money laundering, crypto licensing and unlicensed activity.",
              "**After the Grey List:** South Africa left the FATF grey list on 24 October 2025 and faces a further mutual evaluation concluding in 2027. Keep testing beneficial ownership checks, sanctions screening and suspicious transaction reporting.",
            ],
          },
        ],
        signals: [
          {
            title:
              "Jooste/Steinhoff Market Abuse Penalty R475 Million (March 2024)",
            detail:
              "On 19 March 2024 the FSCA fined the late Markus Jooste, former Steinhoff chief executive, R475 million for publishing false financial statements from 2014 to the 2017 half year, in breach of section 81(1)(a) and (b) of the Financial Markets Act. He had separately been fined R20 million for insider trading. On 24 February 2026 the FSCA also fined Stehan Grobler, a former Steinhoff executive, R358.75 million over the false statements; he has applied for reconsideration. Signal: senior individuals can be penalised years after the events.",
          },
          {
            title:
              "Ashburton FICA Penalty R16 Million for AML Failures (February 2024)",
            detail:
              "The FSCA fined Ashburton Fund Managers R16 million, of which R6 million was suspended for three years, for a deficient risk management programme, customer due diligence failures and failure to screen clients against the targeted financial sanctions list. Signal: asset managers should check that due diligence, including on legal persons and trusts, and sanctions screening work in practice.",
          },
          {
            title:
              "Crypto Asset Service Provider Licensing (350 Approvals at December 2026)",
            detail:
              "The FSCA began licensing crypto asset service providers on 1 June 2023. By 1 December 2026 it had approved 350 of 595 applications, opened 111 investigations into possible unlicensed businesses and, from April to November 2026, inspected 20 licensed providers with a focus on the Travel Rule, sanctions and customer due diligence. Signal: confirm that any crypto service to South African clients is licensed.",
          },
        ],
        boardQuestions: [
          "If the firm has South African operations, a JSE listing or South African clients: are we following FSCA penalties and licence actions, not just a single year's total?",
          "How do our due diligence, beneficial ownership checks and sanctions screening compare with the failures in the Ashburton case?",
          "For firms expanding in Africa: which expectations come from South African law alone, and which apply in the other countries we plan to enter?",
        ],
        takeaways: [
          "Penalty totals swing with large cases: R943 million in 2023/24, R119.8 million in 2024/25 and R2.8 billion in 2025/26",
          "The Ashburton R16M penalty shows what anti-money laundering failures look like: the risk programme, due diligence and sanctions screening",
          "Crypto providers serving South African clients need an FSCA licence; 350 applications had been approved by 1 December 2026",
        ],
        faqs: [
          {
            question:
              "How does South Africa's Twin Peaks model affect FSCA's enforcement approach compared to integrated regulators?",
            answer:
              "Twin Peaks splits regulation in two: the Prudential Authority at the South African Reserve Bank supervises safety and soundness, while the FSCA supervises market conduct, including fair treatment of customers. Firms may therefore deal with both. FSCA enforcement has included market abuse (the R475 million Jooste penalty) and anti-money laundering failures (the R16 million Ashburton penalty).",
          },
          {
            question:
              "Why monitor FSCA if firm has no direct South African operations?",
            answer:
              "Mainly for indirect exposure: (1) investments in JSE-listed companies, where the Steinhoff case shows the consequences of false financial statements; (2) South African clients or counterparties, whose licence and debarment status should be checked; (3) crypto services to South African clients, which need a licence; (4) anti-money laundering controls, where the Ashburton case is a useful test.",
          },
        ],
        sourceLinks: [
          {
            label: "FSCA Press Releases and Enforcement Announcements",
            url: "https://www.fsca.co.za/Latest-News/",
            description:
              "FSCA news and press releases on enforcement and licensing",
          },
          {
            label: "FSCA Regulatory Actions Reports",
            url: "https://www.fsca.co.za/",
            description:
              "Annual enforcement statistics on penalties, debarments, licence actions and investigations, listed under Publications and Resources",
          },
        ],
        crossLinks: buildCrossLinks(
          "FSCA",
          "Financial Sector Conduct Authority",
          "Compare FSCA's market abuse penalties, anti-money laundering supervision and crypto licensing with the UK baseline.",
        ),
      };
    case "FMANZ":
      return {
        eyebrow: "New Zealand conduct and climate disclosure leader",
        introduction:
          "New Zealand's Financial Markets Authority has secured significant penalties, including NZ$2.09M against two Oceania Natural defendants (July 2023, market manipulation) and NZ$3.6M against Cigna (December 2022, fair dealing). With 77 financial institutions newly licensed under Conduct of Financial Institutions (CoFI) regime (March 2025), FMA oversees NZ$123.1B in KiwiSaver assets and ~200 climate reporting entities—a broad remit for a small market. For compliance teams tracking APAC conduct regulation, climate disclosure leadership, and trans-Tasman cooperation with ASIC, FMA provides early regulatory signals particularly relevant as UK/EU firms assess proportionate supervision models.",
        executiveSummary: [
          "**Enforcement:** Cigna NZ$3.6M (December 2022), Vero NZ$3.9M and MAS NZ$2.1M (2023) for fair dealing; NZ$2.09M on two Oceania Natural defendants (2023, market manipulation). About NZ$215M in customer remediation from the FMA-RBNZ conduct and culture work (to June 2024)",
          "**CoFI Regime Launch:** 77 institutions licensed March 2025 (17 banks, 46 insurers, 14 non-bank deposit takers). Fair Conduct Programmes require treating consumers fairly—a significant change to conduct rules",
          "**Climate Disclosure Leadership:** ~200 Climate Reporting Entities filing annual statements with mandatory GHG emissions assurance (October 2024). First in Australasia, among first globally—FMA enforcing XRB Climate Standards",
          "**KiwiSaver & Twin Peaks:** NZ$123.1B in KiwiSaver at 31 March 2025 (3.39M members, 10.1% annual growth), 1,553 Financial Advice Providers at June 2025, Twin Peaks model (FMA conduct, RBNZ prudential). Trans-Tasman cooperation with ASIC via MoU",
        ],
        sections: [
          {
            heading: "Why FMA Matters Beyond New Zealand",
            intro:
              "FMA's regulatory innovation, climate disclosure leadership, and trans-Tasman cooperation create cross-border relevance despite modest market size.",
            paragraphs: [
              "**Conduct Regulation Innovation:** CoFI regime (March 2025) parallels UK FCA Consumer Duty (July 2023)—NZ's Fair Conduct Programme outcomes-focused supervision provides case studies for navigating similar obligations. Fair dealing penalties of NZ$9.6M (Cigna, Vero, MAS; December 2022 to November 2023) raise similar questions to UK pricing practices reviews and insurance value measures.",
              "**Climate Disclosure Precedent:** Mandatory climate statements (XRB standards, ISSB-aligned) with GHG emissions assurance from October 2024 make New Zealand an early adopter as EU CSRD and UK TCFD requirements roll out. About 200 entities were expected to report, and a bill before Parliament would narrow that group. The regime is relevant for UK/EU firms preparing similar disclosures.",
              "**Trans-Tasman Integration:** FMA-ASIC cooperation, Trans-Tasman Council on Banking Supervision, mutual recognition framework streamline regulation across Australia-New Zealand. ASIC Regulatory Guide 190 explains cross-border offers under mutual recognition. Divergent enforcement priorities (NZ fair dealing vs Australia DDO) create complexity for firms operating both jurisdictions. KiwiSaver's NZ$123.1B global investment footprint affects UK fund managers marketing to NZ institutions.",
            ],
          },
          {
            heading: "CoFI Regime & Strategic Priorities",
            bullets: [
              "**77 Licensed Institutions (March 2025):** Banks, insurers, non-bank deposit takers now subject to Fair Conduct Programmes. Active regulator producing ongoing guidance, engagement meetings, review publications",
              "**Financial Advice Access:** 9,197 financial advisers at June 2025. The FMA has opened a review into access to financial advice.",
              "**FinTech Sandbox Expansion:** On-ramp licensing supports innovation. Tokenisation insights published 2024. AI supervision (credit underwriting, pricing algorithms), digital advice/robo-advice framework development",
              "**Climate Enforcement:** Reporting began for periods starting from 1 January 2023, with mandatory emissions assurance from October 2024. Relief from scope 3 assurance runs to accounting periods ending before 31 December 2027. A bill before Parliament would narrow who must report",
              "**Sustainable Finance:** Class exemption for green/social/sustainability bonds eases market access. Parallels UK green taxonomy, EU SFDR frameworks—NZ implementation signals APAC ESG momentum",
            ],
          },
        ],
        signals: [
          {
            title: "Fair Dealing Enforcement Surge",
            detail:
              "NZ$9.6M in penalties from December 2022 to November 2023 (Cigna NZ$3.6M premium/cover misrepresentations, Vero NZ$3.9M multi-policy discount failures, MAS NZ$2.1M) demonstrate FMA prioritizing retail customer outcomes. NZ$215M joint remediation with RBNZ shows systemic focus over punitive fines. CoFI (March 2025) brought 77 licensed institutions under new conduct duties. Watch for: Fair Conduct Programme breaches, unfair pressure/tactics, products not meeting consumer requirements.",
          },
          {
            title: "Climate Disclosure Regime Changes",
            detail:
              "Climate statements under XRB Climate Standards (ISSB-aligned) need emissions assurance from October 2024. A bill before Parliament would narrow who must report, and the FMA has given no-action relief to some entities due to leave the regime. Watch for: scope 3 emissions verification failures, greenwashing asset management/banking products, transition planning inadequacy, assurance gaps.",
          },
          {
            title: "Market Manipulation & Insider Trading",
            detail:
              "Oceania Natural: NZ$2.09M on two defendants (2023) for market manipulation. Pushpay insider trading conviction (fine raised to NZ$200K on appeal, 2025). A former Heartland Bank accountant was sentenced for insider trading in April 2025. CBL Corporation NZ$5.78M + Peter Harris NZ$1.4M (continuous disclosure, Harris also undertook not to hold listed issuer or licensed insurer management roles). Watch for: continuous disclosure breaches, insider trading prosecutions, director ban enforceable undertakings.",
          },
        ],
        boardQuestions: [
          "If operations include APAC conduct frameworks, how does CoFI Fair Conduct Programme compare to UK Consumer Duty? Are consumer outcome metrics proactively monitored vs reactive complaint-driven?",
          "For climate reporting entities: Is the firm still within the regime, and prepared for mandatory GHG emissions assurance (from October 2024)? Scope 3 emissions methodology robust?",
          "Trans-Tasman exposure: Understand divergent FMA (fair dealing) vs ASIC (DDO product governance) priorities? Mutual recognition framework implications for cross-border products?",
          "KiwiSaver exposure: Do governance committees receive member services metrics (FMA supervises 1,553 advice providers and a NZ$123.1B KiwiSaver sector)?",
        ],
        takeaways: [
          "Conduct Innovation Testing Ground: CoFI Fair Conduct Programme (March 2025) parallels FCA Consumer Duty—NZ outcomes-focused supervision provides UK implementation case studies",
          "Climate Disclosure Precedent: Mandatory assurance October 2024 made New Zealand an early adopter; watch the bill that would narrow who reports",
          "Consumer Credit: the FMA took over credit regulation on 1 July 2026",
          "Trans-Tasman Complexity: FMA-ASIC divergent priorities (fair dealing vs DDO) create compliance complexity requiring monitoring of both regulators for Australia-NZ operations",
        ],
        faqs: [
          {
            question: "Why monitor FMA without New Zealand operations?",
            answer:
              "FMA offers a useful comparison for conduct frameworks. CoFI Fair Conduct Programme (March 2025) parallels UK FCA Consumer Duty (July 2023)—NZ outcomes provide insights. Climate disclosure leadership (mandatory assurance October 2024) is relevant to EU CSRD and UK TCFD implementation. Firms offering products across the Tasman should check both regimes. KiwiSaver held NZ$123.1B at 31 March 2025. IOSCO participation feeds international standards. Fair dealing penalties of NZ$9.6M (December 2022 to November 2023) show the focus on consumer harm.",
          },
          {
            question: "How does FMA compare to ASIC and FCA?",
            answer:
              "**vs ASIC:** Both Twin Peaks (conduct vs prudential separation). FMA fair dealing focus; ASIC DDO product governance. **vs FCA:** Both principles-based conduct regulators. FMA CoFI parallels FCA Consumer Duty (similar timing). FMA climate reporting has required emissions assurance since October 2024, though its scope is being narrowed. FCA larger retail market scope; FMA concentrated KiwiSaver focus (NZ$123.1B, 3.39M members). The UK market is much larger.",
          },
          {
            question: "Best way to access FMA enforcement data?",
            answer:
              "Three channels: (1) **Enforcement Cases (fma.govt.nz/about-us/enforcement/cases):** Searchable database with case summaries, outcomes, penalties. (2) **Media Releases (fma.govt.nz/news/all-releases/media-releases):** Individual case announcements (Cigna NZ$3.6M, Vero NZ$3.9M, Oceania Natural NZ$2.09M). (3) **Financial Conduct Report (annual):** Strategic priorities, enforcement themes. Effective coverage: quarterly Enforcement Cases review + annual Financial Conduct Report review. CoFI regime (March 2025) creates new guidance publications—monitor for Fair Conduct Programme interpretation.",
          },
        ],
        sourceLinks: [
          {
            label: "FMA Enforcement Cases Database",
            url: "https://www.fma.govt.nz/about-us/enforcement/cases/",
            description:
              "Searchable enforcement outcomes with case summaries, penalties, violation types—includes the Oceania Natural market manipulation penalties and the NZ$3.5M Cigna fair dealing penalty",
          },
          {
            label: "FMA Financial Conduct Report 2026",
            url: "https://www.fma.govt.nz/assets/Reports/FMA-2026-Financial-Conduct-Report.pdf",
            description:
              "The FMA's regulatory priorities for 2026/27",
          },
        ],
        crossLinks: buildCrossLinks(
          "FMANZ",
          "Financial Markets Authority (New Zealand)",
          "Compare FMA's conduct regulation innovation, climate disclosure leadership, and proportionate supervision with the UK baseline.",
        ),
      };
    case "CMASA":
      return {
        eyebrow: "Saudi Vision 2030 capital markets transformation",
        introduction:
          "Saudi Arabia's Capital Market Authority oversees $2.7T Tadawul (largest MENA exchange, 62% regional market cap) undergoing unprecedented transformation via Vision 2030. February 2026 full market opening removes all foreign investor qualifications, enabling direct UK access to market that previously required $500M AUM thresholds. CMA delivered 171 enforcement decisions in 2024 (40% increase 2022-24), distributing SAR 389M ($104M) compensation to 921 investors while prosecuting record social media manipulation (SAR 11.1M) and insider trading (SAR 4.8M) cases. For compliance teams monitoring MENA expansion, IPO pipelines (60 approvals 2024), or IOSCO cooperation, CMA enforcement and regulatory roadmap signal largest EM market opening since China Stock Connect.",
        executiveSummary: [
          "**Market Scale:** $2.7T market cap (463% growth since 2014), 62% MENA share, MSCI EM 4% weighting. 239 listed companies, 1,549 investment funds (1.72M subscribers, 47% YoY growth), SAR 663.5B sukuk/debt",
          "**February 2026 Opening:** Removes all foreign investor qualifications (previously $500M AUM threshold). Direct UK access to largest MENA market, parallels China Stock Connect significance",
          "**Enforcement Intensity:** 171 decisions 2024 (40% increase 2022-24), SAR 389M compensation (921 beneficiaries). Major cases: SAR 11.1M social media manipulation (17 stocks), SAR 4.8M insider trading, 250-person mass referral to prosecutors",
          "**Vision 2030 Integration:** Financial Sector Development Program targets non-oil diversification. 60 IPO approvals 2024 (36.4% increase), fintech doubling by 2026, ESG debt guidelines May 2025. CMA positioning Riyadh as regional financial hub",
        ],
        sections: [
          {
            heading: "Why CMA Matters for UK/International Firms",
            intro:
              "Vision 2030 economic transformation, February 2026 market opening, and enforcement sophistication create strategic MENA access point.",
            paragraphs: [
              "**Unprecedented Market Access (February 2026):** Removal of foreign investor qualifications represents largest EM opening in recent history—comparable to China Stock Connect. UK asset managers, pension funds can now directly access $2.7T market (previously required $500M AUM or complex swap structures). MSCI EM 4% weighting (6th largest) makes Saudi unavoidable for MENA-focused portfolios. Foreign ownership: SAR 423B (11% free float), up 10.1% from 2023.",
              "**Vision 2030 Pipeline:** $1T+ public investment in non-oil sectors (renewable energy, tourism, entertainment, technology). Privatization pipeline (Saudi Aramco, water utilities, airports, healthcare). Mega-projects requiring international financing: NEOM ($500B), Red Sea Project, Qiddiya. 60 IPO approvals 2024 (36.4% increase)—creates mandates for UK investment banks. Asset management distribution partnerships (1,549 funds, 1.72M subscribers).",
              "**Enforcement & Regulatory Convergence:** 40% enforcement increase (2022-24), IOSCO MMoU participation, digital-era focus (SAR 11.1M social media manipulation, unlicensed Telegram advisors) demonstrate maturity comparable to developed markets. Cross-border cooperation with FCA, SEC, ESMA via IOSCO framework. UK firms with Saudi subsidiaries face CMA jurisdiction—social media marketing enforcement affects digital strategies, advisory services require licensing regardless of delivery channel.",
            ],
          },
          {
            heading: "Strategic Priorities & Vision 2030 Context",
            bullets: [
              "**Market Hub Positioning:** CMA 2024-26 plan targets regional/international frontrunner status. Increase foreign appeal (culminating February 2026 opening), deepen liquidity, diversify instruments. First Alternative Trading System license issued",
              "**Asset Management Expansion:** SAR 1T+ AUM milestone (20.9% growth 2024). Grow fund volumes/subscribers, enhance governance, fee transparency. 186 licensed capital market institutions (revenues SAR 17B, 29.6% YoY increase)",
              "**Fintech Ecosystem Scale:** Double fintech-licensed companies by end 2026. Digital transformation of capital market services, innovative products/platforms. Digital advisory/robo-advice framework development",
              "**Sukuk & Sustainable Finance:** ESG debt guidelines effective May 2025 (green, social, sustainability-linked instruments). Sukuk market SAR 663.5B (20.6% growth). Align with Saudi climate commitments, Vision 2030 sustainability goals",
              "**Investor Protection:** SAR 389M compensation 2024 (921 beneficiaries). Class action procedures, litigation timeframe reduction (5.5→4.4 months). Advanced surveillance for manipulation/insider trading. Zero-tolerance market misconduct (SAR 11.1M social media case)",
            ],
          },
        ],
        signals: [
          {
            title: "Social Media & Digital Channel Enforcement",
            detail:
              "SAR 11.1M fine (July 2024): Mohammed/Nawaf Alharbi manipulated 17 stocks via X platform posts 2019-2021. SAR 250K unlicensed Telegram advisor (October 2023-July 2024). Demonstrates CMA focus on digital-era violations—UK firms marketing Saudi securities via social media must implement robust compliance (monitoring X/Twitter, Telegram, LinkedIn), ensure advisory licenses cover digital delivery, document all client communications. Parallels global regulatory trend toward social media supervision.",
          },
          {
            title: "Vision 2030 IPO Pipeline & Privatization",
            detail:
              "60 IPO approvals 2024 (36.4% increase): 40 Parallel Market, 16 Main Market. 44 new listings completed. Privatization pipeline (Saudi Aramco, utilities, airports, healthcare) creates M&A advisory, underwriting, asset management opportunities. Financial Sector Development Program targets 65% private sector share (from current levels), 35% SME GDP contribution (from 20%). Watch for: IPO mandates, cross-border investment banking opportunities, project finance mega-projects (NEOM $500B), sustainable finance instruments (ESG guidelines May 2025).",
          },
          {
            title: "IOSCO Integration & Cross-Border Cooperation",
            detail:
              "CMA IOSCO Board member (re-elected 2016), MMoU party enables information exchange with FCA, SEC, ESMA. Participates: Growth/Emerging Markets, Secondary Markets, Market Intermediaries, Investment Management, Commodity Derivatives, Retail Investors committees. Watch for: cross-border enforcement cooperation (insider trading, market manipulation), regulatory convergence with UK standards via IOSCO principles, influence on international securities regulation (CMA positions feed IOSCO standards). February 2026 opening increases cross-border enforcement activity.",
          },
        ],
        boardQuestions: [
          "For MENA allocation strategies: Is firm prepared for February 2026 direct Saudi access (removal of $500M qualification)? Portfolio allocation to $2.7T market (MSCI EM 4%, 62% MENA)?",
          "If Saudi operations/subsidiaries: Understand CMA social media enforcement (SAR 11.1M manipulation case)? Robust digital marketing compliance (X/Twitter, Telegram monitoring), advisory licensing covers all channels?",
          "Vision 2030 pipeline visibility: Tracking 60 IPO approvals 2024 (36.4% YoY increase), privatization mandates, mega-projects (NEOM $500B)? ESG debt guidelines May 2025 readiness?",
          "IOSCO cooperation implications: CMA MMoU enables FCA information exchange—cross-border enforcement risk for UK-Saudi operations? Regulatory convergence via IOSCO principles?",
        ],
        takeaways: [
          "Largest EM Opening: February 2026 removal of foreign qualifications comparable to China Stock Connect—UK firms gain direct $2.7T market access (previously $500M AUM threshold)",
          "Vision 2030 Transformation: $1T+ non-oil investment, privatization pipeline, 60 IPO approvals 2024—creates investment banking, M&A advisory, asset management opportunities for UK firms",
          "Enforcement Sophistication: 40% increase 2022-24, IOSCO MMoU, digital-era focus (social media manipulation, unlicensed Telegram) demonstrate regulatory maturity—cross-border cooperation with FCA",
          "Regional Hub Strategy: CMA positioning Riyadh as MENA financial center (62% regional market cap)—impacts regional strategies, unavoidable for MENA-focused portfolios",
        ],
        faqs: [
          {
            question: "Why monitor CMA despite geographic distance?",
            answer:
              "Three factors: (1) **February 2026 market opening** removes all foreign qualifications—UK asset managers/pension funds gain direct $2.7T access (previously $500M AUM threshold). Largest EM opening since China Stock Connect. (2) **Vision 2030 transformation**: $1T+ non-oil investment (renewable energy, tourism, tech), privatization pipeline, mega-projects (NEOM $500B) create IPO mandates, M&A advisory, project finance opportunities. 60 IPO approvals 2024 (36.4% YoY increase). (3) **Enforcement sophistication**: 40% increase 2022-24, IOSCO MMoU (FCA information exchange), digital-era violations (SAR 11.1M social media manipulation) demonstrate maturity. UK firms with Saudi subsidiaries face CMA jurisdiction.",
          },
          {
            question: "How does CMA compare to other MENA regulators?",
            answer:
              "CMA supervises $2.7T market (62% MENA share)—dwarfs other regional regulators. **vs UAE DFSA/FSRA:** CMA larger scale, Vision 2030 state backing, February 2026 opening creates competitive advantage. DFSA/FSRA focus on Dubai/ADGM financial free zones. **vs Egypt EGX:** CMA $2.7T vs Egypt ~$30B market cap—Saudi dominance overwhelming. **Regional leadership:** IOSCO Board member, MSCI EM 4% (6th largest), 186 licensed institutions (SAR 17B revenues). Vision 2030 positioning Riyadh as alternative to Dubai/Bahrain financial centers. CMA enforcement intensity (171 decisions, SAR 389M compensation 2024) exceeds regional peers.",
          },
          {
            question: "Best way to access CMA enforcement data?",
            answer:
              "Three channels: (1) **CMA News (cma.gov.sa/en/MediaCenter/NEWS):** Individual case announcements with penalties, violation summaries (SAR 11.1M social media manipulation, SAR 4.8M insider trading). (2) **CMA Annual Report (cma.gov.sa):** Aggregate statistics (171 decisions, SAR 389M compensation 2024), strategic priorities. (3) **Vision 2030 FSDP Updates (vision2030.gov.sa):** Financial Sector Development Program annual reports—pipeline visibility for opportunities. Effective coverage: quarterly CMA News review + annual report analysis + FSDP tracking for strategic context. Monitor IOSCO committee outputs where CMA participates for regulatory direction.",
          },
        ],
        sourceLinks: [
          {
            label: "CMA Enforcement Announcements",
            url: "https://cma.gov.sa/en/MediaCenter/NEWS",
            description:
              "Individual enforcement case details with penalties, violation types, firm names—includes SAR 11.1M social media manipulation, SAR 4.8M insider trading cases, 171 decisions 2024",
          },
          {
            label: "Saudi Vision 2030 Financial Sector Program",
            url: "https://www.vision2030.gov.sa/en/explore/programs/financial-sector-development-program",
            description:
              "Strategic transformation roadmap driving CMA priorities—market opening timeline, privatization pipeline, fintech/sustainable finance targets, IPO facilitation objectives",
          },
        ],
        crossLinks: buildCrossLinks(
          "CMASA",
          "Capital Market Authority (Saudi Arabia)",
          "Compare CMA's Vision 2030 transformation, February 2026 market opening, and MENA market dominance with the UK baseline.",
        ),
      };
    case "SEC":
      return {
        eyebrow: "US securities enforcement intelligence",
        introduction:
          `The SEC is the main US federal securities enforcement agency, with ${recordOf(REGULATOR_COVERAGE.SEC).actions} tracked actions spanning fraud, insider trading, market manipulation, and registration violations. For any firm with US securities exposure, SEC enforcement patterns are essential monitoring — and increasingly relevant to UK firms as cross-border cooperation intensifies.`,
        executiveSummary: [
          "**Enforcement Scale:** In fiscal year 2026 (to 30 September 2026) the SEC filed 348 enforcement actions, 235 of them standalone, with $1.1 billion in monetary relief ordered. The figures were 456 actions in fiscal year 2025 and $8.2 billion of relief in fiscal year 2024.",
          "**Cross-Border Relevance:** The SEC and FCA can investigate the same cross-border conduct in parallel.",
          "**Enforcement Routes:** The SEC brings civil court actions and administrative proceedings, and can refer criminal matters to the DOJ.",
        ],
        sections: [
          {
            heading: "Why SEC Matters For UK Compliance Teams",
            intro:
              "The SEC's enforcement reach extends well beyond US borders, making it directly relevant to UK-regulated firms with any US nexus.",
            bullets: [
              "UK firms with US-listed securities, ADRs, or US investor exposure face direct SEC jurisdiction.",
              "Cross-border cooperation via IOSCO MMoU means SEC intelligence flows to the FCA and vice versa.",
              "SEC whistleblower programme generates case referrals that can surface in UK investigations.",
            ],
          },
          {
            heading: "Key Enforcement Areas",
            intro:
              "SEC enforcement spans several major categories, each with distinct compliance implications.",
            bullets: [
              "**Securities fraud and offering fraud**: The largest category by case volume, ranging from Ponzi schemes to complex accounting fraud.",
              "**Insider trading**: Aggressively pursued through the Market Abuse Unit using sophisticated data analytics.",
              "**Investment adviser and broker-dealer misconduct**: Fee disclosure, conflicts, custody, and suitability obligations.",
              "**Public company reporting**: Material misstatements, inadequate disclosures, and internal controls failures under SOX.",
            ],
          },
          {
            heading: "SEC vs FCA Comparison",
            intro:
              "Understanding key differences helps calibrate dual-jurisdiction compliance programmes.",
            bullets: [
              "SEC penalties can exceed $100 million.",
              "SEC refers criminal cases to DOJ; the FCA has its own criminal prosecution powers.",
              "Both give credit for cooperation.",
              "The SEC focuses on securities markets; the FCA covers banking, insurance, and investment under one roof.",
            ],
          },
        ],
        signals: [
          {
            title: "Whistleblower-Driven Cases",
            detail:
              "In fiscal year 2026 the SEC made 65 whistleblower awards totalling more than $158 million and received about 26,000 tips.",
          },
        ],
        boardQuestions: [
          "Do we have any US securities exposure (listings, ADRs, US investors) that creates SEC jurisdictional risk?",
          "Are our market abuse surveillance capabilities calibrated to SEC expectations for cross-border monitoring?",
        ],
        takeaways: [
          "Monitor SEC enforcement even without direct US operations — its themes are a useful external benchmark",
          "Treat SEC cooperation credit and whistleblower programmes as systemic risks requiring compliance programme design",
          "Use SEC enforcement patterns as external benchmarks for fraud detection, market abuse surveillance, and disclosure standards",
        ],
        faqs: [
          {
            question:
              "Why should UK firms monitor SEC enforcement?",
            answer:
              "Cross-border cooperation means SEC intelligence reaches the FCA. UK firms with US listings, ADRs or US investors can face SEC jurisdiction.",
          },
          {
            question:
              "How does the SEC enforcement model differ from the FCA?",
            answer:
              "The SEC pursues both civil court actions and administrative proceedings, and can refer criminal matters to the DOJ. The FCA has its own criminal powers as well as civil and regulatory ones.",
          },
        ],
        crossLinks: buildCrossLinks(
          "SEC",
          "U.S. Securities and Exchange Commission",
          "Compare SEC enforcement scale, penalty frameworks, and cross-border cooperation with the UK FCA baseline.",
        ),
      };
    case "SEBI":
      return {
        eyebrow: "Indian securities enforcement intelligence",
        introduction:
          `SEBI is India's securities regulator, with ${recordOf(REGULATOR_COVERAGE.SEBI).actions} tracked actions covering insider trading, market manipulation, and corporate governance failures across India's capital markets. India's retail investor participation boom makes SEBI enforcement increasingly relevant for international firms with Indian exposure.`,
        executiveSummary: [
          `**Enforcement Record:** SEBI has ${recordOf(REGULATOR_COVERAGE.SEBI).actions} tracked actions across insider trading, market manipulation, intermediary misconduct, and corporate governance failures.`,
          "**Broad Powers:** SEBI can impose monetary penalties, debarment orders, disgorgement of unlawful gains, and directions to stock exchanges — combining administrative and quasi-judicial authority.",
          "**Growth Market:** India's capital market growth (NSE is the world's largest derivatives exchange by volume) is expanding SEBI's enforcement mandate and international relevance.",
        ],
        sections: [
          {
            heading: "Why SEBI Belongs On The Watchlist",
            intro:
              "SEBI's enforcement patterns offer valuable intelligence for firms with Indian market exposure or considering entry.",
            bullets: [
              "India's listed market was worth ₹411.6 lakh crore at 31 March 2026, the world's fifth largest according to SEBI.",
              "Insider trading accounted for 221 of the 402 cases SEBI took up for investigation in 2025-26.",
              "SEBI's IOSCO membership enables cross-border cooperation with the FCA, SEC, and other major regulators.",
              "Corporate governance enforcement at Indian listed companies creates compliance benchmarks for international investors.",
            ],
          },
          {
            heading: "Key Enforcement Areas",
            intro:
              "SEBI enforcement spans several categories relevant to international compliance teams.",
            bullets: [
              "**Insider trading**: High-volume enforcement using trading pattern analysis and corporate information flow tracing.",
              "**Market manipulation**: Including algorithmic manipulation, price rigging, and fraudulent trading schemes.",
              "**Intermediary misconduct**: Broker-dealers, depository participants, and investment advisers face regular enforcement.",
              "**Corporate governance**: Listed company compliance with SEBI LODR regulations and board governance standards.",
            ],
          },
        ],
        signals: [
          {
            title: "Retail Investor Protection",
            detail:
              "SEBI reports that India's unique investor base grew by 13.2% in 2025-26, and unregistered investment advice is a recurring subject of its orders. Watch for themes relevant to Consumer Duty-style expectations.",
          },
          {
            title: "Algorithmic Trading Oversight",
            detail:
              "SEBI issued a circular on 4 February 2025 on safer participation of retail investors in algorithmic trading, relevant to firms operating on Indian exchanges.",
          },
          {
            title: "Cross-Border Cooperation",
            detail:
              "SEBI's IOSCO MMoU participation enables information exchange with the FCA and SEC. Expect increasing cross-border enforcement for matters involving Indian markets.",
          },
        ],
        boardQuestions: [
          "Do we have direct or indirect exposure to Indian capital markets that creates SEBI jurisdictional or compliance risk?",
          "Are our compliance frameworks calibrated for SEBI's insider trading enforcement standards if we have Indian-listed securities exposure?",
          "How do SEBI corporate governance expectations compare to our standards for investee companies?",
        ],
        takeaways: [
          "Monitor SEBI when Indian capital market exposure matters; insider trading is a large share of its investigations",
          "Use SEBI enforcement as a benchmark for APAC compliance standards alongside MAS, SFC, and ASIC",
          "Track SEBI's evolving approach to algorithmic trading and retail investor protection for early signals",
        ],
        faqs: [
          {
            question:
              "Why monitor SEBI if we don't operate in India?",
            answer:
              "SEBI enforcement provides valuable intelligence for firms with Indian investment exposure, portfolio allocations, or considering Indian market entry. India's listed market was worth ₹411.6 lakh crore at 31 March 2026, which makes SEBI enforcement globally relevant. SEBI also participates in IOSCO cross-border cooperation.",
          },
          {
            question:
              "How does SEBI compare to other APAC securities regulators?",
            answer:
              `RegActions tracks ${recordOf(REGULATOR_COVERAGE.SEBI).actions} SEBI actions. In 2025-26, insider trading made up 221 of the 402 cases SEBI took up for investigation. SEBI can act through its own administrative and adjudication proceedings as well as through criminal prosecution.`,
          },
        ],
        crossLinks: buildCrossLinks(
          "SEBI",
          "Securities and Exchange Board of India",
          "Compare SEBI's high-volume enforcement approach with the UK FCA baseline and APAC peers.",
        ),
      };
    case "CIRO":
      return {
        eyebrow: "Canadian SRO enforcement intelligence",
        introduction:
          `CIRO is Canada's unified self-regulatory organisation, formed in 2023 from the merger of IIROC and MFDA. With ${recordOf(REGULATOR_COVERAGE.CIRO).actions} tracked enforcement actions, CIRO provides intelligence on North American dealer conduct standards, supervisory expectations, and SRO enforcement — useful for firms benchmarking against both US FINRA and Canadian frameworks.`,
        executiveSummary: [
          "**Unified Canadian SRO:** CIRO merged IIROC and MFDA in 2023, creating a single SRO covering investment dealers and mutual fund dealers across Canada — simplifying the regulatory landscape for cross-border firms.",
          "**Conduct-Focused Enforcement:** CIRO enforcement targets unsuitable recommendations, supervisory failures, conduct breaches, and compliance deficiencies through disciplinary hearings and settlement agreements.",
          "**North American Benchmark:** CIRO enforcement patterns provide a useful comparator to FINRA (US SRO) and SEC enforcement, helping firms calibrate North American compliance programmes.",
        ],
        sections: [
          {
            heading: "Why CIRO Matters",
            intro:
              "CIRO's enforcement is relevant for firms operating in Canadian capital markets or benchmarking North American compliance standards.",
            bullets: [
              "Canadian enforcement coordination with the OSC (Ontario) and other provincial regulators creates multi-layered compliance requirements.",
              "Many decisions involve non-monetary outcomes (suspensions, conditions) that provide granular conduct intelligence.",
            ],
          },
          {
            heading: "Key Enforcement Areas",
            intro:
              "CIRO enforcement spans dealer conduct, supervision, and compliance obligations.",
            bullets: [
              "**Suitability and KYC**: Unsuitable investment recommendations and inadequate client assessment processes.",
              "**Supervisory failures**: Branch managers and compliance departments failing to detect and address misconduct.",
              "**Outside business activities**: Registered representatives engaging in undisclosed outside activities or selling away.",
              "**Books and records**: Documentation failures, false entries, and inadequate transaction recording.",
            ],
          },
        ],
        signals: [
          {
            title: "Post-Merger Enforcement Evolution",
            detail:
              "CIRO's Rule Consolidation Project will bring the two inherited member rule sets together. Proposed consolidated rules were published for comment in February 2026.",
          },
          {
            title: "Crypto and Digital Asset Dealers",
            detail:
              "CIRO-registered dealers offering crypto products face emerging enforcement expectations around custody, disclosure, and suitability for digital asset investments.",
          },
        ],
        boardQuestions: [
          "Do we have Canadian operations or registrations that create CIRO jurisdictional obligations?",
          "How do our suitability and supervision frameworks compare to CIRO's expectations on suitability and supervision?",
          "Are we benchmarking Canadian compliance against both CIRO and relevant provincial securities commission requirements?",
        ],
        takeaways: [
          "Monitor CIRO when Canadian market exposure matters — particularly for dealer conduct and suitability standards",
          "Compare CIRO enforcement with FINRA to calibrate North American compliance programmes holistically",
        ],
        faqs: [
          {
            question:
              "What changed when CIRO replaced IIROC and MFDA?",
            answer:
              "CIRO unified investment dealer (IIROC) and mutual fund dealer (MFDA) regulation under a single SRO in 2023. This creates consistent enforcement standards across both dealer types and simplifies the regulatory landscape for firms operating in Canadian capital markets.",
          },
          {
            question:
              "How does CIRO compare to FINRA?",
            answer:
              "Both are SROs overseeing dealers. FINRA reported 3,184 US member firms at the end of 2025, covering a much larger market than CIRO.",
          },
        ],
        crossLinks: buildCrossLinks(
          "CIRO",
          "Canadian Investment Regulatory Organization",
          "Compare CIRO's SRO enforcement model with the UK FCA approach and US FINRA patterns.",
        ),
      };
    case "FINCEN":
      return {
        eyebrow: "US anti-money laundering enforcement",
        introduction:
          `FinCEN publishes civil money penalties and related anti-money laundering and Bank Secrecy Act enforcement outcomes in the United States. RegActions tracks ${recordOf(REGULATOR_COVERAGE.FINCEN).actions} of its actions across ${recordOf(REGULATOR_COVERAGE.FINCEN).years}. It may not include every notice.`,
        executiveSummary: [
          "**What is published:** civil money penalties and related AML/BSA outcomes, as individual official notices.",
          "**Who should watch it:** firms licensed, operating or serving clients in the United States.",
          "**How to use it:** read individual cases for the control gap behind them, and avoid drawing statistical conclusions from the count.",
        ],
        sections: [
          {
            heading: "Why FinCEN Matters",
            intro:
              "Its cases are a direct check on anti-money laundering controls for firms with US business.",
            bullets: [
              "Compare the control gap in each relevant notice with your own AML programme.",
              "Check US third-party providers that carry out any part of your financial crime controls.",
              "Include US exposure in the annual risk assessment where the business is material.",
            ],
          },
        ],
        signals: [
          {
            title: "Control gaps behind penalties",
            detail:
              "Look past the penalty amount to what the firm failed to do and for how long.",
          },
          {
            title: "Limits of the record",
            detail:
              "The number of actions here does not measure how much enforcement takes place.",
          },
        ],
        boardQuestions: [
          "Do we have US operations, clients or providers that bring FinCEN into scope?",
          "Has anyone compared recent FinCEN findings with our AML controls?",
          "Who owns follow-up when a relevant notice is published?",
        ],
        takeaways: [
          "Monitor FinCEN where US business matters to the firm",
          "Use individual cases to test AML controls",
          "Read the official notice before relying on a case",
        ],
        faqs: [
          {
            question: "Is this a complete enforcement history?",
            answer:
              "No. Our record may not include every notice the regulator has published. Open a case to see its source where available.",
          },
          {
            question: "Why monitor FinCEN without US operations?",
            answer:
              "It can still help when you use US providers or are considering US business, because the cases describe specific anti-money laundering failings.",
          },
        ],
        crossLinks: buildCrossLinks(
          code,
          "FinCEN",
          "Compare FinCEN enforcement with the UK baseline.",
        ),
      };
    case "OFAC":
      return {
        eyebrow: "US sanctions enforcement",
        introduction:
          `The Office of Foreign Assets Control (OFAC) enforces US economic sanctions. It publishes an annual table of civil penalties, settlements and findings of violation. RegActions tracks ${recordOf(REGULATOR_COVERAGE.OFAC).actions} actions for ${recordOf(REGULATOR_COVERAGE.OFAC).years}, so this is a small record.`,
        executiveSummary: [
          "**What OFAC does:** it administers and enforces US economic sanctions.",
          "**The largest case on our record:** Adani Enterprises agreed on 18 May 2026 to pay $275,000,000 over apparent violations of US sanctions on Iran.",
          "**What is published:** civil penalties, settlements and findings of violation in an official annual table.",
          "**How to use it:** treat each case as an example to test sanctions controls against, not as evidence of a trend.",
        ],
        sections: [
          {
            heading: "Why OFAC Matters",
            intro:
              "US sanctions cases are relevant to firms with US operations, clients or suppliers.",
            bullets: [
              "Check who owns US sanctions exposure across the business.",
              "Read each published outcome for the control gap behind it.",
              "Ask whether your screening would have caught the conduct described.",
            ],
          },
          {
            heading: "What the Adani Enterprises settlement shows",
            intro:
              "From November 2023 to June 2025 Adani Enterprises bought gas from a Dubai-based trader. The papers said it came from Oman and Iraq. OFAC said warning signs should have told the firm it came from Iran.",
            bullets: [
              "The firm checked vessels, operators and sellers against the US sanctions list and found no matches.",
              "Its purchases caused US financial institutions to process 32 dollar payments worth about $192 million.",
              "OFAC found the apparent violations egregious and not voluntarily disclosed. It also gave credit for cooperation and for the fixes made afterwards.",
            ],
            paragraphs: [
              "Checking names against a list was not enough. [Read the OFAC enforcement release](https://ofac.treasury.gov/system/files/2026-05/20260518_ael.pdf).",
            ],
          },
        ],
        signals: [
          {
            title: "Outcomes are not all penalties",
            detail:
              "A settlement or a finding of violation can teach as much as a penalty.",
          },
          {
            title: "A record covering one year",
            detail:
              `With ${recordOf(REGULATOR_COVERAGE.OFAC).actions} actions for ${recordOf(REGULATOR_COVERAGE.OFAC).years}, this cannot show how activity has changed over time.`,
          },
        ],
        boardQuestions: [
          "Where is the firm exposed to US sanctions?",
          "Has sanctions screening been tested against recent OFAC cases?",
          "What do we check beyond names, such as where goods really came from?",
          "Who reviews new OFAC outcomes and records the decision?",
        ],
        takeaways: [
          "Monitor OFAC where the firm has US sanctions exposure",
          "Test screening and escalation against published cases",
          "State the 2026-only coverage when reporting these figures",
        ],
        faqs: [
          {
            question: "Is this a complete enforcement history?",
            answer:
              `No. RegActions tracks ${recordOf(REGULATOR_COVERAGE.OFAC).actions} actions for ${recordOf(REGULATOR_COVERAGE.OFAC).years}. Check the official OFAC table for the current position.`,
          },
          {
            question: "What does OFAC enforce?",
            answer:
              "OFAC enforces US economic sanctions. Its published outcomes include civil penalties, settlements and findings of violation.",
          },
        ],
        crossLinks: buildCrossLinks(
          code,
          "OFAC",
          "Compare OFAC enforcement with the UK baseline.",
        ),
      };
    case "OSC":
      return {
        eyebrow: "Ontario unpaid sanctions",
        introduction:
          `The Ontario Securities Commission (OSC) record here comes from its register of individuals and companies with unpaid sanctions: administrative penalties, disgorgement orders and costs. It is not a record of every OSC enforcement action. RegActions tracks ${recordOf(REGULATOR_COVERAGE.OSC).actions} entries across ${recordOf(REGULATOR_COVERAGE.OSC).years}.`,
        executiveSummary: [
          "**What the record is:** the OSC unpaid sanctions register, with dates and orders taken from Capital Markets Tribunal proceeding pages where available.",
          "**What it is not:** a complete list of Ontario enforcement, because sanctions that have been paid are outside the register.",
          "**How to use it:** as a screening source for firms with Ontario links, and as examples of tribunal outcomes.",
        ],
        sections: [
          {
            heading: "How To Use The Register",
            intro:
              "A name on the register means a sanction was recorded as unpaid, which deserves a closer look before onboarding.",
            bullets: [
              "Screen Canadian counterparties, introducers and senior hires against the register.",
              "Open the tribunal order for any match and record what the person or company did.",
              "Do not use the count to judge how much enforcement happens in Ontario.",
            ],
          },
        ],
        signals: [
          {
            title: "Unpaid is the filter",
            detail:
              "The register shows who still owes money, so it leaves out sanctions that have been paid.",
          },
          {
            title: "Source dates",
            detail:
              "A small number of older entries use the list date where the tribunal page could not be loaded.",
          },
        ],
        boardQuestions: [
          "Do we screen Ontario-linked people and firms against the unpaid sanctions register?",
          "Who reads the tribunal order when there is a match?",
          "Are the limits of this register clear in our reporting?",
        ],
        takeaways: [
          "Use the register for screening Ontario links",
          "Read the tribunal order before acting on a match",
          "Do not treat the register as all OSC enforcement",
        ],
        faqs: [
          {
            question: "Is this every OSC enforcement action?",
            answer:
              "No. It is drawn from the OSC register of unpaid sanctions, so it does not cover sanctions that have been paid or every other enforcement outcome.",
          },
          {
            question: "Where do the dates and orders come from?",
            answer:
              "From the Capital Markets Tribunal proceeding pages linked from the register.",
          },
        ],
        crossLinks: buildCrossLinks(
          code,
          "OSC",
          "Compare OSC outcomes with the UK baseline.",
        ),
      };
    case "AUSTRAC":
      return {
        eyebrow: "Australian anti-money laundering enforcement",
        introduction:
          `AUSTRAC publishes the enforcement actions it has taken in Australia, including court proceedings, enforceable undertakings, infringement notices and remedial directions. RegActions tracks ${recordOf(REGULATOR_COVERAGE.AUSTRAC).actions} of its actions across ${recordOf(REGULATOR_COVERAGE.AUSTRAC).years}. It may not include every notice.`,
        executiveSummary: [
          "**What is published:** court proceedings, enforceable undertakings, infringement notices and remedial directions.",
          "**Who should watch it:** firms licensed, operating or serving clients in Australia.",
          "**How to use it:** compare the commitments and failings in relevant actions with your own AML programme.",
        ],
        sections: [
          {
            heading: "Why AUSTRAC Matters",
            intro:
              "Not every AUSTRAC action is a fine, and the other forms can describe the control changes expected.",
            bullets: [
              "Read enforceable undertakings and remedial directions alongside court cases.",
              "Check media releases between periodic reviews.",
              "Name an owner for Australian anti-money laundering developments.",
            ],
          },
        ],
        signals: [
          {
            title: "Beyond penalties",
            detail:
              "Undertakings and directions can require change without a court penalty.",
          },
          {
            title: "Limits of the record",
            detail:
              "The number of actions here is too small for firm conclusions about frequency or penalty size.",
          },
        ],
        boardQuestions: [
          "Is Australia material to the firm's business?",
          "Have recent AUSTRAC findings been compared with our AML programme?",
          "Who would respond to an AUSTRAC direction?",
        ],
        takeaways: [
          "Monitor AUSTRAC where Australian business matters",
          "Read undertakings and directions as well as court cases",
          "Check the official notice before relying on a case",
        ],
        faqs: [
          {
            question: "Is this a complete enforcement history?",
            answer:
              "No. Our record may not include every notice the regulator has published. Open a case to see its source where available.",
          },
          {
            question: "What kinds of action does AUSTRAC take?",
            answer:
              "Its enforcement page covers court proceedings, enforceable undertakings, infringement notices and remedial directions.",
          },
        ],
        crossLinks: buildCrossLinks(
          code,
          "AUSTRAC",
          "Compare AUSTRAC enforcement with the UK baseline.",
        ),
      };
    default: {
      const coverage = REGULATOR_COVERAGE[code];
      return {
        eyebrow: "Regulatory intelligence",
        introduction: `This guide covers ${coverage.fullName} enforcement records for ${recordOf(coverage).years}.`,
        executiveSummary: [
          `RegActions tracks ${recordOf(coverage).actions} actions across ${recordOf(coverage).years}.`,
        ],
        sections: [],
        signals: [],
        boardQuestions: [
          `Is ${coverage.fullName} relevant to the firm's operations?`,
        ],
        takeaways: ["Open the official notice before relying on a case."],
        faqs: [],
        crossLinks: buildCrossLinks(
          code,
          coverage.name,
          `Compare ${coverage.fullName} enforcement with the UK baseline.`,
        ),
      };
    }
  }
}

function buildStructuredArticle(code: string): StructuredRegulatorArticle {
  const coverage = REGULATOR_COVERAGE[code];
  if (!coverage) throw new Error(`Unknown regulator: ${code}`);

  const profile = getRegulatorProfile(code);

  return {
    eyebrow: profile.eyebrow,
    introduction: profile.introduction,
    executiveSummary: profile.executiveSummary,
    metrics: buildCoverageMetrics(code, coverage),
    sections: [buildCoverageAssessment(coverage), ...profile.sections],
    signals: profile.signals,
    boardQuestions: profile.boardQuestions,
    takeaways: profile.takeaways,
    sourceLinks: profile.sourceLinks ?? coverage.officialSources,
    relatedLinks: profile.crossLinks,
    faqs: profile.faqs,
  };
}

function pushSectionLines(
  lines: string[],
  section: StructuredRegulatorSection,
): void {
  lines.push(`#### ${section.heading}`);
  if (section.intro) lines.push(section.intro);
  for (const paragraph of section.paragraphs ?? []) {
    lines.push(paragraph);
  }
  for (const bullet of section.bullets ?? []) {
    lines.push(`- ${bullet}`);
  }
  lines.push("");
}

function buildFallbackMarkdown(
  code: string,
  coverage = REGULATOR_COVERAGE[code],
  structured = buildStructuredArticle(code),
): string {
  const lines: string[] = [
    `## ${coverage.fullName} Fines & Enforcement Guide`,
    "",
    `**${structured.eyebrow}.** ${structured.introduction}`,
    "",
    "### Executive Summary",
    ...structured.executiveSummary.map((item) => `- ${item}`),
    "",
    "### Coverage Summary",
    ...structured.metrics.map(
      (metric) =>
        `- **${metric.label}**: ${metric.value}${metric.note ? ` - ${metric.note}` : ""}`,
    ),
    "",
    "### Regulator Analysis",
  ];

  for (const section of structured.sections) {
    pushSectionLines(lines, section);
  }

  lines.push(
    "### Signals Worth Tracking",
    ...structured.signals.map(
      (signal) => `- **${signal.title}**: ${signal.detail}`,
    ),
    "",
    "### Questions For Compliance Leaders",
    ...structured.boardQuestions.map((question) => `- ${question}`),
    "",
    "### Official Sources",
    ...structured.sourceLinks.map(
      (link) => `- [${link.label}](${link.url}) - ${link.description}`,
    ),
    "",
    "### Operating Takeaways",
    ...structured.takeaways.map((item) => `- ${item}`),
    "",
    "### Frequently Asked Questions",
    ...structured.faqs.flatMap((faq) => [
      `#### ${faq.question}`,
      faq.answer,
      "",
    ]),
    "### Related Reading",
    ...structured.relatedLinks.map(
      (link) => `- [${link.label}](${link.url}) - ${link.description}`,
    ),
  );

  return lines.join("\n");
}

function buildFcaMarkdown(coverage = REGULATOR_COVERAGE.FCA): string {
  return `
## ${coverage.fullName} Fines & Enforcement Guide

The FCA has one of the fullest public enforcement records of any regulator we cover. It is deep enough to support trend analysis, peer benchmarking, board challenge, and sector-specific compliance work. This guide summarises the public enforcement record, the main breach families, and the practical implications for UK-regulated firms.

### Coverage Summary

- **Period**: ${recordOf(coverage).years}
- **Total Actions**: ${recordOf(coverage).actions}
- **Currency**: ${coverage.defaultCurrency}

### What the FCA Enforces Most Hard

1. AML and financial crime controls
2. Market abuse and trading conduct
3. Systems and controls failures
4. Consumer protection and fair treatment
5. Senior manager accountability

### How To Read FCA Enforcement

FCA enforcement is not only a list of fines. It is a public record of what the regulator considered serious enough to document, penalise, restrict, prosecute, or use as a supervisory signal. Monetary penalties show one part of the risk picture, but firms should also track permissions cancellations, requirements, restrictions, individual action, and final notices with no disclosed fine.

For UK-regulated firms, the most useful reading is practical: what control failed, who owned it, how long it persisted, what management information missed it, and what evidence the firm could have shown earlier. The answer to those questions is more useful than the headline penalty amount alone.

### FCA Enforcement Themes By Use Case

| Use case | What to search | Why it matters |
|------|------|------|
| AML and financial crime | transaction monitoring, CDD, EDD, sanctions, SARs | These cases often produce large penalties and board-level remediation requirements |
| Consumer Duty and fair treatment | fair value, vulnerable customers, product governance, complaints | Enforcement pressure can appear through supervision before a major fine lands |
| Market abuse and trading conduct | insider dealing, benchmark manipulation, transaction reporting | Cases often involve surveillance, escalation, and control-room evidence |
| SM&CR and accountability | senior manager, individual, governance, oversight | Individual action changes how boards should read control ownership |
| Payments and e-money | permissions, safeguarding, AML, threshold conditions | Public pressure may arrive through restrictions or cancellations rather than fines |

### What Boards Should Ask

- Which FCA enforcement themes are most relevant to the firm's permissions, products, and customer base?
- Where does the firm rely on manual controls that the FCA would expect to be automated, tested, or independently challenged?
- Can management show recent evidence that transaction monitoring, product governance, complaint handling, and vulnerable-customer controls operate as designed?
- Are senior managers receiving MI that would reveal control deterioration before a final notice?
- Which peer cases should be included in the next board or risk committee pack?

### How To Use RegActions For FCA Monitoring

Use [FCA regulator intelligence](/regulators/fca) to open the live FCA hub, [enforcement search](/search?regulator=FCA) to find firm or theme-specific actions, and the [FCA enforcement search guide](/blog/fca-fines-database-how-to-search) to understand search workflows. For committee reporting, use [Board Pack](/board-pack) to convert FCA cases into challenge points, exposure themes, and appendix-ready evidence.

The strongest monitoring setup combines all four surfaces: a regulator hub for the overall picture, search for specific questions, digest or watchlist flows for retention, and board packs for decision-ready reporting.

### Sector Lens

The same FCA action can mean different things by sector. Banks should read AML, transaction monitoring, sanctions, CASS, and wholesale conduct cases as control-effectiveness warnings. Wealth managers and advisers should watch suitability, Consumer Duty, vulnerable customer, complaints, and senior-manager accountability themes. Payments and e-money firms should pay close attention to safeguarding, AML, threshold conditions, permissions cancellations, and operational resilience. Insurers and brokers should monitor claims handling, product governance, fair value, delegated authority, and distribution-chain oversight.

This sector lens is important because broad FCA enforcement totals can hide the operational signal. A relatively small penalty against a firm with similar permissions may be more relevant than a much larger case in a different business model.

### Monitoring Cadence

Compliance teams should review FCA enforcement at three speeds. Weekly monitoring catches new official actions and press releases. Monthly review turns new cases into MI for compliance leadership. Quarterly board review converts the most relevant cases into challenge questions, control attestations, and remediation tracking. Annual review should compare the year's enforcement themes with the firm's risk assessment, compliance plan, internal audit findings, and Consumer Duty board report.

This cadence prevents the FCA database from becoming a static archive. The value is not only in knowing what the FCA fined; it is in using the public record to test whether the firm's control evidence is current, complete, and board-ready.

### When To Escalate FCA Intelligence

Escalate FCA enforcement intelligence when a new case touches the firm's permissions, customer base, products, distribution model, or known control weaknesses. Escalation is also warranted when several smaller actions point to the same underlying theme, such as weak financial crime governance, inadequate MI, poor complaints learning, or ineffective senior-manager oversight.

For advisory or remediation work, the most useful output is a short evidence pack: relevant FCA cases, the control issue, why it matters to the firm, current evidence available, gaps, owners, and target dates.

### Good FCA Monitoring Outputs

A useful FCA monitoring output should be concise enough for senior readers and detailed enough for control owners. It should include the official source link, penalty or action type, business model affected, control theme, senior-management relevance, and a clear "so what" for the firm. Where the case is highly relevant, the output should also include an owner, a due date, and the evidence that will be refreshed before the next committee cycle.

### Official Sources

- [FCA news](https://www.fca.org.uk/news)
- [FCA annual report 2025/26](https://www.fca.org.uk/publications/annual-reports/annual-report-2025-26)
- [FCA Handbook](https://www.handbook.fca.org.uk/)

### Practical Takeaways

- Use the FCA guide as the primary UK benchmark.
- Compare non-FCA regulators against FCA patterns where possible.
- Treat fines, restrictions, permissions cancellations, and individual action as one enforcement picture.
- Convert relevant FCA cases into board questions and control evidence, not only compliance reading.

### Frequently Asked Questions

#### Is FCA enforcement intelligence only about monetary penalties?

No. Monetary fines are central, but FCA enforcement intelligence should also include final notices, restrictions, permissions actions, senior-manager accountability, and supervisory signals where they affect compliance risk.

#### Which FCA themes matter most for UK firms?

AML and financial crime are among the most material by penalty value, although the record since 2013 also includes very large foreign exchange and benchmark conduct fines. Consumer Duty, payments, individual accountability, market abuse, operational resilience, and systems and controls failures are all important monitoring areas.

#### How should compliance teams use FCA enforcement data?

Teams should use it to benchmark peer cases, test whether current controls would withstand regulatory scrutiny, brief senior managers, prepare board challenge questions, and monitor recurring themes over time.
`.trim();
}

function buildExcerpt(coverage: RegulatorCoverage): string {
  const base = `${coverage.fullName} (${coverage.code}) enforcement analysis covering ${recordOf(coverage).actions} tracked actions across ${recordOf(coverage).years}.`;
  if (coverage.note) {
    return `${base} Includes notes on what the record covers and how to use it in compliance monitoring.`;
  }
  return `${base} Covers public source structure, enforcement priorities, and practical monitoring takeaways for compliance teams.`;
}

function generateRegulatorBlog(code: string): BlogArticleMeta {
  const coverage = REGULATOR_COVERAGE[code];
  if (!coverage) throw new Error(`Unknown regulator: ${code}`);

  const structuredArticle =
    code === "FCA" ? undefined : buildStructuredArticle(code);
  const content =
    code === "FCA"
      ? buildFcaMarkdown(coverage)
      : buildFallbackMarkdown(code, coverage, structuredArticle);
  const readingTime = Math.max(
    Math.ceil(content.split(/\s+/).filter(Boolean).length / 180),
    1,
  );

  return {
    id: `${code.toLowerCase()}-enforcement-guide`,
    slug: `${code.toLowerCase()}-fines-enforcement-guide`,
    title: `${coverage.fullName} (${code}) Fines & Enforcement Guide`,
    seoTitle: `${coverage.fullName} (${code}) Enforcement Guide | Regulator Analysis`,
    excerpt: buildExcerpt(coverage),
    content,
    category: "Regulatory Intelligence",
    readTime: `${readingTime} min read`,
    date: PUBLICATION_DATE,
    dateISO: PUBLICATION_DATE_ISO,
    featured: code === "FCA",
    structuredArticle,
    keywords: [
      `${code} fines`,
      coverage.fullName,
      "regulatory enforcement",
      `${code} penalties`,
      coverage.country,
      "financial regulation",
      "compliance database",
      `${code} enforcement`,
    ],
  };
}

export const regulatorBlogs: BlogArticleMeta[] = BLOG_REGULATOR_CODES.map(
  (code) => generateRegulatorBlog(code),
);

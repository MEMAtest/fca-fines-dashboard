import { Link } from "react-router-dom";
import { useEffect } from "react";
import { useSEO, injectStructuredData } from "../hooks/useSEO.js";
import { getPublishedYearlyArticles } from "../data/blogArticles.js";
import "../styles/blog.css";

const yearlyArticles = getPublishedYearlyArticles();

function generatePillarSchema() {
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline:
      "How FCA Enforcement Works: Investigation, Final Notices and Penalties",
    description:
      "An evergreen guide to the FCA enforcement process, from investigation and notices through to penalty calculation and published final decisions.",
    datePublished: "2026-02-01",
    dateModified: new Date().toISOString().slice(0, 10),
    author: {
      "@type": "Organization",
      name: "RegActions",
      url: "https://regactions.com",
      description:
        "Regulatory enforcement intelligence platform",
    },
    publisher: {
      "@type": "Organization",
      name: "RegActions",
      logo: {
        "@type": "ImageObject",
        url: "https://regactions.com/regactions-mark.png",
      },
    },
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": "https://regactions.com/guide/fca-enforcement",
    },
    image: {
      "@type": "ImageObject",
      url: "https://regactions.com/og-image.png",
      width: 1200,
      height: 630,
      caption:
        "RegActions - Global Regulatory Fines & Enforcement Intelligence",
    },
    keywords:
      "FCA enforcement guide, FCA fines guide, FCA fines explained, how FCA fines work, FCA enforcement process",
  };
}

export function PillarPage() {
  useSEO({
    title:
      "How FCA Enforcement Works: Investigation to Final Notice",
    description:
      "Learn how the FCA enforcement process works, including investigations, Warning and Decision Notices, Final Notices and financial penalty calculations.",
    keywords:
      "FCA enforcement process, FCA investigation, FCA Final Notices, FCA Decision Notices, FCA penalty calculation, how FCA enforcement works",
    canonicalPath: "/guide/fca-enforcement",
    ogType: "article",
    articlePublishedTime: "2026-02-01",
    articleModifiedTime: new Date().toISOString().slice(0, 10),
    articleSection: "Guide",
    articleTags: [
      "FCA enforcement",
      "FCA fines",
      "regulatory guide",
      "compliance",
    ],
  });

  useEffect(() => {
    const cleanup = injectStructuredData(generatePillarSchema());
    return cleanup;
  }, []);

  return (
    <div className="blog-page">
      <div className="blog-post-container">
        <article
          className="blog-article-modal"
          itemScope
          itemType="https://schema.org/Article"
        >
          <h1 className="blog-post-title" itemProp="headline">
            How FCA Enforcement Works: Investigation to Penalty
          </h1>

          <div className="blog-article-modal-header">
            <span className="blog-card-category" itemProp="articleSection">
              Guide
            </span>
            <div className="blog-card-meta">
              <span className="blog-card-meta-item">
                Comprehensive Reference
              </span>
            </div>
          </div>

          <div className="blog-article-content" itemProp="articleBody">
            <p>
              <strong>
                This guide explains how the Financial Conduct Authority enforces
                UK financial regulation, from investigation through to a
                published final decision.
              </strong>{" "}
              From the investigation process to penalty calculation, from the
              biggest fines of all time to the latest monthly enforcement data,
              every section links to detailed analysis on our site. Bookmark
              this page as your starting point for FCA enforcement research.
            </p>

            {/* Section 1 */}
            <h2>1. What is the FCA?</h2>
            <p>
              The Financial Conduct Authority was established on 1 April 2013,
              succeeding the Financial Services Authority (FSA) under the
              Financial Services Act 2012. It is the conduct regulator for
              approximately 50,000 financial services firms and financial
              markets in the United Kingdom. The FCA operates independently of
              the UK Government and is funded by fees charged to the firms it
              regulates.
            </p>
            <p>
              The FCA's three operational objectives are: ensuring consumers
              receive appropriate protection, protecting and enhancing the
              integrity of the UK financial system, and promoting effective
              competition in the interests of consumers.
            </p>

            {/* Section 2 */}
            <h2>2. How FCA Enforcement Works</h2>
            <p>
              When the FCA identifies potential misconduct, it follows a
              structured enforcement process that can take months or years to
              conclude. Understanding this process helps firms and individuals
              respond appropriately when faced with regulatory scrutiny.
            </p>
            <p>
              The process begins with investigation (gathering evidence and
              interviewing witnesses), progresses through a Warning Notice
              (proposed action), then a Decision Notice (confirmed decision),
              and concludes with a Final Notice (published outcome). Firms can
              refer contested decisions to the Upper Tribunal for independent
              review.
            </p>
            <p>
              <Link to="/blog/fca-final-notices-explained">
                Read our detailed guide to FCA Final Notices and enforcement
                decisions &rarr;
              </Link>
            </p>

            {/* Section 3 */}
            <h2>3. How the FCA Calculates Fines</h2>
            <p>
              The FCA uses a five-step framework to calculate financial
              penalties: (1) determine the relevant revenue or income figure,
              (2) apply a percentage based on the seriousness of the breach
              (1-20%), (3) adjust for duration, (4) apply aggravating and
              mitigating factors, and (5) apply the settlement discount
              (typically 30% for early resolution). The resulting figure must
              meet the "credible deterrence" threshold.
            </p>
            <p>
              Our searchable database lets you compare fine calculations across
              all enforcement actions.
            </p>
            <p>
              <Link to="/blog/fca-fines-database-how-to-search">
                Learn how to search and analyse the FCA fines database &rarr;
              </Link>
            </p>

            {/* Section 4 */}
            <h2>4. Biggest FCA Fines of All Time</h2>
            <p>
              The 20 largest FCA fines range from £284 million (Barclays,
              foreign exchange, 2015) to £76 million (Stewart Ford, 2019), and
              include large AML penalties against NatWest, Deutsche Bank and
              Santander. These cases have shaped regulatory expectations
              and demonstrate the FCA's willingness to impose substantial
              sanctions for serious misconduct.
            </p>
            <p>
              <Link to="/blog/20-biggest-fca-fines-of-all-time">
                See the complete list of the 20 biggest FCA fines of all time
                &rarr;
              </Link>
            </p>

            {/* Section 5 */}
            <h2>5. FCA Fines by Year (2013 to 2026)</h2>
            <p>
              FCA enforcement shows clear cyclical patterns. The peak year was
              2014 (£1.47 billion, driven by FX enforcement), followed by a
              much quieter 2016 (£35 million). AML enforcement drove a
              resurgence in 2021 (£568 million). The lowest total so far came in
              2026 (£20.6 million). Understanding these cycles
              helps compliance teams anticipate regulatory focus.
            </p>
            <ul>
              {yearlyArticles.map((article) => (
                <li key={article.slug}>
                  <Link to={`/blog/${article.slug}`}>
                    FCA Fines {article.year}: Annual Review
                  </Link>
                </li>
              ))}
            </ul>
            <p>
              <Link to="/blog/fca-enforcement-trends-2013-2025">
                Read our full analysis of FCA enforcement trends 2013–2025
                &rarr;
              </Link>
            </p>

            {/* Section 6 */}
            <h2>6. FCA Fines by Sector</h2>
            <p>
              The banking sector accounts for approximately 65% of all FCA fines
              by value, driven by FX manipulation and AML enforcement. Insurance
              companies face enforcement for mis-selling, claims handling
              failures, and AML deficiencies. Individuals are increasingly
              targeted under SM&CR, with personal fines and prohibition orders
              accelerating since 2019.
            </p>
            <ul>
              <li>
                <Link to="/blog/fca-fines-banks-complete-list">
                  FCA Fines to Banks: Complete List &rarr;
                </Link>
              </li>
              <li>
                <Link to="/blog/fca-fines-insurance-sector">
                  FCA Fines for Insurance Companies &rarr;
                </Link>
              </li>
              <li>
                <Link to="/blog/fca-fines-individuals-personal-accountability">
                  FCA Fines for Individuals: Personal Accountability &rarr;
                </Link>
              </li>
            </ul>

            {/* Section 7 */}
            <h2>7. AML and Financial Crime Fines</h2>
            <p>
              Anti-money laundering and financial crime failings account for
              about £1.1 billion of FCA fines since 2013, around 22% of the
              total. Major cases include the £264.8 million NatWest criminal
              conviction in 2021, Deutsche Bank's £163 million penalty for
              Russian mirror trades in 2017, and Santander UK's £107.8 million
              in 2022.
            </p>
            <p>
              <Link to="/blog/fca-aml-fines-anti-money-laundering">
                Read our complete guide to FCA AML fines and enforcement &rarr;
              </Link>
            </p>

            {/* Section 8 */}
            <h2>8. SM&CR and Individual Accountability</h2>
            <p>
              The Senior Managers and Certification Regime has fundamentally
              changed individual accountability in financial services. Senior
              managers face personal fines, prohibition orders, and even
              criminal prosecution for failures in their areas of
              responsibility. The Duty of Responsibility reverses the burden of
              proof: the FCA need only show a breach occurred in the manager's
              area and that they failed to take reasonable steps to prevent it.
            </p>
            <p>
              <Link to="/blog/senior-managers-regime-fca-fines">
                Read our guide to SM&CR and personal liability &rarr;
              </Link>
            </p>

            {/* Section 9 */}
            <h2>9. Enforcement Trends and Analysis</h2>
            <p>
              FCA enforcement follows recognisable patterns. The 2014-2015
              period resolved post-FSA legacy issues and the FX scandal. The
              2016-2018 consolidation gave way to renewed AML focus from
              2019-2021. The current cycle (2022-2026) combines Consumer Duty
              implementation with continued financial crime enforcement and
              increasing individual accountability.
            </p>
            <p>
              <Link to="/blog/fca-enforcement-trends-2013-2025">
                Explore our full enforcement trends analysis &rarr;
              </Link>
            </p>

            {/* Section 10 */}
            <h2>10. Latest FCA Fines: 2026</h2>
            <p>
              2026 has started with a clear signal: the FCA is prioritising
              individual accountability. January 2026 saw five enforcement
              actions totalling £2.52 million, all targeting individuals for
              market abuse and dishonest conduct. Monthly tracking pages cover
              each month's enforcement activity as it unfolds.
            </p>
            <ul>
              <li>
                <Link to="/blog/fca-fines-january-2026">
                  FCA Fines January 2026 &rarr;
                </Link>
              </li>
              <li>
                <Link to="/blog/fca-enforcement-outlook-february-2026">
                  FCA Enforcement Outlook: Early 2026 &rarr;
                </Link>
              </li>
              <li>
                <Link to="/blog/fca-fines-february-2026">
                  FCA Fines February 2026 &rarr;
                </Link>
              </li>
              <li>
                <Link to="/blog/fca-fines-march-2026">
                  FCA Fines March 2026 &rarr;
                </Link>
              </li>
            </ul>
            <p>
              <Link to="/blog/fca-fines-2025-complete-list">
                See the full list of FCA fines 2025 &rarr;
              </Link>
            </p>
          </div>

          {/* Bottom CTA */}
          <div className="blog-article-modal-footer">
            <p className="blog-article-keywords">
              <strong>Related searches:</strong> FCA enforcement process, FCA
              Final Notices, FCA penalty calculation, FCA investigation guide
            </p>
            <Link
              to="/regulators/fca"
              className="blog-cta-button"
              style={{ display: "inline-flex" }}
            >
              Open the live FCA fines database
            </Link>
            <Link
              to="/fines"
              className="blog-cta-button"
              style={{ display: "inline-flex", marginLeft: "0.75rem" }}
            >
              Compare global regulatory fines
            </Link>
          </div>
        </article>
      </div>

    </div>
  );
}

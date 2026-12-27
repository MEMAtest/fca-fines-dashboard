import { Link } from "react-router-dom";
import { useSEO } from "../hooks/useSEO.js";
import { TERMS_DESCRIPTION, TERMS_INTRO, TERMS_SECTIONS, TERMS_UPDATED } from "../data/termsOfUse.js";
import "../styles/about.css";

export function Terms() {
  useSEO({ title: "Terms of Use | RegActions", description: TERMS_DESCRIPTION, canonicalPath: "/terms" });
  return (
    <div className="about-page">
      <section className="about-hero">
        <div className="about-hero__grid"><div className="about-hero__content">
          <p className="about-eyebrow">Terms</p>
          <h1>Terms of use</h1>
          <p>{TERMS_INTRO}</p>
          <p>Last updated {TERMS_UPDATED}</p>
        </div></div>
      </section>
      <section className="about-section">
        {TERMS_SECTIONS.map((section) => (
          <div key={section.id} id={section.id}>
            <h2>{section.heading}</h2>
            {section.body.map((text) => <p key={text}>{text}</p>)}
          </div>
        ))}
        <p><Link to="/developers#access">Ask for a licence</Link> or email <a href="mailto:contact@memaconsultants.com">contact@memaconsultants.com</a>.</p>
      </section>
    </div>
  );
}

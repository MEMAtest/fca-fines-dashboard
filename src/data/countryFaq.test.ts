import { describe, it, expect } from "vitest";
import { getCountryByIso2 } from "./countries.js";
import { buildCountryView } from "./countryView.js";
import { buildCountryFaqs, generateCountryFaqSchema } from "./countryFaq.js";

/** Build FAQs for an ISO2, failing loudly if the fixture country is missing. */
function faqsFor(iso2: string) {
  const country = getCountryByIso2(iso2);
  expect(country, `country ${iso2} exists`).toBeTruthy();
  return buildCountryFaqs(buildCountryView(country!));
}

describe("buildCountryFaqs", () => {
  it("produces 4-5 deterministic Q&As for a country with enforcement coverage (China)", () => {
    const faqs = faqsFor("CN");
    expect(faqs.length).toBeGreaterThanOrEqual(4);
    expect(faqs.length).toBeLessThanOrEqual(5);
    expect(faqs[0].question).toBe("Is China on the FATF grey list?");
    expect(faqs[1].question).toBe("Is China subject to sanctions?");
    expect(faqs[2].question).toBe("What is China's country risk rating?");
    expect(faqs[3].question).toBe("What due diligence applies to China?");
    for (const faq of faqs) {
      expect(faq.question.length).toBeGreaterThan(0);
      expect(faq.answer.length).toBeGreaterThan(0);
    }
  });

  it("is deterministic (same input -> identical output)", () => {
    expect(faqsFor("US")).toEqual(faqsFor("US"));
  });

  it("reflects a grey-listed jurisdiction in the FATF answer", () => {
    // Kenya is on the FATF grey list in the current dataset.
    const faqs = faqsFor("KE");
    expect(faqs[0].answer).toContain("Yes.");
    expect(faqs[0].answer).toContain("FATF grey list");
  });

  it("reflects a black-listed jurisdiction in the FATF answer (Iran)", () => {
    const faqs = faqsFor("IR");
    expect(faqs[0].answer).toContain("FATF black list");
  });

  it("explains the listing substitute for Iran but keeps overlay-only wording for assessed countries", () => {
    const iran = faqsFor("IR").find((faq) => faq.question.includes("country risk rating"))!;
    expect(iran.answer).toContain("FATF listing status substitutes");
    const gb = faqsFor("GB").find((faq) => faq.question.includes("country risk rating"))!;
    expect(gb.answer).toContain("shown separately and do not add points");
    expect(gb.answer).not.toContain("FATF listing status substitutes");
  });

  it("distinguishes no direct country regime from person-level screening", () => {
    const faqs = faqsFor("FR");
    expect(faqs[1].answer).toContain(`France is not under UN, UK, EU or US country sanctions`);
    expect(faqs[1].answer).toContain("Screening individual people and companies against sanctions lists is still required.");
    expect(faqs[1].answer).not.toMatch(/identified|stale|overlay/i);
  });

  it("publishes an honest complete or provisional score", () => {
    const view = buildCountryView(getCountryByIso2("VG")!);
    const faqs = buildCountryFaqs(view);
    const riskFaq = faqs.find((f) => f.question.includes("country risk rating"));
    expect(riskFaq).toBeTruthy();
    if (view.riskV3.score !== null) {
      expect(riskFaq!.answer).toContain("/10");
      expect(riskFaq!.answer).toContain("Some information is unavailable");
    } else {
      expect(riskFaq!.answer).toContain("does not publish");
    }
  });

  it("keeps the new country rating separate from checks in the FAQ", () => {
    const faqs = faqsFor("CY");
    expect(faqs[2].answer).toContain("3.7/10 (Lower risk)");
    expect(faqs[2].answer).toContain("4.2.0");
    expect(faqs[3].answer).toContain("Keep the existing checks");
    expect(faqsFor("GG")[2].answer).toContain("3.5/10 (Moderate risk)");
  });

  it("Google requirement: JSON-LD answer text matches the visible FAQ answer verbatim", () => {
    for (const iso2 of ["CN", "US", "FR", "NG", "IR"]) {
      const country = getCountryByIso2(iso2);
      if (!country) continue;
      const faqs = buildCountryFaqs(buildCountryView(country));
      const schema = generateCountryFaqSchema(faqs);
      expect(schema["@type"]).toBe("FAQPage");
      expect(schema.mainEntity).toHaveLength(faqs.length);
      schema.mainEntity.forEach((node, i) => {
        expect(node.name).toBe(faqs[i].question);
        expect(node.acceptedAnswer.text).toBe(faqs[i].answer);
      });
    }
  });
});

import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afmArticleText, extractFineAmount, extractFirmName, isAfmMeasure, transformRecord } from "../scrapeAfm.js";
import { validatePreparedRecords } from "../lib/runScraper.js";

describe("AFM ingestion safety regression", () => {
  it("extracts exact entities from Dutch and English AFM fine headlines", () => {
    expect(
      extractFirmName(
        "Vodafone Financial Services krijgt boete voor onverantwoorde kredietverstrekking",
      ),
    ).toBe("Vodafone Financial Services");
    expect(
      extractFirmName(
        "Boete van €625.000 voor M. van Wettum wegens marktmanipulatie",
      ),
    ).toBe("M. van Wettum");
    expect(
      extractFirmName(
        "Instruction issued to Euronext Amsterdam for breach of open access rules",
      ),
    ).toBe("Euronext Amsterdam");
  });

  it("retains the existing English AFM fines headline behaviour", () => {
    expect(extractFirmName("AFM fines BDO for exam fraud")).toBe("BDO");
  });

  it("converts NaN amounts to undisclosed instead of persisting a database NaN", () => {
    const record = transformRecord({
      firm: "consumenten Digitalisering Duurzaamheid Marktmisbru",
      amount: Number.NaN,
      currency: "EUR",
      date: "2026-08-20",
      breach: "Regulatory enforcement",
      link: "https://www.afm.nl/en/news/example",
      summary: "Vodafone Financial Services krijgt boete voor onverantwoorde kredietverstrekking",
    });
    expect(record.amount).toBeNull();
    expect(validatePreparedRecords([record], 1).invalid[0]?.issues.map((issue) => issue.code)).toContain("invalid_entity");
  });

  it("uses an official detail URL as the source evidence for a clean AFM record", () => {
    const record = transformRecord({
      firm: "Example Bank N.V.", amount: 1000, currency: "EUR", date: "2026-08-20",
      breach: "AML controls", link: "https://www.afm.nl/en/news/example", summary: "Official AFM enforcement notice.",
    });
    expect(record.sourceUrl).toBe("https://www.afm.nl/en/news/example");
    expect(validatePreparedRecords([record], 1).valid).toHaveLength(1);
  });

  it("keeps title fallbacks and remediation restores out of the live path", () => {
    const title = "Instruction issued to Euronext Amsterdam for breach of open";
    const record = transformRecord({
      firm: title, amount: null, currency: "EUR", date: "2026-08-20",
      breach: "Instruction", link: "https://www.afm.nl/en/news/example", summary: title,
    });
    expect(validatePreparedRecords([record], 1).invalid[0]?.issues.map((issue) => issue.code)).toContain("invalid_entity");

    const remediation = readFileSync(resolve(process.cwd(), "scripts/corrections/remediateAfmMalformedRows.ts"), "utf8");
    expect(remediation).toContain("INSERT INTO public.eu_fines (");
    expect(remediation).toContain("id, content_hash, regulator");
    expect(remediation).toContain("NULLIF(NULLIF(row_data->>'amount',''),'NaN')::numeric");
    expect(remediation).toContain("NULLIF(NULLIF(row_data->>'amount_eur',''),'NaN')::numeric");
    expect(remediation).toContain("NULLIF(NULLIF(row_data->>'amount_gbp',''),'NaN')::numeric");
    expect(remediation).not.toMatch(/async function main\(\)\s*\{\s*await sql`\s*CREATE TABLE/);
    const migration = readFileSync(resolve(process.cwd(), "migrations/20260825_ingestion_safety_v2.sql"), "utf8");
    expect(migration).toContain("CREATE TABLE IF NOT EXISTS public.afm_malformed_row_backup");
    expect(migration).toMatch(/eu_fines_amount_not_nan[\s\S]*CHECK \(amount IS NULL OR amount::text <> 'NaN'\) NOT VALID/);
    expect(migration).toContain("eu_fines_amount_eur_not_nan");
    expect(migration).toContain("eu_fines_amount_gbp_not_nan");
  });
});

describe("AFM measures in the current RSS feed", () => {
  const page = (name: string) =>
    afmArticleText(readFileSync(resolve(process.cwd(), "scripts/scraper/__tests__/fixtures", name), "utf8"));
  const base = "https://www.afm.nl/en/sector/actueel/2026";

  it("keeps measures and drops policy news that merely contains a keyword", () => {
    expect(isAfmMeasure("AFM imposes three orders for incremental penalty payments on Baran Audit", `${base}/dec/mr-lod-baran-audit`)).toBe(true);
    expect(isAfmMeasure("€195.000 boete voor ‘finfluencer’", `${base}/nov/mr-van-den-brink`)).toBe(true);
    expect(isAfmMeasure("Banken vanaf 2027 verplicht tot aanbieden zakelijke basisbetaalrekening", `${base}/dec/sb-basisbetaalrekening`)).toBe(false);
    expect(isAfmMeasure("European Supervisory Authorities Working Towards More Consistent Enforcement", `${base}/nov/sb-europese-toezichthouders`)).toBe(false);
  });

  it("reads the party and the English-formatted total from a penalty-payment measure", () => {
    const title = "AFM imposes three orders for incremental penalty payments on Baran Audit due to serious deficiencies";
    const body = page("afm-baran-sample.html");
    expect(extractFirmName(title, body)).toBe("Baran Audit");
    expect(extractFineAmount(title, body)).toBe(500_000);
  });

  it("takes an unnamed headline's party from AFM's fine sentence", () => {
    const title = "€195.000 boete voor ‘finfluencer’ wegens samenwerken met illegale vermogensbeheerder Grinta Invest";
    const body = page("afm-finfluencer-sample.html");
    expect(extractFirmName(title, body)).toBe("Van den Brink");
    expect(extractFineAmount(title, body)).toBe(195_000);
  });

  it("leaves the name blank instead of using the headline", () => {
    expect(extractFirmName("European Supervisory Authorities Working Towards More Consistent Enforcement", "")).toBe("");
  });

  it("does not read a daily penalty, a ceiling or a starting amount as the fine", () => {
    expect(extractFineAmount("Order", "A penalty of €10,000 per day, with a maximum of €100,000.")).toBeNull();
    expect(extractFineAmount("Fine", "The basic amount €500,000 was reduced. The AFM imposed a fine of €375,000.")).toBe(375_000);
    expect(extractFineAmount("Fine", "The maximum fine for this breach is €5 million. The AFM imposed a fine of €375,000.")).toBe(375_000);
    expect(extractFineAmount("Fine", "The basic amount for this category is set at €500,000.")).toBeNull();
    expect(extractFineAmount("Fine", "The AFM imposed a fine on Foo B.V. of €375,000.")).toBe(375_000);
    expect(extractFineAmount("Fine", "The firm manages €3 billion. It must pay a fine of €375,000.")).toBe(375_000);
  });
});

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  UAF_TEXT_LAYER_CUTOFF,
  afterAppeal,
  shouldReadUafPdf,
  buildUafSummary,
  decideCases,
  describeUafCausal,
  normalizeUafSector,
  parseUafDate,
  parseUafDecisionText,
  parseUafListing,
} from "../scrapeUaf.js";

const DIR = join(dirname(fileURLToPath(import.meta.url)), "fixtures");
const read = (name: string) => readFileSync(join(DIR, name), "utf8");
const rows = parseUafListing(read("uaf-sample.html"));

describe("UAF listing", () => {
  it("parses ROL, name, sector, ISO date and absolute PDF url", () => {
    const row = rows.find((r) => r.rol === "003-2024");
    expect(row).toMatchObject({
      name: "MARIA SOLEDAD LASCAR MERINO",
      sectorRaw: "Notarios",
      dateIssued: "2025-04-29",
      isReconsideration: false,
    });
    expect(row?.pdfUrl).toBe("https://www.uaf.cl/media/archivos_sanciones/003-2024.pdf");
    expect(parseUafDate("21-02-2025")).toBe("2025-02-21");
  });

  it("flags reconsideration follow-ups, which share the original ROL", () => {
    const reps = rows.filter((r) => r.isReconsideration);
    expect(reps.length).toBeGreaterThan(0);
    const rep = reps.find((r) => r.rol === "010-2024")!;
    expect(rep.name).toBe("");
    expect(rows.some((r) => r.rol === "010-2024" && !r.isReconsideration)).toBe(true);
  });

  it("labels sectors as obliged-entity categories in English", () => {
    expect(normalizeUafSector("Usuarios de zonas francas")).toBe("Free trade zone users");
    expect(normalizeUafSector("Usuario de  Zona Franca")).toBe("Free trade zone users");
    expect(normalizeUafSector("Casa de Cambios")).toBe("Currency exchange houses");
    expect(normalizeUafSector("Notarios")).toBe("Notaries and registrars");
    expect(normalizeUafSector("Casinos de juego")).toBe("Casinos and gaming operators");
    expect(normalizeUafSector("Empresas dedicadas a la gestión inmobiliaria")).toBe("Real estate brokers and developers");
    expect(normalizeUafSector("")).toBe("Obliged entity (sector not stated)");
  });

  it("describes the published causal in English", () => {
    expect(describeUafCausal("ROE")).toContain("cash transaction reports");
    expect(describeUafCausal("Fiscalización in situ")).toContain("supervisory inspection");
    expect(describeUafCausal("Incumplimientos Circulares UAF 40, 49")).toContain("circulars 40, 49");
  });
});

describe("UAF decision text", () => {
  it("reads the imposed fine from the sanctioning item, not the statutory maximum", () => {
    const decision = parseUafDecisionText(read("uaf-resolution-fine.txt"));
    // The text cites "multa de hasta UF 3.000" as the legal range; the penalty is UF 30.
    expect(decision.amount).toEqual({ value: 30, unit: "UF" });
    expect(decision.kinds).toEqual(["warning", "fine"]);
  });

  it("tolerates OCR noise: 'SANCIÓN ESE', a missing colon after RESUELVO, and words with stray text", () => {
    const filler = "Considerando ".repeat(40);
    const text = `${filler} RESUELVO 1. DECLÁRASE que el sujeto obligado Inversiones, Cambios y Turismo New York Ltda. ha incurrido en los incumplimientos señalados. 2. SANCIÓN ESE con amonestación escrita, sirviendo como tal la presente resolución, y una multa a beneficio fiscal de UF 5 (cinco UNIDAD DE ANÁLISIS FINANCIERO 1’~ Unidades de Fomento) al sujeto obligado Inversiones, Cambios y Turismo New York Ltda. 3. SE HACE PRESENTE, de acuerdo a lo señalado por el artículo 22, una multa de hasta UF 800 (ochocientas Unidades de Fomento).`;
    const decision = parseUafDecisionText(text);
    expect(decision.kinds).toEqual(["warning", "fine"]);
    expect(decision.amount).toEqual({ value: 5, unit: "UF" });
  });

  it("records a written warning with no amount, never a zero fine", () => {
    const decision = parseUafDecisionText(read("uaf-resolution-warning.txt"));
    expect(decision.kinds).toEqual(["warning"]);
    expect(decision.amount).toBeNull();
  });

  it("leaves scanned (text-less) decisions unreadable rather than guessed", () => {
    const decision = parseUafDecisionText("\f\f");
    expect(decision).toEqual({ textChars: 0, kinds: [], amount: null });
  });

  it("does not download scanned-era PDFs just to find no text", () => {
    expect(UAF_TEXT_LAYER_CUTOFF).toBe("2015-06-30");
    expect(shouldReadUafPdf({ dateIssued: "2014-12-15" }, false)).toBe(true);
    expect(shouldReadUafPdf({ dateIssued: "2025-04-29" }, false)).toBe(false);
    expect(shouldReadUafPdf({ dateIssued: "2025-04-29" }, true)).toBe(true);
  });

  it("states the scan limitation and the UF conversion in the English summary", () => {
    const row = rows.find((r) => r.rol === "003-2024")!;
    const scanned = buildUafSummary({ row, sector: "Notaries and registrars", decision: undefined, clp: null, unitValue: null, reconsideration: null });
    expect(scanned).toContain("scanned image");
    expect(scanned).toContain("Financial Analysis Unit");
    const gone = buildUafSummary({ row, sector: "Notaries and registrars", decision: { textChars: 0, kinds: [], amount: null, said: "Outcome in the regulator's record: no longer published (dead link)." }, clp: null, unitValue: null, reconsideration: null });
    expect(gone).toMatch(/no longer published \(dead link\)\.$/);
    const fined = buildUafSummary({ row, sector: "Notaries and registrars", decision: { textChars: 9000, kinds: ["fine"], amount: { value: 30, unit: "UF" } }, clp: 1_000_000, unitValue: 33_333, reconsideration: null });
    expect(fined).toContain("UF 30");
    expect(fined).toContain("CLP 1,000,000");
  });
});

describe("UAF appeals", () => {
  const first = { textChars: 900, kinds: ["warning" as const, "fine" as const], amount: { value: 10, unit: "UF" as const } };
  const appeal = (text: string) => parseUafDecisionText(`Que, por la Resolución Exenta N° 106-851-2012 se aplicó una sanción consistente en amonestación escrita y multa a beneficio fiscal de 10 (diez) Unidades de Fomento contra el sujeto obligado A Limitada. RESUELVO: ${text}`);

  it("shows the fine as cut on appeal", () => {
    const cut = appeal("1.- HA LUGAR a la reposición. 2.- REBÁJESE la multa impuesta mediante Resolución Exenta Dj. N°106-851-2012 a UF 2 (dos Unidades de Fomento).");
    expect(cut).toMatchObject({ appeal: "reduced", amount: { value: 2, unit: "UF" } });
    expect(afterAppeal(first, cut)?.amount).toEqual({ value: 2, unit: "UF" });
  });
  it("keeps the first sanction when the appeal is turned down", () => {
    const upheld = appeal("1. RECHÁZASE la reposición interpuesta por el sujeto obligado A Limitada.");
    expect(upheld).toMatchObject({ appeal: "upheld", kinds: ["warning", "fine"], amount: { value: 10, unit: "UF" } });
    expect(afterAppeal(first, upheld)).toBe(first);
    expect(afterAppeal(undefined, upheld)?.amount).toEqual({ value: 10, unit: "UF" });
  });
  it("shows no fine once the sanction is lifted, and changes nothing when it cannot tell", () => {
    const lifted = appeal("1. HA LUGAR a la reposición. 2. DÉJESE SIN EFECTO la sanción de multa impuesta.");
    expect(afterAppeal(first, lifted)).toMatchObject({ appeal: "annulled", amount: null });
    expect(buildUafSummary({ row: rows[0], sector: "Notaries and registrars", decision: lifted, clp: null, unitValue: null, reconsideration: rows[0] })).toContain("cleared (on appeal)");
    const unclear = appeal("1. HÁGASE LUGAR a la reposición, en cuanto a eliminar a la empresa del registro.");
    expect(unclear.appeal).toBeUndefined();
    expect(afterAppeal(first, unclear)).toBe(first);
  });
  it("counts a case listed again for an appeal or a court ruling once, as it finally stood", () => {
    const entry = (file: string, dateIssued: string, name = "Estrellamar Propiedades Ltda.") => ({ rol: "230-2011", name, sectorRaw: "", causalRaw: "", dateIssued, pdfUrl: file, pdfPath: file, isReconsideration: false });
    const start = entry("230-2011.pdf", "2012-02-08"), cut = entry("230-2011_AREP.pdf", "2012-03-07"), other = entry("231.pdf", "2012-02-08", "Otra Sociedad");
    const five = { textChars: 900, kinds: ["fine" as const], amount: { value: 5, unit: "UF" as const }, appeal: "reduced" as const };
    const decided = decideCases([cut, start, other], { "230-2011.pdf": first, "230-2011_AREP.pdf": five, "231.pdf": first });
    expect(decided.get(cut)).toMatchObject({ decision: { amount: { value: 5 } } });
    expect(decided.get(start)?.laterDate).toBe("2012-03-07");
    expect(decided.get(other)).toEqual({ decision: first });
    const court = entry("230-2011_CA.pdf", "2012-09-21");
    expect(decideCases([start, court], { "230-2011.pdf": first, "230-2011_CA.pdf": { textChars: 900, kinds: [], amount: null, appeal: "upheld" } }).get(court)?.decision).toBe(first);
    expect(buildUafSummary({ row: start, sector: "", decision: first, clp: null, unitValue: null, reconsideration: null, laterDate: "2012-03-07" })).toContain("counted once");
  });
  it("reads each way an appeal changes a fine", () => {
    const sum = (text: string) => appeal(text).amount?.value;
    expect(sum("1. HÁGASE LUGAR parcialmente. 2. MODIFÍQUESE la Resolución Exenta D.J. N° 113-654-2019, en el sentido de aplicar la sanción de amonestación escrita y multa a beneficio fiscal de UF 35 (treinta y cinco Unidades de Fomento). 3.- NOTIFÍQUESE")).toBe(35);
    expect(sum("REBÁJESE la sanción de multa a beneficio fiscal, impuesta mediante resolución exenta D.J. N° 117-284-2023, de UF 30 (treinta Unidades de Fomento) a UF 20 (veinte Unidades de Fomento).")).toBe(20);
    expect(sum("MODIFÍQUESE la Resolución Exenta N° 112-462-2018, en el sentido que la multa aplicada al sujeto obligado, es por UF 20 (Veinte Unidades de Fomento).")).toBe(20);
    // The scan split the figure; the words settle it.
    expect(sum("rebájese la sanción impuesta a una amonestación escrita, y una multa de 1 5 UF (quince Unidades de Fomento).")).toBe(15);
    expect(appeal("2. MODIFÍQUESE la Resolución Exenta D.J. N° 114-078-2020, dejando como sanción impuesta la de amonestación escrita. 3. NOTIFÍQUESE")).toMatchObject({ appeal: "fine lifted", kinds: ["warning"], amount: null });
  });

  it("lifts the fine and keeps the warning when the appeal says so", () => {
    expect(appeal("1. HA LUGAR a la reposición, y DÉJESE SIN EFECTO la multa impuesta. 3. CONFÍRMESE en lo demás, la sanción aplicada.")).toMatchObject({ appeal: "fine lifted", kinds: ["warning"], amount: null });
  });
});

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { industryDetail, listIndustries } from "./industries.js";
import { buildOverviewFilter } from "./overviewFilter.js";
import { NAME_RULES, CRYPTO_BRANDS, UNCLEAR_NAME } from "./industryRules.js";
import { READ_INDUSTRIES } from "./readIndustries.js";
import { industryWithBasisSql, sectorSql } from "./sectorSql.js";
import { SECTOR_GROUPS } from "../../src/data/sectorGroups.js";
import { basisLine, casesHref, coverageLine, INDUSTRIES, industryFromSlug, industrySlug, percent, REASONS, recentYears } from "../../src/data/industries.js";
import { isThemeCategory } from "../../src/utils/labelConversion.js";

/** The rule that would settle a name, checked the way the database does it: \\y is the edge of a word. */
const edge = "(?:(?<![\\p{L}\\d_])(?=[\\p{L}\\d_])|(?<=[\\p{L}\\d_])(?![\\p{L}\\d_]))";
const settle = (name: string) => NAME_RULES.find(([, pieces, pattern]) =>
  pieces.split("|").some((piece) => name.toLowerCase().includes(piece)) && new RegExp(pattern.replaceAll("\\y", edge), "iu").test(name))?.[0] ?? null;

describe("industry of a record", () => {
  it("keeps question marks out of the SQL, which saved alerts rely on", () => {
    expect(sectorSql).not.toContain("?");
    expect(industryWithBasisSql).not.toContain("?");
  });
  it("only uses industries we know", () => {
    for (const [group] of NAME_RULES) expect(SECTOR_GROUPS).toContain(group);
    for (const groups of Object.values(READ_INDUSTRIES)) for (const group of Object.keys(groups)) expect(SECTOR_GROUPS).toContain(group);
  });
  it.each([
    ["KPMG AUDITORES INDEPENDENTES LTDA", "Accounting and audit"], ["Kudo Frank Attorneys", "Legal services"], ["AXA ASSICURAZIONI S.P.A.", "Insurance"],
    ["NN Penzijní společnost, a.s.", "Pensions"], ["COOPERATIVA DE CREDITO RURAL DE RIO BONITO LTDA", "Credit and lending"], ["Směnárna ARKA s.r.o.", "Currency exchange"],
    ["EFX CORRETORA DE CAMBIO LTDA.", "Currency exchange"], ["AGK CORRETORA DE CAMBIO, TITULOS E VALORES MOBILIARIOS", "Securities and capital markets"], ["TS MONEY TRANSFER LTD", "Payments"],
    ["Cape Crypto (Pty) Ltd", "Crypto"], ["Coinbase, Inc.", "Crypto"], ["Aviva Life & Pensions Ireland", "Insurance"], ["Grant Thornton LLP", "Accounting and audit"], ["Nationwide Building Society", "Banking"], ["YAPI VE KREDİ BANKASI", "Banking"], ["Cayden Master Fund LP", "Investments"],
    ["Meritus Trust Company Limited", "Trust services"], ["INMOBILIARIA ARABE S.A.", "Real estate"], ["FRIGELAR COMERCIO E INDUSTRIA LTDA", "Retail and manufacturing"],
    ["Brooksure Ltd", null], ["Bankside Holdings", null], ["Fundamental Partners LLP", null], ["JOÃO BANCROFT", null],
  ])("reads %s as %s", (name, industry) => expect(settle(name)).toBe(industry));
  it("does not trust a name that would mislead", () => {
    const unclear = new RegExp(UNCLEAR_NAME, "i");
    for (const name of ["Banks, Lorne", "Perpetrators of Prime Bank Schemes", "Diamond Foods Following Accounting Scandal", "Cyprus Trading Corporation Plc, Woolworth Plc and Aias Investment Public Ltd"]) expect(name).toMatch(unclear);
    for (const name of ["KPMG", "Bank of America", "BDO Ltd (auditors of AFX Capital Markets Ltd)", "Coinbase, Inc."]) expect(name).not.toMatch(unclear);
  });
  it("files a crypto exchange as crypto before it looks at the regulator's label", () => {
    expect(CRYPTO_BRANDS).toContain("coinbase");
    expect(sectorSql.indexOf("'^(coinbase|")).toBeGreaterThan(0);
    expect(sectorSql.indexOf("'^(coinbase|")).toBeLessThan(sectorSql.indexOf("(bank|bancorp"));
  });
  it("gives a party one industry per regulator", () => {
    for (const groups of Object.values(READ_INDUSTRIES)) {
      const names = Object.values(groups).flat();
      expect(new Set(names).size).toBe(names.length);
      expect(names.every((name) => name === name.toLowerCase().trim())).toBe(true);
    }
  });
});

it("serves every industry address and no others", () => {
  const { rewrites } = JSON.parse(readFileSync("vercel.json", "utf8")) as { rewrites: { source: string }[] };
  const listed = rewrites.map(({ source }) => /^\/sectors\/:slug\((.*)\)$/.exec(source)?.[1]).find(Boolean)?.split("|");
  expect(listed).toEqual(INDUSTRIES.map(industrySlug));
});

describe("cases by industry", () => {
  const sql = (...answers: unknown[][]) => ({ unsafe: async () => answers.shift() ?? [] }) as any;
  const group = (industry: string, regulator: string, country_code: string, cases: number, amount = 0) =>
    ({ industry, regulator, country_code, country_name: country_code, cases, priced: amount ? 1 : 0, amount });

  it("counts the same regulators as the list of cases it links to", async () => {
    const asked: unknown[][] = [];
    const recorder = { unsafe: async (_text: string, params: unknown[]) => { asked.push(params); return [{ groups: [], basis: [], reasons: [] }]; } };
    await listIndustries(recorder as never, {});
    const list = buildOverviewFilter({ sector: "Legal services" }, null).params[0];
    expect(asked[0][0]).toEqual(list);
    expect(list).toEqual(expect.arrayContaining(["SRA", "FRC", "CMA", "ICO"]));
    expect(buildOverviewFilter({}, null).params[0]).not.toContain("SRA");
  });

  it("adds up countries and regulators, and keeps unknown industries out of the table", async () => {
    const data = await listIndustries(sql([{
      groups: [group("Banking", "OCC", "US", 5, 10), group("Banking", "FRB", "US", 4, 5), group("Banking", "FCA", "GB", 6), group("Unclassified", "BCB", "BR", 7), group("Sector not recorded", "FCA", "GB", 1), group("Financial services (unspecified)", "FSS", "KR", 2), group("Other industries", "CMF", "CL", 3)],
      basis: [{ basis: "recorded", cases: 28 }],
      reasons: [{ industry: "Banking", label: null, cases: 9 }, { industry: "Banking", label: "Fraud", cases: 2 }, { industry: "Banking", label: "Money laundering controls", cases: 3 }],
    }], [{ code: "GB", name: "United Kingdom", cases: 7 }]), {});
    expect(data.rows).toHaveLength(1);
    expect(data.rows[0]).toMatchObject({ industry: "Banking", cases: 15, amount: 15, reason: "Money laundering controls", countries: [{ code: "US", cases: 9 }, { code: "GB", cases: 6 }] });
    expect(data).toMatchObject({ cases: 28, unknown: 8, unspecified: 2, other: 3 });
    expect(coverageLine(data)).toBe("The table covers 15 of 28 cases (54%). It leaves out 8 where the industry isn’t known, 2 recorded only as a financial firm and 3 in industries too varied to group.");
  });
  it("counts a case once in the share with a reason, however many it has", async () => {
    const data = await industryDetail(sql([{
      countries: [{ code: "GB", name: "UK", cases: 3, priced: 0, amount: 0, largest: 0 }], basis: [{ basis: "name", cases: 3 }],
      reasons: [{ country_code: "GB", label: "Fraud", ids: ["a", "b"] }, { country_code: "GB", label: "Conduct", ids: ["a"] }, { country_code: "GB", label: null, ids: ["c"] }], median: null, largest: [],
    }]), "Banking", {});
    expect(data).toMatchObject({ cases: 3, withReason: 2, median: null, largest: [], reasons: [{ label: "Fraud", cases: 2 }, { label: "Conduct", cases: 1 }] });
  });
});

describe("industry pages", () => {
  it("has a page for every named industry and none for unknown ones", () => {
    for (const name of INDUSTRIES) expect(industryFromSlug(industrySlug(name))).toBe(name);
    for (const slug of ["unclassified", "sector-not-recorded", "other-industries", "nope", undefined]) expect(industryFromSlug(slug)).toBeNull();
  });
  it("uses each stored theme for one reason only", () => {
    const codes = REASONS.flatMap((reason) => reason.codes);
    expect(new Set(codes).size).toBe(codes.length);
    expect(codes.every(isThemeCategory)).toBe(true);
  });
  it("links to the same cases it counted", () => {
    expect(decodeURIComponent(casesHref("Banking", { country: "GB", reason: "Fraud", years: [2025, 2026] }))).toBe("/fines/actions?sector=Banking&country=GB&theme=FRAUD,FRAUD_RISK&year=2025,2026");
    expect(recentYears(new Date("2026-12-31T23:59:59Z"))).toEqual([2022, 2023, 2024, 2025, 2026]);
  });
  it("never rounds a small share to nothing or a large one to everything", () => {
    expect([percent(1, 1000), percent(999, 1000), percent(1000, 1000), percent(0, 0)]).toEqual(["under 1%", "over 99%", "100%", "0%"]);
    expect(basisLine({ recorded: 3, name: 1, unknown: 9 })).toBe("How we know the industry: the regulator stated it (75%) and the firm’s name says so (25%).");
  });
});

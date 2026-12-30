import { describe, expect, it } from "vitest";
import type { DbReadyRecord } from "../lib/euFineHelpers.js";
import { adoptSameCases, adoptStoredRows, findStoredCopies } from "../lib/adoptStoredRows.js";

const record = (contentHash: string, finalNoticeUrl: string, dateIssued = "2025-12-02", firmIndividual = "One Bank") => ({ contentHash, firmIndividual, finalNoticeUrl, sourceUrl: finalNoticeUrl, dateIssued }) as DbReadyRecord;
const stored = (contentHash: string, noticeUrl: string, updatedAt = "2026-04-17", dateIssued = "2025-12-02", firmIndividual = "One Bank") => ({ contentHash, firmIndividual, noticeUrl, dateIssued, updatedAt });

describe("matching a record to the row already stored for its notice", () => {
  it("updates the newest stored row when the wording or address changed", () => {
    const dk = record("new", "https://www.finanstilsynet.dk/tilsyn/inspektionsredegoerelser-og-afgoerelser/2022/jun/velliv");
    expect(adoptStoredRows([dk], [stored("old", "https://www.finanstilsynet.dk/tilsyn/inspektion-og-afgoerelser/2022/jun/velliv", "2026-04-05"), stored("newer", "https://www.finanstilsynet.dk/tilsyn/inspektion-og-afgoerelser/2022/jun/velliv")])).toBe(1);
    expect(dk.contentHash).toBe("newer");
  });

  it("takes only the named party's row when a notice is stored for several", () => {
    const rows = [stored("a", "https://x.test/n", "2026-05-01", "2025-12-02", "Party A"), stored("b", "https://x.test/n", "2026-04-01", "2025-12-02", "Party B")];
    const b = record("new", "https://x.test/n", "2025-12-02", "Party B"); const c = record("new2", "https://x.test/n", "2025-12-02", "Party C");
    adoptStoredRows([b], rows); adoptStoredRows([c], rows);
    expect([b.contentHash, c.contentHash]).toEqual(["b", "new2"]);
  });

  it("ignores punctuation that changed when the site moved", () => {
    const row = record("new", "https://www.finanstilsynet.dk/tilsyn/inspektionsredegoerelser-og-afgoerelser/2025/jul/boede-til-kompasbank-as-for-x");
    adoptStoredRows([row], [stored("old", "https://www.finanstilsynet.dk/tilsyn/inspektion-og-afgoerelser/2025/jul/boede-til-kompasbank-a/s-for-x-")]);
    expect(row.contentHash).toBe("old");
  });

  it("leaves known rows, new notices, other dates and shared notices alone", () => {
    const known = record("a", "https://x.test/1"); const fresh = record("b", "https://x.test/2"); const other = record("c", "https://x.test/3", "2026-01-01");
    const [one, two] = [record("d", "https://x.test/4"), record("e", "https://x.test/4")];
    const rows = [stored("a", "https://x.test/1"), stored("z", "https://x.test/1"), stored("y", "https://x.test/3"), stored("w", "https://x.test/4")];
    expect(adoptStoredRows([known, fresh, other, one, two], rows)).toBe(0);
    expect([known, fresh, other, one, two].map((item) => item.contentHash)).toEqual(["a", "b", "c", "d", "e"]);
  });

  it("finds the older copies of a corrected record, and never another party on the notice", () => {
    const now = { ...record("k", "https://x.test/n", "2024-05-22", "Cement GP"), sourceUrl: "https://x.test/doc" };
    const rows = [
      stored("k", "https://x.test/n", "2026-12-24", "2024-05-22", "Cement GP"),
      stored("old", "https://x.test/n", "2026-04-16", "2024-05-22", "the investment fund manager Cement GP"),
      { ...stored("nopdf", "https://x.test/doc?language=en", "2026-04-29", "2024-05-22", "Cement GP"), sourceUrl: "https://x.test/doc?language=en" },
      stored("other", "https://x.test/n", "2026-04-16", "2024-05-22", "Glacier Capital"),
      stored("later", "https://x.test/n", "2026-04-16", "2025-01-01", "Cement GP"),
    ];
    expect(findStoredCopies([now], rows).map((item) => item.copy)).toEqual(["old", "nopdf"]);
  });

  it("uses the name the row had until now, for a party that is no longer named", () => {
    const now = record("k", "https://x.test/n", "2024-05-22", "Unnamed individual (FTDK)");
    const rows = [stored("k", "https://x.test/n", "2026-04-18", "2024-05-22", "Personen"), stored("old", "https://x.test/n", "2026-04-05", "2024-05-22", "Personen")];
    expect(findStoredCopies([now], rows)).toEqual([{ kept: "k", copy: "old" }]);
  });

  it("does not match on an address that several incoming records share", () => {
    const both = [record("a", "https://x.test/list", "2024-05-22", "One Bank"), record("b", "https://x.test/list", "2024-05-22", "Two Bank")];
    expect(findStoredCopies(both, [stored("old", "https://x.test/list", "2026-04-05", "2024-05-22", "One Bank")])).toEqual([]);
  });

  it("tells spellings of one party from a different party with a similar name", () => {
    const isCopy = (now: string, old: string) => findStoredCopies(
      [record("k", "https://x.test/n", "2024-05-22", now)], [stored("old", "https://x.test/n", "2026-04-05", "2024-05-22", old)]).length === 1;
    for (const [now, old] of [
      ["Unnamed investment fund manager", "an investment fund manager"], ["Mr Thierry GRUN", "the réviseur d’entreprises agréé (approved statutory auditor), Mr Thierry GRUN"],
      ["Unnamed réviseur d’entreprises agréé (approved statutory auditor)", "a réviseur d’entreprises agréé (“approved statutory auditor”)"],
      ["Unnamed alternative investment fund managers (three)", "three alternative investment fund managers"], ["Celina Fondförvaltning AB", "Celina Fondförvaltning"],
      ["Funds Avenue S.A.", "Funds Avenue S.A. (formerly Fuchs Asset Management S.A.)"],
    ]) expect([now, isCopy(now, old)]).toEqual([now, true]);
    for (const [now, old] of [
      ["Danske Bank", "Former CEO of Danske Bank"], ["Danske Bank", "the former director of Danske Bank"], ["Nordea", "Nordea Liv & Pension"], ["Spar Nord Bank", "Nord Bank"],
    ]) expect([old, isCopy(now, old)]).toEqual([old, false]);
  });
});

describe("Belgium, where a notice has one line whoever it names", () => {
  const belgian = (hash: string, name: string, notice = "https://fsma.test/n") => ({ ...record(hash, notice, "2025-12-02", name), regulator: "FSMA" }) as DbReadyRecord;
  const rows = [stored("old", "https://fsma.test/n", "2026-04-16", "2025-12-02", "Example Person"), stored("newer", "https://fsma.test/n", "2026-12-03", "2025-12-02", "A et B")];
  it("does not store the case again when a name is removed, and brings the named copy into line", () => {
    const row = belgian("new", "Unnamed party (FSMA)");
    expect(adoptStoredRows([row], rows)).toBe(1);
    expect(row.contentHash).toBe("newer");
    expect(findStoredCopies([row], rows)).toEqual([{ kept: "newer", copy: "old" }]);
  });
  it("leaves two lines that share a notice alone, and other regulators as they were", () => {
    const pair = [belgian("x", "Bank A"), belgian("y", "Bank B")];
    expect(adoptStoredRows(pair, rows)).toBe(0);
    expect(findStoredCopies(pair, rows)).toEqual([]);
    const other = { ...belgian("z", "Unnamed party"), regulator: "AMF" } as DbReadyRecord;
    expect(adoptStoredRows([other], rows)).toBe(0);
    expect(findStoredCopies([other], rows)).toEqual([]);
  });
});

describe("the check every other collection gets", () => {
  const own = (contentHash: string, url: string, over: Partial<Parameters<typeof adoptSameCases>[1][number]> = {}) => ({ ...stored(contentHash, url), hasNotice: true, ...over });

  it("keeps a case on its row when only our reading of it changed", () => {
    const same = record("new", "https://x.test/n"); const renamed = record("new2", "https://x.test/m", "2025-12-02", "two former agents of One Bank");
    expect(adoptSameCases([same, renamed], [own("hidden", "https://x.test/n", { hidden: true, updatedAt: "2026-12-01" }), own("old", "https://x.test/n"), own("fixed", "https://x.test/m", { firmIndividual: "A. Person" })])).toBe(2);
    expect([same.contentHash, renamed.contentHash]).toEqual(["old", "fixed"]);
  });

  it("never joins cases on a list page, a shared notice, or a notice stored for other parties", () => {
    const list = record("a", "https://x.test/list"); const [one, two] = [record("b", "https://x.test/s"), record("c", "https://x.test/s", "2025-12-02", "Two Bank")];
    const third = record("d", "https://x.test/p", "2025-12-02", "Third Bank"); const noNotice = { ...record("e", ""), sourceUrl: "https://x.test/src" };
    const rows = [own("l1", "https://x.test/list"), own("l2", "https://x.test/list", { dateIssued: "2024-01-01" }), own("s", "https://x.test/s"),
      own("p1", "https://x.test/p"), own("p2", "https://x.test/p", { firmIndividual: "Two Bank" }), { ...stored("src", "https://x.test/src"), hasNotice: false }];
    expect(adoptSameCases([list, one, two, third, noNotice], rows)).toBe(0);
  });
});

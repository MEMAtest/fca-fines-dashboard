import { describe, expect, it } from "vitest";
import type { DbReadyRecord } from "../lib/euFineHelpers.js";
import { adoptStoredRows } from "../lib/adoptStoredRows.js";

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
});

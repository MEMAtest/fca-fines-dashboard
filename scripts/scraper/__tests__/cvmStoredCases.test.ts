import { describe, expect, it } from "vitest";
import type { DbReadyRecord } from "../lib/euFineHelpers.js";
import { adoptStoredCvmCases, findSupersededCvmCases, findUnpublishedCvmCases, type StoredCvmCase } from "../lib/cvmStoredCases.js";

const record = (contentHash: string, processId: string, firmIndividual: string) =>
  ({ contentHash, firmIndividual, rawPayload: JSON.stringify({ processId }) }) as DbReadyRecord;
const stored = (id: string, contentHash: string, processId: string, firm: string, updatedAt: string): StoredCvmCase => ({ id, contentHash, processId, firm, updatedAt });

describe("CVM cases that move on", () => {
  const rows = [
    stored("1", "nov", "199/1", "Ana Lima", "2026-11-18"), stored("2", "dec", "199/1", "Ana Lima", "2026-12-23"),
    stored("3", "bob", "199/1", "Bob Reis", "2026-12-23"), stored("4", "gone", "200/7", "Carla Dias", "2026-11-01"),
  ];

  it("updates the newest row for that person and case, and lists only its earlier steps", () => {
    const records = [record("new", "199/1", "Ana Lima"), record("bob", "199/1", "Bob Reis")];
    expect(adoptStoredCvmCases(records, rows)).toBe(1);
    expect(records.map((item) => item.contentHash)).toEqual(["dec", "bob"]);
    expect(findSupersededCvmCases(records, rows)).toEqual(["1"]);
  });

  it("keeps the same person in another case, and new people, as rows of their own", () => {
    const records = [record("x", "300/2", "Ana Lima"), record("y", "199/1", "Davi Souza"), record("z", "", "Ana Lima")];
    expect(adoptStoredCvmCases(records, rows)).toBe(0);
    expect(findSupersededCvmCases(records, rows)).toEqual([]);
  });

  it("never archives a case the source did not return, but reports it", () => {
    const records = [record("bob", "199/1", "Bob Reis"), record("dec", "199/1", "Ana Lima")];
    expect(findSupersededCvmCases(records, rows)).toEqual(["1"]);
    expect(findUnpublishedCvmCases(records, rows).map((row) => row.id)).toEqual(["4"]);
  });

  it("knows a firm whose accents were dropped or that is now in liquidation", () => {
    const old = [stored("5", "old", "400/1", "QI Títulos e Valores S.A.", "2026-11-17")];
    const now = [record("n", "400/1", "QI TITULOS E VALORES S.A. - EM LIQUIDAÇÃO EXTRAJUDICIAL")];
    expect(adoptStoredCvmCases(now, old)).toBe(1);
    const both = [record("n1", "400/1", "QI Titulos e Valores S.A."), record("n2", "400/1", "QI Títulos e Valores S.A. - em liquidação")];
    expect(adoptStoredCvmCases(both, old)).toBe(1);
    expect(new Set(both.map((item) => item.contentHash)).size).toBe(2);
  });
});

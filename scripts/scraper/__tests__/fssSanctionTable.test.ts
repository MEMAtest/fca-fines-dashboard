import { describe, expect, it } from "vitest";
import { fssFines, fssOutcomeWithoutFine, readFssSanctionTable } from "../lib/fssSanctionTable.js";
import { koreanWonSums } from "../lib/koreanWon.js";
import { printedLines } from "../lib/pdfRows.js";
import { parseFssSanctionsPdfText } from "../scrapeFssSanctions.js";

describe("Korean sums", () => {
  it.each([
    ["1억6,400만원", 164_000_000], ["387억 45백만원", 38_745_000_000], ["1,723억 3천4백만원", 172_334_000_000],
    ["924억 7천 5백만원", 92_475_000_000], ["4천 2백만원", 42_000_000], ["43.16억원", 4_316_000_000], ["36억 5,010만원", 3_650_100_000],
    ["19.2백만원", 19_200_000], ["23,000,000원", 23_000_000], ["3억7천만원", 370_000_000], ["5천만원", 50_000_000],
  ])("reads %s", (text, won) => expect(koreanWonSums(text)).toEqual([won]));
  it("reads no sum where none is printed", () => expect(koreanWonSums("퇴직자 위법·부당사항 2명")).toEqual([]));
});

describe("lines in printed order", () => {
  it("puts a number stored after its words back where it is printed", () => {
    const at = (text: string, x: number, y: number, width: number) => ({ text, x, y, width, size: 14 });
    expect(printedLines([at("과태료", 144, 500, 36), at("백만원", 204, 500, 36), at("100", 186, 501, 18), at("임원", 60, 470, 24)]))
      .toEqual(["과태료 100백만원", "임원"]);
  });
});

describe("FSS sanctions table", () => {
  it("gives a row the lines printed above and below its label", () => {
    const table = readFssSanctionTable([
      "3. 제재조치내용", "제재대상 제재내용", "￭ 기관주의, 과태료 부과(1억6,400만원),", "기 관", "과징금 부과(12억4,300만원)",
      "￭ 견책 상당 통보 2명", "임 원 ￭ 주의 상당 통보 1명", "￭ 견책 1명", "직 원 ￭ 과태료 25백만원 1명",
    ].join("\n"));
    expect(table).toEqual({
      institution: "￭ 기관주의, 과태료 부과(1억6,400만원), 과징금 부과(12억4,300만원)",
      executives: "￭ 견책 상당 통보 2명 ￭ 주의 상당 통보 1명 ￭ 견책 1명", staff: "￭ 과태료 25백만원 1명",
    });
    expect(fssFines(table.institution)).toEqual({ sum: 1_407_000_000, unread: false });
  });
  it("does not count a fine that was waived or only recommended, and says when a sum cannot be read", () => {
    expect(fssFines("과태료 부과면제, 과징금 12백만원")).toEqual({ sum: 12_000_000, unread: false });
    expect(fssFines("기관주의, 과태료 면제")).toEqual({ sum: null, unread: false });
    expect(fssFines("금융위원회에 과태료 부과 건의")).toEqual({ sum: null, unread: false });
    expect(fssFines("과태료 백만원")).toEqual({ sum: null, unread: true });
  });
  it("says how a case with no fine on the firm ended", () => {
    const row = (institution: string | null, staff: string | null = null) => fssOutcomeWithoutFine({ institution, executives: "해당사항 없음", staff });
    expect(row("기관경고")).toContain("a formal warning to the firm");
    expect(row("업무 전부정지 3월")).toContain("business suspended");
    expect(row("등록취소, 기관경고")).toContain("licence cancelled");
    expect(row(null, "과태료 25백만원 2명")).toContain("action against staff, not against the firm");
    expect(row(null)).toContain("no penalty on the firm");
  });
  it("reads the layout that calls the table 조치내용 and leaves staff fines out of the firm's sum", () => {
    const read = parseFssSanctionsPdfText("2. 조치일 : 2026. 10. 29.\n3. 조치내용\n대상 내 용\n기관 과태료 39.6백만원\n임원 해당사항 없음\n직원 등 과태료 2백만원 1명\n4. 조치대상사실\n(1) 계약내용 준수의무 위반");
    expect(read).toMatchObject({ parsed: true, amount: 39_600_000, amountReviewReason: null, outcomeNote: null, violationSummary: "계약내용 준수의무 위반" });
  });
});

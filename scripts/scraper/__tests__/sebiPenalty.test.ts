import { describe, expect, it } from "vitest";
import { orderIsAgainst, readSebiPenalty, rupeesInWords } from "../lib/sebiPenalty.js";

const order = (directions: string) => "The matter was heard at length. ".repeat(60) + "In view of the foregoing, I, in exercise of the powers conferred upon me under Section 19 of the SEBI Act, hereby issue the following directions: " + directions;
const read = (directions: string) => readSebiPenalty(order(directions));
const PAY = " The Noticee shall remit / pay the said amount of penalty within a period of forty-five days.";

describe("the penalty in an Indian order", () => {
  it.each([["Five Lakhs Only", 500_000], ["Rupees One Crore Ten Lakhs only", 11_000_000], ["Seventy Seven Lakh Fifty Seven Thousand Two Hundred Thirty Two", 7_757_232], ["One Cr. Only", 10_000_000], ["Proprietor of", null]])("%s", (words, value) => expect(rupeesInWords(words)).toBe(value));

  it("adds the penalties one person must pay", () => {
    expect(read("a) The Noticee is hereby imposed with penalty of Rs.5,00,000/-(Rupees Five Lakhs Only) under Section 15HA of the SEBI Act and Rs.1,00,000/- (Rupees One Lakh Only) under Section 15EB of the SEBI Act;" + PAY)).toMatchObject({ kind: "read", amount: 600_000, several: false });
  });
  it("adds a table, also when its words wrap, and says several people owe it", () => {
    expect(read("d. The Noticees are hereby imposed with the following monetary penalties: Noticee Name of the Noticee Penal Provision Amount 1. First Person 8,00,000/- (Eight Lakhs) 2. Second Person 20,00,000/- (Twenty 26) Lakhs) The Noticees shall remit / pay the said amount")).toMatchObject({ amount: 2_800_000, several: true });
    expect(read("I hereby impose the following monetary penalty on the following Noticees: Noticee Name Penalty Amount (Rs.) 1 First Person 1 crore 2 Second Person 25 lakh The Noticees shall pay")).toMatchObject({ amount: 12_500_000, several: true });
  });
  it("accepts figures alone only when the total proves them", () => {
    const rows = "The Noticees are hereby imposed with the following penalties: Name of the Noticee Penalty 1. First Rs. 5,00,000/- 2. Second Rs. 1,00,000/-";
    expect(read(rows + " TOTAL Rs. 6,00,000/- The Noticees shall pay")).toMatchObject({ amount: 600_000 });
    expect(read(rows + " The Noticees shall pay").kind).toBe("unclear");
    expect(read(rows + " TOTAL Rs. 9,00,000/- The Noticees shall pay").kind).toBe("unclear");
  });
  it("gives no amount when figures and words disagree", () => {
    expect(read("The Noticee is hereby imposed with penalty of Rs.10,00,000/-(Rupees One Lakh Only) under Section 15HA of the SEBI Act;" + PAY).kind).toBe("unclear");
  });
  it("ignores a page footer that falls inside a sum", () => {
    expect(read("The Noticee is hereby imposed with penalty of Rs.1,00,000/- (Rupees One\nOrder in the matter of Example Page 12 of 20\nLakh Only) under Section 15HA;" + PAY)).toMatchObject({ amount: 100_000, several: false });
  });
  it("does not read a year at a line end as lakhs", () => {
    expect(read("The Noticees are hereby imposed with the following penalties: Noticee Name of Noticee Penalty 1 First Section 15EB of the SEBI Rs. 1,00,000/- (Rupees One Act, 1992 Lakh only) 2 Second Section 15HA of the SEBI Rs. 5,00,000/- (Rupees Five Act, 1992 Lakh only) The Noticees shall pay")).toMatchObject({ amount: 600_000 });
  });
  it("does not guess whether several people owe a sum together or each", () => {
    expect(read("Noticee No.2 to 5 are hereby imposed with penalty of Rs.5,00,000/- (Rupees Five Lakhs Only) under Section 15HA of the SEBI Act." + PAY).kind).toBe("unclear");
    expect(read("Noticee Nos. 1 & 2 are hereby imposed with penalty of Rs.5,00,000/- (Rupees Five Lakhs Only), each, under Section 15HA." + PAY).kind).toBe("unclear");
    expect(read("The Noticees 1 to 3 are hereby imposed with penalty of Rs.5,00,000/- (Rupees Five Lakhs Only) to be paid jointly and severally." + PAY)).toMatchObject({ amount: 500_000, several: true });
    expect(read("Noticee No. 2 is hereby imposed with penalty of Rs.5,00,000/- (Rupees Five Lakhs Only) under Section 15HA." + PAY)).toMatchObject({ amount: 500_000, several: true });
  });
  it("notices when the order is against somebody other than the company in its title", () => {
    const text = 'In the matter of Sample Textile Industries Ltd, SEBI made an order against Mr Ravi Example (hereinafter referred to as the “Noticee”) in the matter of shares of Sample Textile Industries Ltd';
    expect(orderIsAgainst(text, "Sample Textile Industries Ltd")).toBe(false);
    expect(orderIsAgainst(text, "Mr. Ravi Example")).toBe(true);
  });
  it("ignores penalties the judge only discusses, and orders with none", () => {
    expect(read("I note that penalties imposed in similar cases range between Rs.1 lakh to Rs 5 lakh. The matter is closed.").kind).not.toBe("read");
    expect(read("the Noticee shall cease and desist from acting as an adviser.").kind).toBe("none");
    expect(read("dispose of the proceedings without imposing any monetary penalty.").kind).not.toBe("read");
  });
});

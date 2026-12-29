import { describe, expect, it } from "vitest";
import { dropRepeatedSentences, findBrokenOpenings, findRepeatedSentences, splitSentences } from "./articleSentences.js";

// Wording from the draft rejected on 28 December 2026.
const REDCARE = "BaFin imposed a fine of EUR 140,000 on Redcare Pharmacy N.V. for violations of the Market Abuse Regulation.";
const ORDER = "BaFin issued a supervisory order against V-Bank AG.";
const REQUIRES = "The order requires the bank to ensure its business organisation is proper and to hold additional own funds.";

describe("splitting sentences", () => {
  it("does not end a sentence inside a name or a short form", () => {
    expect(splitSentences(`${REDCARE} The fine was set in December.`)).toEqual([REDCARE, "The fine was set in December."]);
    for (const text of ["GRUPO TRIGO S.A. was fined.", "Mr. Hardy was fined.", "Act No. 9 of 2017 applies.", "Acme Inc. and Beta Ltd. were fined.", "It paid approx. 3m."]) {
      expect(splitSentences(text)).toEqual([text]);
    }
  });
});

describe("repeated sentences", () => {
  it("never leaves half a sentence behind", () => {
    const result = dropRepeatedSentences(`${REDCARE} It was published later.\n\n## Key Enforcement Actions\n\n${REDCARE} The notice records the date.`);
    expect(result).not.toMatch(/^for (?:violations|breaches)/m);
    expect(findBrokenOpenings(result)).toEqual([]);
  });

  it("keeps a repeat when the next sentence depends on it", () => {
    const text = `${ORDER} ${REQUIRES}\n\n## Analysis\n\n${ORDER} It must also report on progress.`;
    expect(dropRepeatedSentences(text)).toBe(text);
    expect(findRepeatedSentences(text)).toMatchObject([{ needed: true }]);
  });

  it("always drops a second 'not verified' line, and a bullet that held nothing else", () => {
    const stock = "The monetary amount for this action is not verified.";
    expect(dropRepeatedSentences(`One. ${stock}\n\nTwo. ${stock} The case is closed.\n\n- **Amounts:** x\n- ${stock}`))
      .toBe(`One. ${stock}\n\nTwo. The case is closed.\n\n- **Amounts:** x`);
  });
});

describe("paragraphs that open mid-sentence", () => {
  it("finds the fragment but allows names in small letters", () => {
    expect(findBrokenOpenings("for breaches of the Market Abuse Regulation. The notice says so.")).toHaveLength(1);
    expect(findBrokenOpenings("eToro (UK) Ltd was fined.\n\n- iFAST was fined.\n\nflatexdegiro SE was fined.", ["flatexdegiro SE"])).toEqual([]);
  });
});

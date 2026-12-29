import { describe, expect, it } from "vitest";
import { dropRepeatedSentences, findBrokenOpenings, findRepeatedSentences, findSentencesAbout, removeClaims, splitSentences } from "./articleSentences.js";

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

describe("the opening of a bullet", () => {
  it("is kept, because the rest of the bullet means nothing without it", () => {
    const opening = "- MAS revoked the major payment institution licence of Bsquared Technology Pte Ltd on 20 May 2026.";
    const text = `MAS revoked the major payment institution licence of Bsquared Technology Pte Ltd on 20 May 2026.\n\n${opening} Licence revocation is the outcome.`;
    expect(dropRepeatedSentences(text)).toBe(text);
  });
});

describe("a claim nobody can support", () => {
  it("is cut, and nothing else is", () => {
    const text = "FinCEN fined Western Union USD 184,000,000. Compliance professionals should watch whether future FinCEN actions continue to target money services businesses. DNB fined CCV Netherlands B.V.";
    expect(removeClaims(text, ["Compliance professionals should watch whether future FinCEN actions continue to target money services businesses."]))
      .toBe("FinCEN fined Western Union USD 184,000,000. DNB fined CCV Netherlands B.V.");
    expect(removeClaims(text, ["A penalty of USD 5 on someone else entirely was imposed"])).toBe(text);
  });
});

describe("finding the sentence a reviewer means", () => {
  const bullet = "- Suri-Change had its licences withdrawn by DNB, a decision taken on 18 October 2023 and published on 30 May 2025, which places a Dutch licence outcome beside the CCV fine.";
  const text = `DNB fined CCV Group B.V. EUR 2,650,000 on 13 July 2026.\n\n${bullet}\n- Get betal AB lost its authorisation as a payment institution. The decision applies immediately.`;

  it("works from a paraphrase or from the words it quotes", () => {
    expect(findSentencesAbout(text, "The Suri-Change decision was published on 30 May 2025.").map((item) => item.text)).toEqual([bullet]);
    expect(findSentencesAbout(text, "Key Takeaways: 'published on 30 May 2025' for Suri-Change is not supported.").map((item) => item.text)).toEqual([bullet]);
    expect(findSentencesAbout(text, "MAS revoked the licence of Bsquared Technology.")).toEqual([]);
  });

  it("keeps the bullet mark and label when the first sentence goes", () => {
    const bullets = "- Alpha Bank was fined EUR 5 for late filings.\n- **Barclays:** The FCA fined Barclays Bank GBP 40 million over Qatari arrangements. Boards should test disclosure controls.\n- The FCA fined Gamma Bank GBP 7 million over Swiss accounts. Boards should test account controls.";
    expect(removeClaims(bullets, ["The FCA fined Barclays Bank GBP 40 million over Qatari arrangements.", "The FCA fined Gamma Bank GBP 7 million over Swiss accounts."]))
      .toBe("- Alpha Bank was fined EUR 5 for late filings.\n- **Barclays:** Boards should test disclosure controls.\n- Boards should test account controls.");
  });

  it("takes a sentence that only follows on from it as well", () => {
    expect(removeClaims(text, ["Get betal AB lost its authorisation as a payment institution."])).not.toContain("applies immediately");
  });
});

describe("paragraphs that open mid-sentence", () => {
  it("finds the fragment but allows names in small letters", () => {
    expect(findBrokenOpenings("for breaches of the Market Abuse Regulation. The notice says so.")).toHaveLength(1);
    expect(findBrokenOpenings("eToro (UK) Ltd was fined.\n\n- iFAST was fined.\n\nflatexdegiro SE was fined.", ["flatexdegiro SE"])).toEqual([]);
  });
});

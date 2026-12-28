import { expect, it } from "vitest";
import { inSentence } from "./caseFacts.js";

it("keeps abbreviations in capitals inside a sentence", () => {
  expect(["AML", "Principles", "Client Money", "CASS Breaches"].map(inSentence)).toEqual(["AML", "principles", "client money", "CASS breaches"]);
});

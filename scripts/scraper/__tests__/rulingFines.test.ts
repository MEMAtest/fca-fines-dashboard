import { describe, expect, it } from "vitest";
import { readBdiFine, readCssfFine } from "../lib/rulingFines.js";

const ruling = (party: string, rest = "la sanzione amministrativa pecuniaria di € 100.000.") =>
  `propone una sanzione amministrativa pecuniaria di € 130.000, trasmettendo i relativi atti; DISPONE CHE ${party} sia inflitta, per le irregolarità sopra indicate, ${rest} -omissis- IL GOVERNATORE`;

describe("fines read from Bank of Italy rulings", () => {
  it("takes the sum imposed, not the sum the inspectors proposed", () => {
    expect(readBdiFine(ruling("a Cherry Bank Spa"), "Cherry Bank Spa")).toBe(100_000);
    expect(readBdiFine(ruling("1 Provvedimenti sanzionatori a illimity Bank Spa"), "illimity Bank Spa")).toBe(100_000);
  });

  it("never gives a bank the fine of a person who worked there", () => {
    expect(readBdiFine(ruling("a Mario Rossi, in qualità di amministratore delegato di Cherry Bank Spa,"), "Cherry Bank Spa")).toBeNull();
    expect(readBdiFine(ruling("a Mario Rossi"), "Cherry Bank Spa")).toBeNull();
    expect(readBdiFine(ruling("ai componenti di Cherry Bank Spa", "le sanzioni: - A, € 25.000; - B, € 16.000."), "Cherry Bank Spa")).toBeNull();
  });

  it("adds the sums when one bank is fined for each breach", () => {
    const text = "DISPONE CHE a Banca Sistema Spa, siano inflitte le sanzioni amministrative pecuniarie: - per la violazione del limite, € 100.000; - per la violazione degli obblighi, € 85.000. IL GOVERNATORE";
    expect(readBdiFine(text, "Banca Sistema Spa")).toBe(185_000);
  });

  it("gives nothing for an order without a fine", () => {
    expect(readBdiFine("DISPONE CHE a Credimi Spa, sia inflitta, in alternativa alla sanzione amministrativa pecuniaria, la sanzione consistente nell’ordine", "Credimi Spa")).toBeNull();
  });
});

describe("fines read from CSSF notices", () => {
  it("reads the ways the CSSF writes a sum", () => {
    expect(readCssfFine("the CSSF imposed an administrative fine of EUR 283,000 (in words: two-hundred eighty-three thousand euros) on X")).toBe(283_000);
    expect(readCssfFine("the CSSF imposed an administrative fine amounting to 40,000 (forty thousand) on X")).toBe(40_000);
    expect(readCssfFine("the CSSF has imposed two administrative fines amounting to a total amount of EUR 1,015,000 on X: an amount of EUR 250,000 and an amount of EUR 765,000")).toBe(1_015_000);
  });

  it("gives nothing for a reprimand or a range for several people", () => {
    expect(readCssfFine("the CSSF imposed a reprimand on X under the Law of 19 December 2020")).toBeNull();
    expect(readCssfFine("the CSSF imposed an administrative fine of between 3,250 euros and 3,500 euros on each of the members of the board")).toBeNull();
  });
});

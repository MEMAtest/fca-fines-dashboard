import { describe, expect, it } from "vitest";
import { lastFrenchOrder, newestNotice } from "./check-official-lists.js";
import { readNames, shrankTooMuch } from "./lib/sanctionedNames.js";

const UN = `<CONSOLIDATED_LIST dateGenerated="2026-12-27T00:00:00Z"><INDIVIDUALS>
<INDIVIDUAL><NATIONALITY><VALUE>Iran (Islamic Republic of)</VALUE></NATIONALITY><INDIVIDUAL_ADDRESS><COUNTRY>Iran (Islamic Republic of)</COUNTRY></INDIVIDUAL_ADDRESS><INDIVIDUAL_PLACE_OF_BIRTH><COUNTRY>Iraq</COUNTRY></INDIVIDUAL_PLACE_OF_BIRTH></INDIVIDUAL>
</INDIVIDUALS><ENTITIES><ENTITY><ENTITY_ADDRESS><COUNTRY>Mali</COUNTRY></ENTITY_ADDRESS><ENTITY_ADDRESS><COUNTRY>na</COUNTRY></ENTITY_ADDRESS></ENTITY></ENTITIES></CONSOLIDATED_LIST>`;
const UK = `<Designations><DateGenerated>23/12/2026</DateGenerated><Designation><IndividualEntityShip>Ship</IndividualEntityShip><CurrentBelievedFlagOfShip>Panama</CurrentBelievedFlagOfShip></Designation></Designations>`;
const EU = `<export generationDate="2026-12-16T10:00:00"><sanctionEntity id="1"><subjectType code="person" /><citizenship countryIso2Code="RU" /><birthdate countryIso2Code="UA" /><address countryIso2Code="00" /></sanctionEntity></export>`;
const US = `<sdnList><Publish_Date>12/18/2026</Publish_Date><sdnEntry><sdnType>Entity</sdnType><addressList><address><country>Korea, North</country></address></addressList></sdnEntry><sdnEntry><sdnType>Vessel</sdnType><vesselInfo><vesselFlag>None Identified</vesselFlag></vesselInfo></sdnEntry><sdnEntry><sdnType>Individual</sdnType><nationalityList><nationality><country>Atlantis</country></nationality></nationalityList></sdnEntry></sdnList>`;

describe("counting sanctioned names", () => {
  it("counts a record once per country and ignores place of birth", () => {
    expect(readNames("un", UN, 1)).toMatchObject({ publishedAt: "2026-12-27", records: 2, countries: { IR: [1, 0, 0], ML: [0, 1, 0] }, unknown: [] });
    expect(readNames("eu", EU, 1)).toMatchObject({ publishedAt: "2026-12-16", countries: { RU: [1, 0, 0] } });
  });

  it("reads each list's own date format and ship flags", () => {
    expect(readNames("uk", UK, 1)).toMatchObject({ publishedAt: "2026-12-23", countries: { PA: [0, 0, 1] } });
  });

  it("reports a country it does not know instead of dropping it", () => {
    expect(readNames("us", US, 1)).toMatchObject({ publishedAt: "2026-12-18", records: 3, countries: { KP: [0, 1, 0] }, unknown: ["Atlantis"] });
  });

  it("refuses a file that is cut short or has shrunk too far", () => {
    expect(() => readNames("us", US)).toThrow(/Only 3 records/);
    expect(shrankTooMuch(700, 1000)).toBe(true);
    expect(shrankTooMuch(980, 1000)).toBe(false);
    expect(shrankTooMuch(5, null)).toBe(false);
  });
});

describe("noticing a changed list", () => {
  it("finds the newest order that changed the French list, not the order it changes", () => {
    expect(lastFrenchOrder("l’arrêté du 15 avril 2026 modifiant l’arrêté du 12 février 2010; arrêté du 18 avril 2025&nbsp;modifiant l’arrêté")).toBe("2026-04-15");
    expect(lastFrenchOrder("<p>rien</p>")).toBeNull();
  });
  it("skips notices about something else", () => {
    expect(newestNotice([{ title: "Another matter", document_number: "1" }, { title: "Cuba Designation as a State Sponsor of Terrorism", document_number: "2" }], /state sponsors? of terrorism/i)).toBe("2");
  });
});

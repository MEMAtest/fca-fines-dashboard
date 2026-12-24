import { describe, expect, it } from "vitest";
import {
  isSfcNonRecord,
  extractSfcFirm,
  parseSfcAmount,
  parseSfcPressReleaseHtml,
  resolveSfcParties,
} from "../scrapeSfc.js";

describe("SFC scraper", () => {
  it("parses SFC API HTML content into an enforcement release", () => {
    const release = parseSfcPressReleaseHtml(
      `
      <html>
        <head>
          <title>SFC reprimands and fines Kylin International (HK) Co., Limited $9 million for fund management failures</title>
          <meta name="date" content="2026-02-09">
        </head>
        <body>
          <div id="content">
            <h1>SFC reprimands and fines Kylin International (HK) Co., Limited $9 million for fund management failures</h1>
            <div class="newsc">
              <p>The Securities and Futures Commission has reprimanded and fined Kylin International (HK) Co., Limited $9 million.</p>
            </div>
          </div>
        </body>
      </html>
      `,
      "26PR19",
    );

    expect(release).toMatchObject({
      refNo: "26PR19",
      dateIssued: "2026-02-09",
    });
    expect(release?.title).toContain("Kylin International");
  });

  it("extracts SFC firm names and fine amounts from titles", () => {
    const title =
      "SFC reprimands and fines Saxo Capital Markets HK Limited $4 million for regulatory breaches over distribution of virtual asset-related products";

    expect(extractSfcFirm(title)).toBe("Saxo Capital Markets HK Limited");
    expect(parseSfcAmount(title, "")).toBe(4_000_000);
  });

  it("names the convicted people when the headline leads with something else", () => {
    const names = (title: string, body: string) => resolveSfcParties(title, body).names;
    expect(names("Telegram chat group host convicted of unlicensed activity", "The Eastern Magistrates’ Court today convicted Mr Wong Ming Chung for providing investment advice without a licence.")).toEqual(["Wong Ming Chung"]);
    expect(names("Court upholds conviction of Law Sai Hung", "The Court of First Instance has dismissed the appeal of Mr Law Sai Hung, a director of Brilliance Capital Management Limited, against his conviction.")).toEqual(["Law Sai Hung"]);
    expect(names("High Court convicts three of false trading", "The Court of First Instance today convicted three individuals, Ms Sit Yi Ki, Ms Lam Wing Ki and Mr Tam Cheuk Hang of conspiracy.")).toEqual(["Sit Yi Ki", "Lam Wing Ki", "Tam Cheuk Hang"]);
    expect(names("Company secretary convicted of insider dealing", "The Eastern Magistrates’ Court today convicted Mr Chow Chiu Chi, company secretary of China Automation Group Limited, of insider dealing.")).toEqual(["Chow Chiu Chi"]);
  });

  it("keeps a company named in the headline, and a prosecution as it was", () => {
    expect(resolveSfcParties("Wai Chun Holdings Group Limited convicted", "The Eastern Magistrates’ Court today convicted Wai Chun Holdings Group Limited and its chairman Mr Lam Ching Kui.").names).toEqual(["Wai Chun Holdings Group Limited"]);
    expect(resolveSfcParties("SFC commences criminal proceedings against Segantii Capital Management", "The SFC has commenced criminal proceedings against Segantii Capital Management, Mr Simon Sadler and Mr Daniel La Rocca.").names).toHaveLength(1);
  });

  it("does not turn the SFC's own ban into a conviction", () => {
    expect(resolveSfcParties("SFC bans Lam Ching Chiu and Wong Siu Fung for five years", "The SFC has banned Mr Lam Ching Chiu and Mr Wong Siu Fung after they were convicted of fraud."))
      .toEqual({ names: ["Lam Ching Chiu and Wong Siu Fung"], criminal: null });
  });

  it("leaves out a headline that names nobody, and sentencing that was put off", () => {
    expect(isSfcNonRecord("SFC-ICAC operation leads to conviction of Convoy Global’s former senior executives", "Four people were convicted at the District Court today.")).toBe(true);
    expect(isSfcNonRecord("Sentencing of two convicted of false trading adjourned", "The Eastern Magistrates’ Courts has ordered reports for Mr Lin Tai Fung following their conviction. The Court adjourned the sentencing.")).toBe(true);
  });

  it("never names a victim as the convicted person", () => {
    const body = "The Eastern Magistrates’ Court today convicted a Telegram group host of defrauding Ms Chan Mei Ling of $2 million.";
    expect(resolveSfcParties("Telegram group host convicted", body).names).toEqual([]);
    expect(resolveSfcParties("Company secretary convicted", "The Court today convicted Mr Chow Chiu Chi of defrauding his client, Ms Chan Mei Ling.").names).toEqual(["Chow Chiu Chi"]);
  });

  it("keeps a convicted company without a company suffix, and a conviction with sentencing to come", () => {
    expect(resolveSfcParties("Segantii Capital Management convicted", "The Court today convicted Segantii Capital Management, Mr Simon Sadler and Mr Daniel La Rocca.").names).toEqual(["Segantii Capital Management"]);
    expect(isSfcNonRecord("Court convicts Wong Tai Man of insider dealing; sentencing adjourned", "The Court today convicted Mr Wong Tai Man of insider dealing. The case was adjourned.")).toBe(false);
  });

  it("applies the same rule when the headline names nobody, and keeps everyone convicted", () => {
    const names = (body: string) => resolveSfcParties("Unlicensed adviser convicted of fraud", body).names;
    expect(names("The Court today convicted Mr Lee Ka Ho of defrauding Ms Chan Mei Ling.")).toEqual(["Lee Ka Ho"]);
    expect(names("The Court today convicted Mr Lee Ka Ho, for defrauding his client, Ms Chan Mei Ling.")).toEqual(["Lee Ka Ho"]);
    expect(names("The Court today convicted Mr Lee Ka Ho, chairman of ABC Limited, and Mr Chan Tai Man of fraud.")).toEqual(["Lee Ka Ho", "Chan Tai Man"]);
    expect(names("The Court today convicted Mr Lee Ka Ho, a licensed representative who deceived Ms Chan Mei Ling and Mr Wong Tai Man into investing.")).toEqual(["Lee Ka Ho"]);
    expect(names("The Court today convicted Mr Lee Ka Ho (Lee) and Mr Chan Tai Man of fraud.")).toEqual(["Lee Ka Ho", "Chan Tai Man"]);
  });

  it("does not publish a conviction that was quashed", () => {
    expect(isSfcNonRecord("Court allows appeal and quashes conviction of Wong Tai Man", "The Court of First Instance has allowed the appeal of Mr Wong Tai Man and quashed his conviction.")).toBe(true);
  });

  it("still names the person when the sentence is turned round, or the SFC acts after a conviction", () => {
    expect(resolveSfcParties("SFC secures first conviction against a solicitor for breaching secrecy provision", "A Hong Kong practicing solicitor, Mr Tse Yin Fung, was convicted today at the Eastern Magistrates’ Courts.").names).toEqual(["Tse Yin Fung"]);
    expect(resolveSfcParties("SFC suspends finfluencer for 16 months", "The SFC has suspended Mr Wong Ming Chung, a finfluencer known as Franky Wong, for 16 months following his criminal conviction.").names).toEqual(["Wong Ming Chung"]);
  });
});

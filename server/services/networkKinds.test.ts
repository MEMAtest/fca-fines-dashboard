import { describe, expect, it } from "vitest";
import { networkName, networkOwner } from "./networkKinds.js";

describe("who runs a network", () => {
  it.each([
    ["HSBC-UK HSBC Bank plc", "HSBC Bank plc"],
    ["MICOS-BANK MIS - Mediobanca Innovation Service S.C.P.A", "Mediobanca Innovation Service S.C.P.A"],
    ["BARCLAYS-CAPITAL - Barclays Capital Inc.", "Barclays Capital Inc."],
    ["DELOITTE-US-ASN - Deloitte Services LP", "Deloitte Services LP"],
    ["UMICH-AS-5 - University of Michigan", "University of Michigan"],
    ["DRAGON-AS Dragon Capital LLC", "Dragon Capital LLC"],
    ["GS-ASN - Goldman Sachs International", "Goldman Sachs International"],
  ])("names the firm behind %s", (registered, name) => expect(networkOwner(registered, 5000)).toEqual({ kind: "firm", name }));

  it("names another company with its own network", () => {
    expect(networkOwner("FBB Flughafen Berlin Brandenburg GmbH", 5000)).toEqual({ kind: "company", name: "FBB Flughafen Berlin Brandenburg GmbH" });
  });

  it.each(["AMAZON-02 - Amazon.com, Inc.", "TENCENT-NET-AP-CN - Tencent Building, Kejizhongyi Avenue", "HETZNER-AS Hetzner Online GmbH", "DIGITALOCEAN-ASN - DigitalOcean, LLC", "HWCLOUDS-AS-AP - HUAWEI CLOUDS", "CDS-AS Capital Online Data Service HK Co Limited", "SBI-NET - Commission Junction Hosting"])(
    "calls %s a data centre and keeps no name", (registered) => expect(networkOwner(registered, 9_000_000)).toEqual({ kind: "hosting", name: null }),
  );

  it.each([
    "BT-UK-AS British Telecommunications Limited", "COMCAST-7922 - Comcast Cable Communications, LLC", "GOOGLE-FIBER - Google Fiber Inc.", "WOW-INTERNET - WideOpenWest Finance LLC", "HYPEROPTIC - Hyperoptic Ltd",
    "ZSCALER-SJC1 - ZSCALER, INC.", "NETSKOPE - Netskope Inc", "CLOUDFLARENET - Cloudflare, Inc.", "APPLE-ENGINEERING - Apple Inc.", // a provider, or a service that hides the real network
    "AS266705 - GABRIEL FRANCISCO ERBETTA", "we-net Dominik Klages", "AXARWIFI Francisco Javier Gordillo Perez", "-Reserved AS-", "", // could be a person, or nobody
  ])("records nothing for %s", (registered) => expect(networkOwner(registered, 5000)).toBeNull());

  it.each(["AS1 - Ernst Mueller", "AS2 - Daniel Moody", "AS3 - Sarah Goldman", "MBANK - Maria Banks", "NET - Adebayo Bankole", "JD-AS Jan Bankowski", "AS6 - Tom Law", "X-AS Carlos Santander", "AS7 - Mike Bloomberg"])(
    "never takes a person for a firm: %s", (registered) => expect(networkOwner(registered, 256)).toBeNull(),
  );

  it("takes a very large network for an internet provider", () => expect(networkOwner("KDDI - KDDI CORPORATION", 15_000_000)).toBeNull());
  it("leaves a plain name alone and keeps it short", () => {
    for (const name of ["Bank of Ireland", "ING Bank N.V.", "NATWEST Group plc", "RCS & RDS SA", "UBS Switzerland AG", "Coca-Cola HBC Schweiz AG"]) expect(networkName(name)).toBe(name);
    expect(networkName("Promethean Consulting Limited - Promethean Consulting Limited")).toBe("Promethean Consulting Limited");
    expect(networkName(`X-AS ${"Long ".repeat(40)}Bank`).length).toBeLessThanOrEqual(80);
  });
});

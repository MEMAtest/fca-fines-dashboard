import { expect, it, vi } from "vitest";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { createHash } from "node:crypto";
import evidence from "../api/country-risk/evidence/[iso2].js";
import country from "../api/country-risk/[iso2].js";

const testKey = "ra_live_" + "x".repeat(43);
vi.mock("./db.js", () => ({
  getSqlClient: () => async (query:string, args: unknown[]) => {
    if (query.includes("FROM developer_api_keys")) {
      expect(args[0]).toBe(createHash("sha256").update(testKey).digest("hex"));
      return [{api_key_id:1,client_id:1,client_status:"active",key_status:"active",
        minute_limit:5,daily_limit:50,last_used_at:"2026-01-01",licence_type:"commercial"}];
    }
    if (query.includes("WITH increments")) return [{minute_count:1, day_count:1}];
    if (query.includes("FROM country_risk_scores") && query.includes("sr.methodology_version = $2")) {
      return [{ sourceMethod: args[1] }];
    }
    return [];
  }
}));

async function request(handler: typeof evidence, format: string, key = testKey, iso2 = "CY") {
  let code = 0;
  let body: unknown;
  const headers: Record<string,string> = {};
  const req = { method:"GET", query:{iso2,format}, headers:{"x-regactions-key":key} } as unknown as VercelRequest;
  const res = {
    setHeader(name:string, value:string){headers[name] = value;return this;},
    status(n:number){code=n;return this;},
    json(data:unknown){body=data;return this;},
    send(data:unknown){body=data;return this;}
  } as unknown as VercelResponse;
  await handler(req,res);
  return {code,body,headers};
}
it("denies unregistered requests on both commercial routes",async()=>{
  for(const handler of [country,evidence]) expect((await request(handler,"json","")).code).toBe(401);
  for(const format of ["csv", "pdf"]) expect((await request(evidence,format,"")).code).toBe(401);
});
it.each([
  ["BS", "R2", "C"], ["JM", "R19", "LC"], ["MD", "R25", "LC"],
])("aligns the current %s FATF evidence and versioned history with the export", async (iso2, key, rating) => {
  const profile = await request(country, "json", testKey, iso2);
  const pack = await request(evidence, "json", testKey, iso2);
  const expected = {
    methodologyVersion: "4.3.0",
    result: { methodologyVersion: "4.3.0" },
    evidence: { fatfAssessment: { technicalCompliance: { [key]: rating } } },
  };
  expect(profile.body).toMatchObject({ ...expected, history: [{ sourceMethod: "4.3.0" }] });
  expect(pack.body).toMatchObject(expected);
  const { evidence: raw, sources } = profile.body as { evidence: { governance: object }; sources: object[] };
  expect(pack.body).toMatchObject({ evidence: { governance: raw.governance }, sources });
});
it("keeps profile and downloads aligned through the registered-key handler with a synthetic DB",async()=>{
  const profile=await request(country,"json");
  const pack=await request(evidence,"json");
  expect(profile.code).toBe(200);
  expect(pack.code).toBe(200);
  for (const { body } of [profile, pack]) {
    expect(body).toMatchObject({ recommendedChecks: {
      policyVersion: "1.1.0", enhancedScope: "triggers", enhancedScopeOutsideEu: "triggers",
      guidance: expect.stringContaining("Keep the existing checks"),
      checklist: expect.arrayContaining(["Document transaction purpose and source of funds"]),
    } });
    expect(body).toMatchObject({ methodologyVersion: "4.3.0", result: { score: 3.7, band: "low", pillars: { stability: { score: 2.7, appliedWeight: 0.1 } } } });
  }
  expect(pack.body).toMatchObject({contextualEvidence:(profile.body as {contextualEvidence:object}).contextualEvidence});
  const csv=await request(evidence,"csv");
  expect(csv.body).toContain("Keep the existing checks");
  expect(csv.body).toContain("Fraud: 472");
  expect(csv.body).toContain("10.2908/CRIM_OFF_CAT");
  const pdf=await request(evidence,"pdf");
  expect(Buffer.isBuffer(pdf.body)).toBe(true);
  expect((pdf.body as Buffer).subarray(0,4).toString()).toBe("%PDF");
  for(const r of [profile,pack,csv,pdf]){
    expect(r.code).toBe(200);
    expect(r.headers["X-RegActions-Attribution"]).toBeTruthy();
    expect(r.headers["Cache-Control"]).toBe("private, no-store");
  }
},30000);

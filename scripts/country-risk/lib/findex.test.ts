import {it, expect} from "vitest";
import {surveyRows} from "../findex.js";
import {compareEvidence} from "../evidenceDiff.js";
import snapshot from "../../../src/data/countryEvidenceSnapshot.json" with { type: "json" };
const headers="codewb,year,group,group2,con21,con22,fin13e\n";
const row="SWZ,2024,all,all,0.3,0,NA";
it("keeps distinct zero and missing results and excludes aggregates and subgroups",()=>{
  expect(surveyRows(headers+[row,row.replace("SWZ","SSA"),row.replace("all,all","gender,men"),row.replace("2024","2021")].join("\n")))
    .toEqual({SZ:{request:0.3,sent:0,pin:null}});
});
it("rejects duplicate economies, missing columns and inconsistent responses",()=>{
  for (const bad of [row+"\n"+row,row.replace("0.3",""),row.replace("0.3","2"),row.replace(",0,",",0.7,"),row.replace("SWZ","ZZZ")])
    expect(()=>surveyRows(headers+bad)).toThrow();
});
it("sends changed values for review only",()=>{
  const next=structuredClone(snapshot);
  next.findex.SZ.sent=0;
  expect(compareEvidence(snapshot,next).changes).toMatchObject([{iso:"SZ",type:"findex",scoreChangedByMonitor:false}]);
});

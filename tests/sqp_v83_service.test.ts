import test from "node:test";
import assert from "node:assert/strict";
import { runSqpV83Analysis } from "../src/web/lib/sqpV83Service.ts";
import { SQP_DIMENSIONS } from "../src/web/lib/scoringV83.ts";
const dimensions=Object.fromEntries(SQP_DIMENSIONS.map(key=>[key,{score:75,rationale:"Penilaian sementara untuk uji kontrak.",evidenceRefs:["fixture:annual-report"]}]));
const input={
 kode:"BBCA",asOf:"2026-12-31",marketPrice:8000,confidence:"MEDIUM",
 dimensions,
 valuationMethods:[{method:"PER",eligible:true,weight:1,bear:7000,base:8500,bull:10000,rationale:"Fixture only.",evidenceRefs:["fixture:valuation"]}],
 disqualifiers:{
  asOf:"2026-12-31",
  auditorOpinion:{value:null,evidence:[]},
  goingConcern:{value:null,evidence:[]},
  officialFraudFinding:{value:null,evidence:[]},
  rightsIssues:null,
  forcedSuspension:{value:null,evidence:[]},
  debtDefault:{value:null,evidence:[]},
  dividends:null
 },
 reportSections:[]
};
test("V8.3 service composes score, valuation, disqualifier and decision",()=>{
 const r=runSqpV83Analysis(input as any);
 assert.equal(r.score.status,"COMPLETE");
 assert.equal(r.valuation.status,"COMPLETE");
 assert.equal(r.disqualifier.overall,"DATA_TIDAK_CUKUP");
 assert.equal(r.decision.decision,"BELUM BISA DIUJI");
 assert.equal(r.status,"INCOMPLETE");
});
test("V8.3 service rejects invalid issuer code",()=>{
 assert.throws(()=>runSqpV83Analysis({...input,kode:"INVALID!"} as any),/Kode emiten/);
});
test("V8.3 service rejects invalid as-of date",()=>{
 assert.throws(()=>runSqpV83Analysis({...input,asOf:"not-a-date"} as any),/Tanggal analisis/);
});

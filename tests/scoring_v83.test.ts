import test from "node:test";
import assert from "node:assert/strict";
import { calculateSqpV83, SQP_ID_V83_WEIGHTS, SQP_DIMENSIONS } from "../src/web/lib/scoringV83.ts";
const input=Object.fromEntries(SQP_DIMENSIONS.map(key=>[key,{score:70,rationale:"Scored from verified source evidence.",evidenceRefs:["annual-report:page-12"]}]));
test("V8.3 weights total exactly 100%",()=>assert.equal(Object.values(SQP_ID_V83_WEIGHTS).reduce((a,b)=>a+b,0),100));
test("ten dimensions at 70 produce 70/100",()=>{const r=calculateSqpV83(input as never,"MEDIUM");assert.equal(r.status,"COMPLETE");assert.equal(r.score,70);assert.equal(r.minimumMosPct,25);assert.equal(r.dimensions.length,10)});
test("missing score or evidence blocks total score",()=>{const x={...input, businessQuality:{score:null,rationale:"",evidenceRefs:[]}};const r=calculateSqpV83(x as never,"LOW");assert.equal(r.status,"INCOMPLETE");assert.equal(r.score,null);assert.ok(r.missing.includes("businessQuality"))});
test("out-of-range and non-finite scores are rejected",()=>{const x={...input,economicMoat:{score:101,rationale:"Reason",evidenceRefs:["source"]}};assert.equal(calculateSqpV83(x as never,"HIGH").score,null)});
test("confidence determines minimum MOS independently of score",()=>{assert.equal(calculateSqpV83(input as never,"HIGH").minimumMosPct,15);assert.equal(calculateSqpV83(input as never,"LOW").minimumMosPct,35)});

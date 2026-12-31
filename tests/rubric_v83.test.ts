import test from "node:test";
import assert from "node:assert/strict";
import { SQP_V83_RUBRIC, validateDimensionEvidence } from "../src/web/lib/rubricV83.ts";
test("ten dimensions have explicit rubric criteria",()=>assert.equal(Object.keys(SQP_V83_RUBRIC).length,10));
test("dimension scoring evidence must cover each criterion and source",()=>{const r=validateDimensionEvidence("businessQuality",{});assert.equal(r.complete,false);assert.ok(r.missing.length>=5)});
test("complete rubric evidence is accepted",()=>{const items=Object.fromEntries(SQP_V83_RUBRIC.economicMoat.map(k=>[k,{assessment:"Evidence reviewed and scored.",sourceRefs:["annual-report:p22"]}]));assert.equal(validateDimensionEvidence("economicMoat",items).complete,true)});

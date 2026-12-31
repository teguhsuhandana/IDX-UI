import test from "node:test";
import assert from "node:assert/strict";
import { REQUIRED_REPORT_SECTIONS, validateSqpReport } from "../src/web/lib/reportV83.ts";
const full=REQUIRED_REPORT_SECTIONS.map(id=>({id,items:[{label:"OPINION" as const,text:"Reviewed section."}]}));
test("report schema requires all 23 sections",()=>{const r=validateSqpReport(full);assert.equal(REQUIRED_REPORT_SECTIONS.length,23);assert.equal(r.complete,true)});
test("missing mandatory sections block report completion",()=>{const r=validateSqpReport(full.slice(0,22));assert.equal(r.complete,false);assert.equal(r.missing.length,1)});
test("FACT without source reference is rejected",()=>{const x=full.map(s=>({...s,items:[...s.items]}));x[0]!.items=[{label:"FACT",text:"Revenue increased"}];const r=validateSqpReport(x);assert.equal(r.complete,false);assert.ok(r.invalid.some(i=>i.reason.includes("referensi sumber")))});
test("blank report items are rejected",()=>{const x=full.map(s=>({...s,items:[...s.items]}));x[0]!.items=[{label:"RISK",text:" "}];assert.equal(validateSqpReport(x).complete,false)});

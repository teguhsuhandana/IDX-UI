import test from "node:test";
import assert from "node:assert/strict";
import { assessSectorMetrics, SECTOR_REQUIRED_METRICS } from "../src/web/lib/sectorMetricsV83.ts";
test("all V8.3 non-bank sector modules are enumerated",()=>assert.ok(Object.keys(SECTOR_REQUIRED_METRICS).includes("PROPERTY")&&Object.keys(SECTOR_REQUIRED_METRICS).includes("PHARMA_HEALTHCARE")));
test("missing sector metrics cannot pass",()=>assert.equal(assessSectorMetrics("PROPERTY",null).status,"UNUSABLE"));
test("sector metrics require unit, source, date and audit status",()=>{const metrics=Object.fromEntries(SECTOR_REQUIRED_METRICS.BANK.map(k=>[k,{value:1,unit:null,source:"report",asOf:"2026-12-01",audited:true}]));const r=assessSectorMetrics("BANK",metrics);assert.equal(r.status,"PARTIAL");assert.ok(r.invalid.length>0)});
test("complete sector contract requires provenance for every metric",()=>{const metrics=Object.fromEntries(SECTOR_REQUIRED_METRICS.PHARMA_HEALTHCARE.map(k=>[k,{value:1,unit:"pct/record",source:"annual-report:p1",asOf:"2026-12-01",audited:true}]));assert.equal(assessSectorMetrics("PHARMA_HEALTHCARE",metrics).status,"COMPLETE")});

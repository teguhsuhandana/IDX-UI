import test from "node:test";
import assert from "node:assert/strict";
import { calculateWaccV83, calculateRoiEVA } from "../src/web/lib/capitalCostV83.ts";
const n=(value:number,source="Official source",asOf="2026-12-30")=>({value,source,asOf});
const wacc={riskFreePct:n(6),equityRiskPremiumPct:n(7),beta:n(1.1),interestExpense:n(50),averageDebt:n(1000),effectiveTaxRatePct:n(22),marketEquityValue:n(5000),debtValue:n(1000)};
test("WACC uses sourced CAPM and after-tax cost of debt",()=>{const r=calculateWaccV83(wacc);assert.equal(r.valid,true);assert.ok(r.waccPct!>0);assert.ok(Math.abs(r.costOfEquityPct!-13.7)<1e-9)});
test("missing source or date blocks WACC",()=>{const r=calculateWaccV83({...wacc,beta:{value:1.1,source:"",asOf:""}});assert.equal(r.valid,false);assert.equal(r.waccPct,null)});
test("ROIC and EVA use effective tax and average invested capital",()=>{const r=calculateRoiEVA({ebit:200,effectiveTaxRatePct:20,openingInvestedCapital:900,closingInvestedCapital:1100,waccPct:10});assert.equal(r.valid,true);assert.equal(r.roicPct,16);assert.equal(r.eva,60)});
test("ROIC is blocked when required data is missing",()=>assert.equal(calculateRoiEVA({ebit:200,effectiveTaxRatePct:20,openingInvestedCapital:null,closingInvestedCapital:1100,waccPct:10}).valid,false));

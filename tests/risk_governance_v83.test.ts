import test from "node:test";
import assert from "node:assert/strict";
import { validateRiskRegister,validateGovernanceEvidence } from "../src/web/lib/riskGovernanceV83.ts";
test("risk register requires evidence, impact, permanence and mitigation",()=>{const r=validateRiskRegister([{category:"BUSINESS",description:"Demand concentration",probability:"HIGH",impact:"HIGH",permanence:"STRUCTURAL",mitigation:"Diversify customer base",sourceRefs:["annual-report:p10"],residualRisk:"Concentration remains elevated"}]);assert.equal(r.complete,true)});
test("risk without mitigation or source cannot be complete",()=>{const r=validateRiskRegister([{category:"FINANCIAL",description:"Debt refinancing",probability:"MEDIUM",impact:"HIGH",permanence:"UNKNOWN",mitigation:"",sourceRefs:[],residualRisk:"Unknown"}]);assert.equal(r.complete,false);assert.equal(r.unknownPermanence,1)});
test("governance evidence requires all six topics",()=>assert.equal(validateGovernanceEvidence(null).complete,false));
test("governance evidence with source refs is accepted",()=>assert.equal(validateGovernanceEvidence({capitalAllocation:"Reviewed",relatedParty:"Reviewed",minorityTreatment:"Reviewed",insiderAlignment:"Reviewed",governance:"Reviewed",communication:"Reviewed",sourceRefs:["annual-report:p1"]}).complete,true));

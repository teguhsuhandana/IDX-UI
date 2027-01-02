import test from "node:test";
import assert from "node:assert/strict";
import { evaluateDisqualifiers, type DisqualifierInput } from "../src/web/lib/disqualifiers.ts";
const E={source:"OJK/BEI test evidence",publishedAt:"2026-01-01"};
function base(): DisqualifierInput {
 return {
  asOf:"2026-12-31",
  auditorOpinion:{value:"UNQUALIFIED",evidence:[E]},
  goingConcern:{value:false,evidence:[E]},
  officialFraudFinding:{value:false,evidence:[E]},
  rightsIssues:[],
  forcedSuspension:{value:{days:0,reasonIsViolation:false,relistedOrOfficiallyLifted:false,normalQuarterlyReportsAfterLift:0},evidence:[E]},
  debtDefault:{value:false,evidence:[E]},
  dividends:[{date:"2026-09-01",paid:true,fundedPurelyByNewDebt:false,cfoDividendCoverage:1.4,evidence:[E]},{date:"2026-03-01",paid:true,fundedPurelyByNewDebt:false,cfoDividendCoverage:1.2,evidence:[E]}]
 };
}
test("clear only when every required check is explicitly verified",()=>{assert.equal(evaluateDisqualifiers(base()).overall,"NO_TRIGGER_DETECTED")});
test("qualified auditor opinion overrides all clear checks",()=>{const x=base();x.auditorOpinion.value="QUALIFIED";assert.equal(evaluateDisqualifiers(x).overall,"AVOID")});
test("missing evidence state is DATA_TIDAK_CUKUP, never a pass",()=>{const x=base();x.officialFraudFinding.value=null;assert.equal(evaluateDisqualifiers(x).overall,"DATA_TIDAK_CUKUP")});
test("two dilutive rights issues in rolling 36 months trigger AVOID",()=>{const x=base();x.rightsIssues=[{date:"2025-01-01",proceedsGeneratedRoiAboveWaccWithin12Months:false,evidence:[E]},{date:"2026-01-01",proceedsGeneratedRoiAboveWaccWithin12Months:false,evidence:[E]}];assert.equal(evaluateDisqualifiers(x).overall,"AVOID")});
test("rights issue recovery is not assumed before 36 clean months",()=>{const x=base();x.rightsIssues=[{date:"2025-01-01",proceedsGeneratedRoiAboveWaccWithin12Months:false,evidence:[E]},{date:"2026-01-01",proceedsGeneratedRoiAboveWaccWithin12Months:false,evidence:[E]}];assert.equal(evaluateDisqualifiers(x).overall,"AVOID")});
test("default requires creditor-approved restructuring and four compliant quarters for rescreen",()=>{const x=base();x.debtDefault={value:true,evidence:[E],recovery:{creditorApprovedRestructuring:true,compliantPaymentQuarters:4}};assert.equal(evaluateDisqualifiers(x).overall,"RE_SCREEN_REQUIRED")});
test("suspension longer than 90 days due to violation triggers",()=>{const x=base();x.forcedSuspension={value:{days:91,reasonIsViolation:true,relistedOrOfficiallyLifted:false,normalQuarterlyReportsAfterLift:0},evidence:[E]};assert.equal(evaluateDisqualifiers(x).overall,"AVOID")});
test("two consecutive debt-funded dividends trigger",()=>{const x=base();x.dividends=[{date:"2026-09-01",paid:true,fundedPurelyByNewDebt:true,cfoDividendCoverage:0,evidence:[E]},{date:"2026-03-01",paid:true,fundedPurelyByNewDebt:true,cfoDividendCoverage:0,evidence:[E]}];assert.equal(evaluateDisqualifiers(x).overall,"AVOID")});
test("recovered fraud still requires a full fresh rescreen",()=>{const x=base();x.officialFraudFinding={value:true,evidence:[E],recovery:{caseClosed:true,cleanQuartersAfterResolution:4,fullRescreenApproved:true}};assert.equal(evaluateDisqualifiers(x).overall,"RE_SCREEN_REQUIRED")});

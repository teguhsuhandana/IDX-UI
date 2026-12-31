import test from "node:test";
import assert from "node:assert/strict";
import { valueByPer,valueByPbv,valueByDdm,valueByDcf,valueByRnav,valueBySotp } from "../src/web/lib/valuationMethodsV83.ts";
test("PER uses normalized EPS and justified multiple scenarios",()=>assert.equal(valueByPer({normalizedEps:{bear:5,base:8,bull:10},per:{bear:8,base:10,bull:12}}).values?.base,80));
test("PBV uses BVPS and scenario multiples",()=>assert.equal(valueByPbv({bvps:100,pbv:{bear:.8,base:1,bull:1.2}}).values?.base,100));
test("DDM rejects required return not above growth",()=>assert.equal(valueByDdm({dps1:{bear:5,base:6,bull:7},requiredReturnPct:{bear:10,base:10,bull:10},growthPct:{bear:3,base:10,bull:4}}).valid,false));
test("DCF calculates scenario equity value",()=>{const r=valueByDcf({fcff:[[100,120,140],[110,130,150]],waccPct:{bear:12,base:10,bull:9},terminalGrowthPct:{bear:2,base:3,bull:4},netDebt:100,shares:100});assert.equal(r.valid,true);assert.ok(r.values!.bear<r.values!.base&&r.values!.base<r.values!.bull)});
test("RNAV rejects negative net asset value",()=>assert.equal(valueByRnav({assetValue:{bear:50,base:80,bull:100},liabilities:{bear:60,base:60,bull:60},shares:10}).valid,false));
test("SOTP requires segment equity values and parent debt",()=>assert.equal(valueBySotp({segmentEquityValues:[{bear:100,base:120,bull:140}],holdingNetDebt:{bear:20,base:20,bull:20},parentShares:10}).values?.base,10));

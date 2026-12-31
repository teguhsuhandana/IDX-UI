import test from "node:test";
import assert from "node:assert/strict";
import { assessPortfolioFit } from "../src/web/lib/portfolioFitV83.ts";
test("portfolio concentration uses market value not cost basis",()=>{const r=assessPortfolioFit([{ticker:"AAA",sector:"Bank",shares:100,price:100,role:"CORE_COMPOUNDER"},{ticker:"BBB",sector:"Consumer",shares:900,price:100,role:"DEFENSIVE"}]);assert.equal(r.status,"COMPLETE");assert.equal(r.weights[0]?.weightPct,10);});
test("cyclical position uses 10 percent guide",()=>{const r=assessPortfolioFit([{ticker:"AAA",sector:"Coal",shares:20,price:100,role:"CYCLICAL"},{ticker:"BBB",sector:"Bank",shares:80,price:100,role:"CORE_COMPOUNDER"}]);assert.equal(r.singleNameAlerts[0]?.limitPct,10)});
test("sector concentration over 35 percent is flagged",()=>{const r=assessPortfolioFit([{ticker:"AAA",sector:"Bank",shares:60,price:100,role:"CORE_COMPOUNDER"},{ticker:"BBB",sector:"Bank",shares:20,price:100,role:"DEFENSIVE"},{ticker:"CCC",sector:"Consumer",shares:20,price:100,role:"DEFENSIVE"}]);assert.equal(r.sectorAlerts[0]?.sector,"Bank")});
test("missing market price blocks portfolio fit verdict",()=>{const r=assessPortfolioFit([{ticker:"AAA",sector:"Bank",shares:10,price:null,role:"CORE_COMPOUNDER"}]);assert.equal(r.status,"INCOMPLETE");assert.equal(r.totalValue,null)});

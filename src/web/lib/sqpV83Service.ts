import { evaluateDisqualifiers, type DisqualifierInput } from "./disqualifiers.ts";
import { calculateSqpV83, type SqpScoreInput, type Confidence } from "./scoringV83.ts";
import { blendFairValue, type MethodRange } from "./valuationV83.ts";
import { decideSqpV83 } from "./decisionV83.ts";
import { validateSqpReport, type ReportSection } from "./reportV83.ts";
import { assessPortfolioFit, type HoldingInput } from "./portfolioFitV83.ts";
import { validateRiskRegister, type RiskItem } from "./riskGovernanceV83.ts";

export type SqpV83AnalysisInput = {
 kode:string; asOf:string; marketPrice:number; confidence:Confidence|null;
 dimensions:SqpScoreInput; valuationMethods:MethodRange[]; disqualifiers:DisqualifierInput;
 reportSections:ReportSection[]; portfolioHoldings?:HoldingInput[]; risks?:RiskItem[];
};
export function runSqpV83Analysis(input:SqpV83AnalysisInput){
 const kode=input.kode.trim().toUpperCase();
 if(!/^[A-Z]{3,5}$/.test(kode)) throw new Error("Kode emiten tidak valid.");
 if(!/^\d{4}-\d{2}-\d{2}$/.test(input.asOf)||!Number.isFinite(Date.parse(input.asOf))) throw new Error("Tanggal analisis tidak valid.");
 if(!Number.isFinite(input.marketPrice)||input.marketPrice<=0) throw new Error("Harga pasar harus positif dan finite.");
 const disqualifier=evaluateDisqualifiers(input.disqualifiers);
 const score=calculateSqpV83(input.dimensions,input.confidence);
 const valuation=blendFairValue(input.valuationMethods,input.marketPrice);
 const decision=decideSqpV83({score,valuation,disqualifierOverall:disqualifier.overall,disqualifiers:disqualifier.results});
 const report=validateSqpReport(input.reportSections);
 const portfolio=input.portfolioHoldings?.length?assessPortfolioFit(input.portfolioHoldings):null;
 const riskRegister=input.risks?.length?validateRiskRegister(input.risks):null;
 const overallComplete=score.status==="COMPLETE"&&valuation.status==="COMPLETE"&&disqualifier.overall!=="DATA_TIDAK_CUKUP"&&report.complete;
 return {kode,asOf:input.asOf,methodology:"SQP-ID Institutional V8.3",status:overallComplete?"COMPLETE":"INCOMPLETE",disqualifier,score,valuation,decision,report,portfolio,riskRegister};
}

import { evaluateDisqualifiers, type DisqualifierInput } from "./disqualifiers.ts";
import { calculateSqpV83, type SqpScoreInput, type Confidence } from "./scoringV83.ts";
import { blendFairValue, type MethodRange } from "./valuationV83.ts";
import { decideSqpV83 } from "./decisionV83.ts";
import { REQUIRED_REPORT_SECTIONS, validateSqpReport, type ReportSection, type ReportItem } from "./reportV83.ts";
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
 const parsedDate=new Date(input.asOf+"T00:00:00Z");
 if(!/^\d{4}-\d{2}-\d{2}$/.test(input.asOf)||!Number.isFinite(parsedDate.getTime())||parsedDate.toISOString().slice(0,10)!==input.asOf) throw new Error("Tanggal analisis tidak valid.");
 if(!Number.isFinite(input.marketPrice)||input.marketPrice<=0) throw new Error("Harga pasar harus positif dan finite.");
 const disqualifier=evaluateDisqualifiers(input.disqualifiers);
 const score=calculateSqpV83(input.dimensions,input.confidence);
 const valuation=blendFairValue(input.valuationMethods,input.marketPrice);
 const decision=decideSqpV83({score,valuation,disqualifierOverall:disqualifier.overall,disqualifiers:disqualifier.results});
 const portfolio=input.portfolioHoldings?.length?assessPortfolioFit(input.portfolioHoldings):null;
 const riskRegister=input.risks?.length?validateRiskRegister(input.risks):null;
 const generated:Partial<Record<(typeof REQUIRED_REPORT_SECTIONS)[number],ReportItem[]>>={
  EXECUTIVE_SUMMARY:[{label:"OPINION",text:kode+" — "+decision.decision+". "+decision.reason}],
  VALUATION:[{label:"OPINION",text:valuation.issues.length?valuation.issues.join(" "):"Triangulasi metode eligible selesai dengan bukti yang dicantumkan per metode."}],
  FAIR_VALUE_RANGE:[{label:"ESTIMATE",text:"Bear: "+(valuation.bear??"belum tersedia")+"; Base: "+(valuation.base??"belum tersedia")+"; Bull: "+(valuation.bull??"belum tersedia")+"."}],
  MARGIN_OF_SAFETY:[{label:"ESTIMATE",text:"MOS Bear "+(valuation.mos.bear??"—")+"%; Base "+(valuation.mos.base??"—")+"%; Bull "+(valuation.mos.bull??"—")+"%."}],
  AUTOMATIC_DISQUALIFIER:disqualifier.results.map(x=>({label:"OPINION",text:x.id+": "+x.state+". "+x.reason})),
  SQP_ID_SCORE:[{label:"ESTIMATE",text:score.score===null?"Skor belum dapat dihitung; dimensi/evidence belum lengkap.":"Skor "+score.score.toFixed(2)+" ("+score.band+"), confidence "+score.confidence+"."}),...score.dimensions.map(x=>({label:"ESTIMATE" as const,text:x.key+": "+(x.score??"—")+"/100, bobot "+x.weight+"%, poin "+(x.weightedPoints??"—")+"."}))],
  FINAL_DECISION:[{label:"OPINION",text:decision.decision+": "+decision.reason}],
  PORTFOLIO_ROLE_SIZING_CONCENTRATION:portfolio?[{label:"ESTIMATE",text:"Portofolio "+portfolio.status+"; total nilai "+(portfolio.totalValue??"—")+"; peringatan konsentrasi "+(portfolio.singleNameAlerts.length+portfolio.sectorAlerts.length)+"."}]:[],
  RISK_RED_FLAGS:riskRegister?[{label:"RISK",text:"Risk register "+(riskRegister.complete?"lengkap":"belum lengkap")+"; risiko permanen "+riskRegister.permanentRisks+"; status permanensi unknown "+riskRegister.unknownPermanence+"."}]:[]
 };
 const supplied=new Map(input.reportSections.map(s=>[s.id,s.items]));
 const reportSections=REQUIRED_REPORT_SECTIONS.map(id=>({id,items:[...(generated[id]??[]),...(supplied.get(id)??[])]}));
 const report=validateSqpReport(reportSections);
 const overallComplete=score.status==="COMPLETE"&&valuation.status==="COMPLETE"&&disqualifier.overall!=="DATA_TIDAK_CUKUP"&&report.complete;
 return {kode,asOf:input.asOf,methodology:"SQP-ID Institutional V8.3",status:overallComplete?"COMPLETE":"INCOMPLETE",disqualifier,score,valuation,decision,report,reportSections,portfolio,riskRegister};
}

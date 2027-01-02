export const REQUIRED_REPORT_SECTIONS = [
 "EXECUTIVE_SUMMARY","BUSINESS_ANALYSIS","ECONOMIC_MOAT","FINANCIAL_STRENGTH","CASH_FLOW_QUALITY",
 "PROFITABILITY_VALUE_CREATION","MANAGEMENT_GOVERNANCE","INDUSTRY_COMPETITOR","DIVIDEND","LIQUIDITY",
 "VALUATION","FAIR_VALUE_RANGE","MARGIN_OF_SAFETY","SENSITIVITY","RISK_RED_FLAGS","AUTOMATIC_DISQUALIFIER",
 "CATALYST","BULL_BASE_BEAR_THESIS","INVALIDATION_POINT","PORTFOLIO_ROLE_SIZING_CONCENTRATION",
 "SQP_ID_SCORE","FINAL_DECISION","NEXT_REVIEW_TRIGGER"
] as const;
export type ReportSectionId=typeof REQUIRED_REPORT_SECTIONS[number];
export type FactLabel="FACT"|"ASSUMPTION"|"ESTIMATE"|"OPINION"|"RISK";
export type ReportItem={label:FactLabel;text:string;sourceRef?:string};
export type ReportSection={id:ReportSectionId;items:ReportItem[]};
export function validateSqpReport(sections:ReportSection[]):{complete:boolean;missing:ReportSectionId[];invalid:{section:ReportSectionId;itemIndex:number;reason:string}[];sectionCount:number}{
 const byId=new Map(sections.map(s=>[s.id,s]));
 const missing=REQUIRED_REPORT_SECTIONS.filter(id=>!byId.has(id)||!byId.get(id)!.items.length);
 const invalid:{section:ReportSectionId;itemIndex:number;reason:string}[]=[];
 for(const section of sections){for(let i=0;i<section.items.length;i++){const item=section.items[i]!;if(!item.text.trim())invalid.push({section:section.id,itemIndex:i,reason:"Isi laporan kosong."});if(item.label==="FACT"&&!item.sourceRef?.trim())invalid.push({section:section.id,itemIndex:i,reason:"FACT wajib memiliki referensi sumber."});}}
 return {complete:missing.length===0&&invalid.length===0,missing,invalid,sectionCount:sections.length};
}

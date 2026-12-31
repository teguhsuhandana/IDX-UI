export type RiskCategory="BUSINESS"|"FINANCIAL"|"CYCLICAL"|"REGULATORY"|"COMMODITY"|"CURRENCY"|"INTEREST_RATE"|"GOVERNANCE"|"COMPETITION"|"TECHNOLOGY"|"VALUATION"|"LIQUIDITY"|"CAPITAL_ALLOCATION";
export type RiskItem={category:RiskCategory;description:string;probability:"LOW"|"MEDIUM"|"HIGH";impact:"LOW"|"MEDIUM"|"HIGH";permanence:"TEMPORARY"|"STRUCTURAL"|"PERMANENT"|"UNKNOWN";mitigation:string;sourceRefs:string[];residualRisk:string};
export function validateRiskRegister(items:RiskItem[]):{complete:boolean;missingFields:{index:number;fields:string[]}[];permanentRisks:number;unknownPermanence:number}{
 const missingFields=items.flatMap((r,index)=>{const fields:string[]=[];if(!r.description.trim())fields.push("description");if(!r.mitigation.trim())fields.push("mitigation");if(!r.residualRisk.trim())fields.push("residualRisk");if(!r.sourceRefs.length)fields.push("sourceRefs");return fields.length?[{index,fields}]:[]});
 return {complete:items.length>0&&missingFields.length===0,missingFields,permanentRisks:items.filter(x=>x.permanence==="PERMANENT").length,unknownPermanence:items.filter(x=>x.permanence==="UNKNOWN").length};
}
export type GovernanceEvidence={capitalAllocation:string;relatedParty:string;minorityTreatment:string;insiderAlignment:string;governance:string;communication:string;sourceRefs:string[]};
export function validateGovernanceEvidence(p:GovernanceEvidence|null):{complete:boolean;missing:string[]}{
 const keys:(keyof GovernanceEvidence)[]=["capitalAllocation","relatedParty","minorityTreatment","insiderAlignment","governance","communication"];
 if(!p)return {complete:false,missing:[...keys,"sourceRefs"]};
 const missing=keys.filter(k=>{const v=p[k] as unknown;return typeof v!=="string"||!v.trim()});if(!p.sourceRefs.length)missing.push("sourceRefs");
 return {complete:missing.length===0,missing};
}

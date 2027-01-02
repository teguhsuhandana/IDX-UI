export type SourcedNumber={value:number|null;source:string;asOf:string};
export type WaccInput={riskFreePct:SourcedNumber;equityRiskPremiumPct:SourcedNumber;beta:SourcedNumber;interestExpense:SourcedNumber;averageDebt:SourcedNumber;effectiveTaxRatePct:SourcedNumber;marketEquityValue:SourcedNumber;debtValue:SourcedNumber};
export type WaccResult={valid:boolean;costOfEquityPct:number|null;afterTaxCostOfDebtPct:number|null;equityWeight:number|null;debtWeight:number|null;waccPct:number|null;issues:string[];inputs:WaccInput};
const valid=(x:SourcedNumber)=>typeof x.value==="number"&&Number.isFinite(x.value)&&!!x.source.trim()&&Number.isFinite(Date.parse(x.asOf));
export function calculateWaccV83(p:WaccInput):WaccResult{
 const issues:string[]=[];
 for(const [k,v] of Object.entries(p))if(!valid(v))issues.push(`${k}: angka, sumber, dan tanggal wajib tersedia.`);
 const nonnegative=["riskFreePct","equityRiskPremiumPct","interestExpense","averageDebt","effectiveTaxRatePct","marketEquityValue","debtValue"] as const;
 for(const k of nonnegative)if(typeof p[k].value==="number"&&p[k].value!<0)issues.push(`${k}: tidak boleh negatif.`);
 if(typeof p.beta.value==="number"&&p.beta.value!<=0)issues.push("Beta harus positif.");
 if(typeof p.effectiveTaxRatePct.value==="number"&&p.effectiveTaxRatePct.value!>100)issues.push("Tarif pajak efektif tidak boleh melebihi 100%.");
 if(typeof p.averageDebt.value==="number"&&p.averageDebt.value!<=0&&typeof p.interestExpense.value==="number"&&p.interestExpense.value!>0)issues.push("Rata-rata utang harus positif jika ada beban bunga.");
 const total=(p.marketEquityValue.value??0)+(p.debtValue.value??0);
 if(total<=0)issues.push("Nilai ekuitas pasar + utang harus positif.");
 if(issues.length)return {valid:false,costOfEquityPct:null,afterTaxCostOfDebtPct:null,equityWeight:null,debtWeight:null,waccPct:null,issues,inputs:p};
 const ke=p.riskFreePct.value!+p.beta.value!*p.equityRiskPremiumPct.value!;
 const kd=p.averageDebt.value!>0?(p.interestExpense.value!/p.averageDebt.value!)*(1-p.effectiveTaxRatePct.value!/100)*100:0;
 const ew=p.marketEquityValue.value!/total,dw=p.debtValue.value!/total;
 const wacc=ke*ew+kd*dw;
 if(![ke,kd,ew,dw,wacc].every(Number.isFinite)||wacc<=0)issues.push("Hasil WACC tidak valid; periksa input dan basis utang.");
 return {valid:issues.length===0,costOfEquityPct:issues.length?null:ke,afterTaxCostOfDebtPct:issues.length?null:kd,equityWeight:issues.length?null:ew,debtWeight:issues.length?null:dw,waccPct:issues.length?null:wacc,issues,inputs:p};
}
export function calculateRoiEVA(p:{ebit:number|null;effectiveTaxRatePct:number|null;openingInvestedCapital:number|null;closingInvestedCapital:number|null;waccPct:number|null}):{valid:boolean;nopat?:number;roicPct:number|null;eva:number|null;reason:string}{
 const vals=[p.ebit,p.effectiveTaxRatePct,p.openingInvestedCapital,p.closingInvestedCapital,p.waccPct];
 if(vals.some(x=>typeof x!=="number"||!Number.isFinite(x)))return {valid:false,roicPct:null,eva:null,reason:"EBIT, tarif pajak efektif, modal investasi awal/akhir, dan WACC wajib tersedia."};
 if(p.effectiveTaxRatePct!<0||p.effectiveTaxRatePct!>100||p.openingInvestedCapital!<=0||p.closingInvestedCapital!<=0||p.waccPct!<=0)return {valid:false,roicPct:null,eva:null,reason:"Tarif pajak, modal investasi, atau WACC di luar rentang valid."};
 const nopat=p.ebit!*(1-p.effectiveTaxRatePct!/100),capital=(p.openingInvestedCapital!+p.closingInvestedCapital!)/2;
 const roic=(nopat/capital)*100; 
 return {valid:true,nopat,roicPct:roic,eva:nopat-capital*p.waccPct!/100,reason:"ROIC = NOPAT / rata-rata invested capital; EVA = NOPAT - (rata-rata invested capital x WACC)."};
}

export type Scenario = "bear" | "base" | "bull";
export type ValuationMethod = "PER" | "PBV" | "DCF" | "DDM" | "RNAV" | "SOTP";
export type MethodRange = { method: ValuationMethod; eligible: boolean; weight: number; bear: number | null; base: number | null; bull: number | null; rationale: string; evidenceRefs: string[] };
export type FairValueResult = { status: "COMPLETE" | "INCOMPLETE"; bear: number | null; base: number | null; bull: number | null; weights: Record<string, number>; mos: { bear: number | null; base: number | null; bull: number | null }; issues: string[] };
export function blendFairValue(methods: MethodRange[], marketPrice: number | null): FairValueResult {
 const issues:string[]=[];
 const active=methods.filter(m=>m.eligible);
 if(!active.length) issues.push("Tidak ada metode valuasi yang dinyatakan eligible.");
 for(const m of methods){
  if(!m.rationale.trim() || !m.evidenceRefs.length) issues.push(`${m.method}: alasan dan referensi bukti wajib tersedia.`);
  if(m.eligible && (!Number.isFinite(m.weight)||m.weight<=0||[m.bear,m.base,m.bull].some(v=>typeof v!=="number"||!Number.isFinite(v)||v<=0))) issues.push(`${m.method}: nilai Bear/Base/Bull dan bobot eligible harus valid dan positif.`);
  if(!m.eligible && m.weight!==0) issues.push(`${m.method}: metode tidak eligible harus berbobot 0.`);
  if(m.eligible && !(m.bear!<=m.base! && m.base!<=m.bull!)) issues.push(`${m.method}: harus Bear <= Base <= Bull.`);
 }
 const sum=active.reduce((s,m)=>s+m.weight,0);
 if(active.length && Math.abs(sum-1)>1e-8) issues.push("Total bobot metode eligible harus tepat 100% (1.0).");
 if(typeof marketPrice!=="number"||!Number.isFinite(marketPrice)||marketPrice<=0) issues.push("Harga pasar harus positif dan tervalidasi.");
 const valid=issues.length===0;
 const value=(scenario:Scenario)=>valid?active.reduce((s,m)=>s+(m[scenario] as number)*m.weight,0):null;
 const bear=value("bear"),base=value("base"),bull=value("bull");
 const mos=(fv:number|null)=>fv!==null&&marketPrice!==null?(fv-marketPrice)/fv*100:null;
 return {status:valid?"COMPLETE":"INCOMPLETE",bear,base,bull,weights:Object.fromEntries(methods.map(m=>[m.method,m.weight])),mos:{bear:mos(bear),base:mos(base),bull:mos(bull)},issues};
}
/** Gordon justified PBV: (ROE - g) / (CoE - g). Inputs are percentage points. */
export function justifiedBankPbv(roePct:number, costOfEquityPct:number, growthPct:number): {valid:boolean;pbv:number|null;reason:string} {
 if(![roePct,costOfEquityPct,growthPct].every(Number.isFinite)) return {valid:false,pbv:null,reason:"ROE, CoE, dan growth harus angka finite."};
 if(costOfEquityPct<=growthPct) return {valid:false,pbv:null,reason:"Cost of Equity harus lebih besar dari growth."};
 if(roePct<0||growthPct<0) return {valid:false,pbv:null,reason:"ROE/growth negatif perlu model khusus; tidak dihitung otomatis."};
 const pbv=(roePct-growthPct)/(costOfEquityPct-growthPct);
 if(!Number.isFinite(pbv)||pbv<=0) return {valid:false,pbv:null,reason:"PBV justified tidak positif; periksa asumsi dan kualitas ekuitas."};
 return {valid:true,pbv,reason:"PBV justified = (ROE - growth) / (Cost of Equity - growth)."};
}
export function bankFairValueRange(p:{bvps:number|null;bear:{roe:number;coe:number;growth:number};base:{roe:number;coe:number;growth:number};bull:{roe:number;coe:number;growth:number}}): {valid:boolean;bear:number|null;base:number|null;bull:number|null;reason:string} {
 if(typeof p.bvps!=="number"||!Number.isFinite(p.bvps)||p.bvps<=0) return {valid:false,bear:null,base:null,bull:null,reason:"BVPS harus tersedia, positif, dan tervalidasi."};
 const b=justifiedBankPbv(p.bear.roe,p.bear.coe,p.bear.growth), m=justifiedBankPbv(p.base.roe,p.base.coe,p.base.growth), u=justifiedBankPbv(p.bull.roe,p.bull.coe,p.bull.growth);
 if(!b.valid||!m.valid||!u.valid) return {valid:false,bear:null,base:null,bull:null,reason:[b.reason,m.reason,u.reason].filter((x,i)=>![b,m,u][i].valid).join(" ")};
 const bear=p.bvps*b.pbv!,base=p.bvps*m.pbv!,bull=p.bvps*u.pbv!;
 if(!(bear<=base&&base<=bull)) return {valid:false,bear:null,base:null,bull:null,reason:"Skenario menghasilkan urutan FV tidak Bear <= Base <= Bull; asumsi harus direview."};
 return {valid:true,bear,base,bull,reason:"PBV bank berbasis ROE–CoE–growth; bukan DDM/FCF generik."};
}

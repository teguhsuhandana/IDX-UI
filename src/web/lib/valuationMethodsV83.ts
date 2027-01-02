export type ValuationScenario={bear:number;base:number;bull:number};
export type MethodCheck={valid:boolean;values:ValuationScenario|null;reason:string};
const finite=(xs:number[])=>xs.every(Number.isFinite);
export function valueByPer(p:{normalizedEps:ValuationScenario|null;per:ValuationScenario|null}):MethodCheck{
 if(!p.normalizedEps||!p.per)return {valid:false,values:null,reason:"Normalized EPS dan PER Bear/Base/Bull wajib tersedia."};
 const v={bear:p.normalizedEps.bear*p.per.bear,base:p.normalizedEps.base*p.per.base,bull:p.normalizedEps.bull*p.per.bull};
 if(!finite(Object.values(v))||Object.values(v).some(x=>x<=0)||!(v.bear<=v.base&&v.base<=v.bull))return {valid:false,values:null,reason:"Hasil PER tidak valid atau urutan skenario tidak Bear <= Base <= Bull."};
 return {valid:true,values:v,reason:"FV PER = normalized EPS x justified/normalized PER; input skenario harus terdokumentasi."};
}
export function valueByPbv(p:{bvps:number|null;pbv:ValuationScenario|null}):MethodCheck{
 if(typeof p.bvps!=="number"||!Number.isFinite(p.bvps)||p.bvps<=0||!p.pbv)return {valid:false,values:null,reason:"BVPS positif dan PBV Bear/Base/Bull wajib tersedia."};
 const v={bear:p.bvps*p.pbv.bear,base:p.bvps*p.pbv.base,bull:p.bvps*p.pbv.bull};
 if(!finite(Object.values(v))||Object.values(v).some(x=>x<=0)||!(v.bear<=v.base&&v.base<=v.bull))return {valid:false,values:null,reason:"PBV atau hasil valuasi tidak valid."};
 return {valid:true,values:v,reason:"FV PBV = BVPS x justified PBV. Untuk bank, gunakan PBV berbasis ROE–CoE–growth."};
}
export function valueByDdm(p:{dps1:ValuationScenario|null;requiredReturnPct:ValuationScenario|null;growthPct:ValuationScenario|null}):MethodCheck{
 if(!p.dps1||!p.requiredReturnPct||!p.growthPct)return {valid:false,values:null,reason:"DPS1, required return dan growth Bear/Base/Bull wajib tersedia."};
 const v={bear:NaN,base:NaN,bull:NaN};for(const k of ["bear","base","bull"] as const){const r=p.requiredReturnPct[k]/100,g=p.growthPct[k]/100;if(p.dps1[k]<=0||r<=g||g<0)return {valid:false,values:null,reason:`DDM ${k}: DPS harus positif dan required return > growth >= 0.`};v[k]=p.dps1[k]/(r-g);}
 if(!finite(Object.values(v))||!(v.bear<=v.base&&v.base<=v.bull))return {valid:false,values:null,reason:"DDM tidak valid atau urutan skenario tidak Bear <= Base <= Bull."};
 return {valid:true,values:v,reason:"Gordon DDM = DPS1 / (required return - perpetual growth); hanya untuk dividen berkelanjutan."};
}
export function valueByDcf(p:{fcff:number[][];waccPct:ValuationScenario|null;terminalGrowthPct:ValuationScenario|null;netDebt:number|null;shares:number|null}):MethodCheck{
 if(!p.fcff.length||!p.waccPct||!p.terminalGrowthPct||typeof p.netDebt!=="number"||!Number.isFinite(p.netDebt)||typeof p.shares!=="number"||!Number.isFinite(p.shares)||p.shares<=0)return {valid:false,values:null,reason:"FCFF per tahun untuk 3 skenario, WACC, terminal growth, net debt dan diluted shares wajib tersedia."};
 if(p.fcff.some(row=>row.length!==3||!finite(row)))return {valid:false,values:null,reason:"Setiap tahun harus memiliki FCFF Bear/Base/Bull finite."};
 const scenarios=["bear","base","bull"] as const,values={bear:0,base:0,bull:0};
 for(let i=0;i<3;i++){const key=scenarios[i]!,w=p.waccPct[key]/100,g=p.terminalGrowthPct[key]/100;if(w<=g||g<0||w<=0)return {valid:false,values:null,reason:`DCF ${key}: WACC harus > terminal growth >= 0.`};let pv=0;for(let y=0;y<p.fcff.length;y++)pv+=p.fcff[y]![i]!/Math.pow(1+w,y+1);const terminal=p.fcff[p.fcff.length-1]![i]!*(1+g)/(w-g);pv+=terminal/Math.pow(1+w,p.fcff.length);values[key]=(pv-p.netDebt)/p.shares;}
 if(!finite(Object.values(values))||Object.values(values).some(x=>x<=0)||!(values.bear<=values.base&&values.base<=values.bull))return {valid:false,values:null,reason:"DCF menghasilkan nilai ekuitas tidak positif atau urutan skenario tidak valid."};
 return {valid:true,values,reason:"FCFF DCF eksplisit dengan terminal value; WACC dan terminal growth wajib bersumber dan diuji sensitivitas."};
}
export function valueByRnav(p:{assetValue:ValuationScenario|null;liabilities:ValuationScenario|null;shares:number|null}):MethodCheck{
 if(!p.assetValue||!p.liabilities||typeof p.shares!=="number"||!Number.isFinite(p.shares)||p.shares<=0)return {valid:false,values:null,reason:"Nilai aset/RNAV, liabilitas dan saham wajib tersedia."};
 const v={bear:(p.assetValue.bear-p.liabilities.bear)/p.shares,base:(p.assetValue.base-p.liabilities.base)/p.shares,bull:(p.assetValue.bull-p.liabilities.bull)/p.shares};
 if(!finite(Object.values(v))||Object.values(v).some(x=>x<=0)||!(v.bear<=v.base&&v.base<=v.bull))return {valid:false,values:null,reason:"RNAV harus positif dan urutan skenario valid."};
 return {valid:true,values:v,reason:"RNAV per saham = nilai wajar aset bersih / saham; nilai aset harus ditopang bukti."};
}
export function valueBySotp(p:{segmentEquityValues:ValuationScenario[];holdingNetDebt:ValuationScenario|null;parentShares:number|null}):MethodCheck{
 if(!p.segmentEquityValues.length||!p.holdingNetDebt||typeof p.parentShares!=="number"||!Number.isFinite(p.parentShares)||p.parentShares<=0)return {valid:false,values:null,reason:"Nilai ekuitas tiap segmen, net debt holding dan saham induk wajib tersedia."};
 const sum=(k:"bear"|"base"|"bull")=>p.segmentEquityValues.reduce((a,x)=>a+x[k],0)-p.holdingNetDebt![k];
 const v={bear:sum("bear")/p.parentShares,base:sum("base")/p.parentShares,bull:sum("bull")/p.parentShares};
 if(!finite(Object.values(v))||Object.values(v).some(x=>x<=0)||!(v.bear<=v.base&&v.base<=v.bull))return {valid:false,values:null,reason:"SOTP tidak valid; periksa segment values, holding debt dan NCI."};
 return {valid:true,values:v,reason:"SOTP = jumlah nilai ekuitas segmen - net debt holding, dibagi saham induk; NCI harus sudah disesuaikan."};
}

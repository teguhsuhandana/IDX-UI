export type PortfolioRole="CORE_COMPOUNDER"|"DIVIDEND_MACHINE"|"DEFENSIVE"|"CYCLICAL"|"TURNAROUND"|"SPECIAL_SITUATION";
export type HoldingInput={ticker:string;sector:string;shares:number;price:number|null;role:PortfolioRole};
export type PortfolioFitResult={status:"COMPLETE"|"INCOMPLETE";totalValue:number|null;holdingsCount:number;singleNameAlerts:{ticker:string;weightPct:number;limitPct:number}[];sectorAlerts:{sector:string;weightPct:number;limitPct:number}[];belowDiversificationGuide:boolean;weights:{ticker:string;value:number;weightPct:number;sector:string}[];issues:string[]};
export function assessPortfolioFit(holdings:HoldingInput[],limits:{coreDividendMaxPct?:number;cyclicalMaxPct?:number;sectorMaxPct?:number}={}):PortfolioFitResult{
 const issues:string[]=[];
 const coreMax=limits.coreDividendMaxPct??20, cycMax=limits.cyclicalMaxPct??10, sectorMax=limits.sectorMaxPct??35;
 if(!holdings.length) issues.push("Data kepemilikan portofolio kosong.");
 for(const h of holdings){
  if(!h.ticker.trim()||!h.sector.trim()||!Number.isFinite(h.shares)||h.shares<0||typeof h.price!=="number"||!Number.isFinite(h.price)||h.price<=0) issues.push(`${h.ticker||"Holding"}: jumlah saham, sektor, dan harga pasar valid wajib tersedia.`);
 }
 if([coreMax,cycMax,sectorMax].some(x=>!Number.isFinite(x)||x<=0||x>100)) issues.push("Batas konsentrasi harus berada di atas 0% dan maksimal 100%.");
 const valid=issues.length===0;
 const rows=valid?holdings.map(h=>({ticker:h.ticker,sector:h.sector,value:h.shares*h.price!,role:h.role})): [];
 const total=rows.reduce((s,h)=>s+h.value,0);
 if(valid&&total<=0) issues.push("Total nilai pasar portofolio harus positif.");
 const ready=valid&&total>0;
 const weights=ready?rows.map(h=>({ticker:h.ticker,value:h.value,weightPct:h.value/total*100,sector:h.sector})):[];
 const singleNameAlerts=weights.filter(w=>{const role=rows.find(h=>h.ticker===w.ticker)!.role;const max=["CYCLICAL","TURNAROUND","SPECIAL_SITUATION"].includes(role)?cycMax:coreMax;return w.weightPct>max}).map(w=>({ticker:w.ticker,weightPct:w.weightPct,limitPct:["CYCLICAL","TURNAROUND","SPECIAL_SITUATION"].includes(rows.find(h=>h.ticker===w.ticker)!.role)?cycMax:coreMax}));
 const sectors=new Map<string,number>();for(const w of weights)sectors.set(w.sector,(sectors.get(w.sector)??0)+w.weightPct);
 const sectorAlerts=[...sectors].filter(([,v])=>v>sectorMax).map(([sector,weightPct])=>({sector,weightPct,limitPct:sectorMax}));
 return {status:ready?"COMPLETE":"INCOMPLETE",totalValue:ready?total:null,holdingsCount:holdings.length,singleNameAlerts,sectorAlerts,belowDiversificationGuide:holdings.length<8,weights,issues};
}

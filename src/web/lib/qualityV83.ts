export type QualityResult={status:"COMPLETE"|"INCOMPLETE";issues:string[]};
export function assessCashFlowQuality(p:{cfo:number|null;netIncomeParent:number|null;maintenanceCapex:number|null;additionalWorkingCapital:number|null;nonCashCharges:number|null}):QualityResult&{cfoToNetIncome:number|null;freeCashFlow:number|null;ownerEarnings:number|null}{
 const issues:string[]=[];for(const [k,v] of Object.entries(p))if(typeof v!=="number"||!Number.isFinite(v))issues.push(`${k} wajib tersedia dan finite.`);
 if(issues.length)return {status:"INCOMPLETE",issues,cfoToNetIncome:null,freeCashFlow:null,ownerEarnings:null};
 if(p.netIncomeParent!<=0)issues.push("Net income parent harus positif untuk rasio CFO/NI yang dapat ditafsirkan.");
 const cfoToNetIncome=p.netIncomeParent!>0?p.cfo!/p.netIncomeParent!:null;
 const freeCashFlow=p.cfo!-Math.abs(p.maintenanceCapex!);
 const ownerEarnings=p.netIncomeParent!+p.nonCashCharges!-Math.abs(p.maintenanceCapex!)-Math.abs(p.additionalWorkingCapital!);
 return {status:issues.length?"INCOMPLETE":"COMPLETE",issues,cfoToNetIncome,freeCashFlow,ownerEarnings};
}
export function assessDividendSustainability(p:{dps:number|null;epsParent:number|null;cfo:number|null;dividendCashPaid:number|null;newDebtFunding:boolean|null;previousPeriodNewDebtFunding:boolean|null}):QualityResult&{payoutPct:number|null;cfoCoverage:number|null;automaticDisqualifier:boolean|null;warnings:string[]}{
 const issues:string[]=[],warnings:string[]=[];
 for(const [k,v] of Object.entries(p))if(v===null||(typeof v==="number"&&!Number.isFinite(v)))issues.push(`${k} wajib tersedia.`);
 if(issues.length)return {status:"INCOMPLETE",issues,payoutPct:null,cfoCoverage:null,automaticDisqualifier:null,warnings};
 if(p.epsParent!<=0)warnings.push("EPS parent tidak positif; payout berbasis laba tidak dapat ditafsirkan.");
 const payoutPct=p.epsParent!>0?p.dps!/p.epsParent!*100:null;
 const cfoCoverage=p.dividendCashPaid!>0?p.cfo!/p.dividendCashPaid!:null;
 if(payoutPct!==null&&payoutPct>100)warnings.push("Payout >100%: investigasi sumber pendanaan, laba non-recurring, kas, dan utang.");
 if(cfoCoverage!==null&&cfoCoverage<1)warnings.push("CFO coverage <1x: dividen belum tertutup CFO periode tersebut.");
 const automaticDisqualifier=p.newDebtFunding===true&&p.previousPeriodNewDebtFunding===true;
 return {status:"COMPLETE",issues,payoutPct,cfoCoverage,automaticDisqualifier,warnings};
}
export function assessLiquidity(p:{adtv3m:number|null;plannedPositionValue:number|null;expectedLiquidationDays:number|null;bidAskSpreadBps:number|null;freeFloatPct:number|null;maxAcceptableLiquidationDays:number|null;maxAcceptableSpreadBps:number|null;minFreeFloatPct:number|null}):QualityResult&{positionToAdtvPct:number|null;flags:string[]}{
 const issues:string[]=[],flags:string[]=[];
 for(const [k,v] of Object.entries(p))if(typeof v!=="number"||!Number.isFinite(v))issues.push(`${k} wajib tersedia.`);
 if(issues.length)return {status:"INCOMPLETE",issues,positionToAdtvPct:null,flags};
 if(p.adtv3m!<=0||p.plannedPositionValue!<0||p.expectedLiquidationDays!<0||p.bidAskSpreadBps!<0||p.freeFloatPct!<0||p.freeFloatPct!>100||p.maxAcceptableLiquidationDays!<=0||p.maxAcceptableSpreadBps!<0||p.minFreeFloatPct!<0||p.minFreeFloatPct!>100)issues.push("Nilai likuiditas atau batas pembanding tidak valid.");
 const positionToAdtvPct=p.adtv3m!>0?p.plannedPositionValue!/p.adtv3m!*100:null;
 if(positionToAdtvPct!==null&&positionToAdtvPct>100)flags.push("Ukuran posisi melebihi ADTV 3 bulan; price impact berpotensi tinggi.");
 if(p.expectedLiquidationDays!>p.maxAcceptableLiquidationDays!)flags.push("Estimasi hari likuidasi melewati batas kebijakan.");
 if(p.bidAskSpreadBps!>p.maxAcceptableSpreadBps!)flags.push("Bid-ask spread melewati batas kebijakan.");
 if(p.freeFloatPct!<p.minFreeFloatPct!)flags.push("Free float di bawah batas kebijakan; risiko gap/manipulasi perlu ditelaah.");
 return {status:issues.length?"INCOMPLETE":"COMPLETE",issues,positionToAdtvPct,flags};
}

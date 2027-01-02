import type { SqpScoreResult } from "./scoringV83.ts";
import type { FairValueResult } from "./valuationV83.ts";
import type { DisqualifierResult } from "./disqualifiers.ts";
export type InvestmentDecision = "STRONG BUY"|"BUY"|"ACCUMULATE"|"HOLD"|"WATCHLIST"|"REDUCE"|"SELL"|"AVOID"|"BELUM BISA DIUJI";
export function decideSqpV83(p:{score:SqpScoreResult;valuation:FairValueResult;disqualifierOverall:"AVOID"|"DATA_TIDAK_CUKUP"|"RE_SCREEN_REQUIRED"|"NO_TRIGGER_DETECTED";disqualifiers:DisqualifierResult[]}):{decision:InvestmentDecision;reason:string;mosBase:number|null;requiredMos:number|null}{
 if(p.disqualifierOverall==="AVOID") return {decision:"AVOID",reason:"Automatic Disqualifier aktif. Selalu mengalahkan skor dan valuasi.",mosBase:p.valuation.mos.base,requiredMos:p.score.minimumMosPct};
 if(p.disqualifierOverall==="RE_SCREEN_REQUIRED") return {decision:"BELUM BISA DIUJI",reason:"Syarat pemulihan terverifikasi; analisis penuh dari nol wajib sebelum keputusan baru.",mosBase:p.valuation.mos.base,requiredMos:p.score.minimumMosPct};
 if(p.disqualifierOverall==="DATA_TIDAK_CUKUP"||p.score.status!=="COMPLETE"||p.valuation.status!=="COMPLETE"||p.score.score===null||p.valuation.mos.base===null||p.score.minimumMosPct===null)
  return {decision:"BELUM BISA DIUJI",reason:"Data disqualifier, skor, confidence, fair value atau MOS belum lengkap.",mosBase:p.valuation.mos.base,requiredMos:p.score.minimumMosPct};
 const s=p.score.score, mos=p.valuation.mos.base, min=p.score.minimumMosPct;
 if(mos<0) return {decision:s<40?"AVOID":"REDUCE",reason:"Harga di atas fair value Base; MOS negatif.",mosBase:mos,requiredMos:min};
 if(s<40) return {decision:"AVOID",reason:"Skor di bawah 40; fundamental tidak memenuhi standar.",mosBase:mos,requiredMos:min};
 if(s<60) return {decision:"WATCHLIST",reason:"Skor 40–59; belum layak keputusan beli.",mosBase:mos,requiredMos:min};
 if(mos<min) return {decision:"HOLD",reason:`MOS Base ${mos.toFixed(1)}% belum memenuhi minimum confidence ${min}%.`,mosBase:mos,requiredMos:min};
 if(s<=80) return {decision:mos>30?"ACCUMULATE":"HOLD",reason:"Skor 60–80; keputusan dibatasi pada ACCUMULATE/HOLD walau MOS lebar.",mosBase:mos,requiredMos:min};
 if(mos>30) return {decision:"STRONG BUY",reason:"Skor >80 dan MOS Base >30%, serta minimum MOS confidence terpenuhi.",mosBase:mos,requiredMos:min};
 if(mos>=20) return {decision:"BUY",reason:"Skor >80 dan MOS Base 20–30%, serta minimum MOS confidence terpenuhi.",mosBase:mos,requiredMos:min};
 return {decision:"ACCUMULATE",reason:"Skor >80 dan MOS Base positif tetapi belum mencapai rentang BUY.",mosBase:mos,requiredMos:min};
}

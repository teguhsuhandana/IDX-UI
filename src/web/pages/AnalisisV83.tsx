import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { adminRead, adminWrite } from '../lib/api';
import { Card, ErrorBox } from '../components/ui';

type Result={kode:string;asOf:string;status:string;score:{score:number|null;band:string|null;confidence:string|null};valuation:{bear:number|null;base:number|null;bull:number|null;mos:{base:number|null};issues:string[]};decision:{decision:string;reason:string};disqualifier:{overall:string};report:{complete:boolean;missing:string[]}};
const TEMPLATE={
 analysis:{
  kode:"BBCA",asOf:"2026-12-31",marketPrice:8000,confidence:"MEDIUM",
  dimensions:{
   businessQuality:{score:null,rationale:"",evidenceRefs:[]},economicMoat:{score:null,rationale:"",evidenceRefs:[]},
   financialStrength:{score:null,rationale:"",evidenceRefs:[]},cashFlowQuality:{score:null,rationale:"",evidenceRefs:[]},
   profitabilityValueCreation:{score:null,rationale:"",evidenceRefs:[]},managementGovernance:{score:null,rationale:"",evidenceRefs:[]},
   valuationAttractiveness:{score:null,rationale:"",evidenceRefs:[]},dividendSustainability:{score:null,rationale:"",evidenceRefs:[]},
   risk:{score:null,rationale:"",evidenceRefs:[]},liquidityPortfolioFit:{score:null,rationale:"",evidenceRefs:[]}
  },
  valuationMethods:[],
  disqualifiers:{
   asOf:"2026-12-31",
   auditorOpinion:{value:null,evidence:[]},goingConcern:{value:null,evidence:[]},
   officialFraudFinding:{value:null,evidence:[]},rightsIssues:null,
   forcedSuspension:{value:null,evidence:[]},debtDefault:{value:null,evidence:[]},dividends:null
  },
  reportSections:[]
 }
};
export default function AnalisisV83(){
 const [searchParams]=useSearchParams();
 const [raw,setRaw]=useState(()=>JSON.stringify({...TEMPLATE,analysis:{...TEMPLATE.analysis,kode:(searchParams.get("code")||"BBCA").toUpperCase()}},null,2));
 const [result,setResult]=useState<Result|null>(null);
 const [history,setHistory]=useState<any[]>([]);
 const [error,setError]=useState<string|null>(null);
 const [busy,setBusy]=useState(false);
 const [kode,setKode]=useState((searchParams.get("code")||"BBCA").toUpperCase());
 async function loadHistory(code=kode){try{const j=await adminRead<{data:any[]}>('/api/sqp-v83/history?code='+encodeURIComponent(code));setHistory(j.data||[]);}catch(e){setError(e instanceof Error?e.message:'Gagal membaca histori');}}
 async function submit(){setBusy(true);setError(null);setResult(null);try{const payload=JSON.parse(raw);const j=await adminWrite<{ok:boolean;result:Result}>('POST','/api/sqp-v83/analysis',payload);setResult(j.result);setKode(j.result.kode);await loadHistory(j.result.kode);}catch(e){setError(e instanceof Error?e.message:'Input tidak valid');}finally{setBusy(false);}}
 return <div className="space-y-5">
  <div><h1 className="text-2xl font-bold text-white">SQP-ID Institutional V8.3</h1><p className="text-sm text-slate-400">Workbench analisis berbasis bukti. Data UNKNOWN tetap menahan keputusan; tidak ada verdict beli otomatis dari input yang belum lengkap.</p></div>
  <Card title="Input analisis terstruktur" sub="Masukkan JSON analisis sesuai kontrak V8.3. Simpan memakai kunci admin.">
   <textarea value={raw} onChange={e=>setRaw(e.target.value)} spellCheck={false} className="min-h-[420px] w-full rounded-xl border border-slate-700 bg-[#070b14] p-3 font-mono text-xs text-slate-200"/>
   <div className="mt-3 flex flex-wrap gap-2"><button disabled={busy} onClick={submit} className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 disabled:opacity-50">{busy?'Memproses…':'Jalankan & simpan analisis'}</button><button onClick={()=>setRaw(JSON.stringify(TEMPLATE,null,2))} className="rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300">Muat template</button></div>
   <p className="mt-2 text-xs text-slate-500">Template sengaja kosong dan akan menghasilkan BELUM BISA DIUJI sampai seluruh bukti, skor, valuasi, disqualifier, dan laporan dilengkapi.</p>
  </Card>
  {error&&<ErrorBox msg={error}/>}
  {result&&<Card title={`Hasil ${result.kode} • ${result.asOf}`} sub={result.decision.reason}>
   <div className="grid grid-cols-2 gap-3 md:grid-cols-4 text-sm">
    <div className="rounded-lg border border-slate-800 p-3"><p className="text-xs text-slate-500">Status data</p><b>{result.status}</b></div>
    <div className="rounded-lg border border-slate-800 p-3"><p className="text-xs text-slate-500">Skor / band</p><b>{result.score.score??'—'} / {result.score.band??'—'}</b></div>
    <div className="rounded-lg border border-slate-800 p-3"><p className="text-xs text-slate-500">Fair value Base</p><b>{result.valuation.base??'—'}</b></div>
    <div className="rounded-lg border border-slate-800 p-3"><p className="text-xs text-slate-500">Keputusan</p><b>{result.decision.decision}</b></div>
   </div>
   <p className="mt-3 text-sm text-slate-400">Disqualifier: {result.disqualifier.overall} • Laporan 23 bagian: {result.report.complete?'Lengkap':'Belum lengkap'} ({result.report.missing.length} bagian belum terisi)</p>
  </Card>}
  <Card title="Histori analisis tersimpan" sub="Maksimal 30 snapshot terakhir per emiten.">
   <div className="flex gap-2"><input value={kode} onChange={e=>setKode(e.target.value.toUpperCase())} className="w-32 rounded-lg border border-slate-700 bg-[#0b111e] px-3 py-2 text-sm text-white"/><button onClick={()=>loadHistory()} className="rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-200">Muat histori</button></div>
   <div className="mt-3 space-y-2">{history.map((h,i)=><div key={h.id||i} className="flex flex-wrap justify-between gap-2 rounded-lg border border-slate-800 p-3 text-sm"><span><b>{h.as_of}</b> • {h.status} • skor {h.score??'—'}</span><span>{h.decision}</span></div>)}{history.length===0&&<p className="text-xs text-slate-500">Belum ada histori dimuat.</p>}</div>
  </Card>
 </div>;
}

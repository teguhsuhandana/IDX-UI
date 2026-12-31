import { useMemo, useState } from 'react';
import { evaluasiGerbang, isBank } from "../lib/gates";
import { useSearchParams } from 'react-router-dom';
import { adminRead, adminWrite } from '../lib/api';
import { Card, ErrorBox } from '../components/ui';
import { Activity, AlertTriangle, ArrowUpRight, BarChart3, CheckCircle2, ClipboardList, Database, FileCheck2, History, Play, RefreshCw, ShieldCheck, TrendingUp } from 'lucide-react';

type Result = {
  kode:string; asOf:string; status:string;
  score:{score:number|null;band:string|null;confidence:string|null};
  valuation:{bear:number|null;base:number|null;bull:number|null;mos:{base:number|null};issues:string[]};
  decision:{decision:string;reason:string};
  finalDecision?:{calon:string;pemilik:string;alasan:string[]};
  disqualifier:{overall:string};
  report:{complete:boolean;missing:string[]};
};
const EMPTY_TEMPLATE = {
 analysis:{
  kode:'BBCA',asOf:'2026-12-31',marketPrice:8000,confidence:'MEDIUM',
  dimensions:{
   businessQuality:{score:null,rationale:'',evidenceRefs:[]},economicMoat:{score:null,rationale:'',evidenceRefs:[]},
   financialStrength:{score:null,rationale:'',evidenceRefs:[]},cashFlowQuality:{score:null,rationale:'',evidenceRefs:[]},
   profitabilityValueCreation:{score:null,rationale:'',evidenceRefs:[]},managementGovernance:{score:null,rationale:'',evidenceRefs:[]},
   valuationAttractiveness:{score:null,rationale:'',evidenceRefs:[]},dividendSustainability:{score:null,rationale:'',evidenceRefs:[]},
   risk:{score:null,rationale:'',evidenceRefs:[]},liquidityPortfolioFit:{score:null,rationale:'',evidenceRefs:[]}
  },
  valuationMethods:[],
  disqualifiers:{asOf:'2026-12-31',auditorOpinion:{value:null,evidence:[]},goingConcern:{value:null,evidence:[]},officialFraudFinding:{value:null,evidence:[]},rightsIssues:null,forcedSuspension:{value:null,evidence:[]},debtDefault:{value:null,evidence:[]},dividends:null},
  reportSections:[]
 }
};
const SECTIONS = ['EXECUTIVE_SUMMARY','BUSINESS_ANALYSIS','ECONOMIC_MOAT','FINANCIAL_STRENGTH','CASH_FLOW_QUALITY','PROFITABILITY_VALUE_CREATION','MANAGEMENT_GOVERNANCE','INDUSTRY_COMPETITOR','DIVIDEND','LIQUIDITY','VALUATION','FAIR_VALUE_RANGE','MARGIN_OF_SAFETY','SENSITIVITY','RISK_RED_FLAGS','AUTOMATIC_DISQUALIFIER','CATALYST','BULL_BASE_BEAR_THESIS','INVALIDATION_POINT','PORTFOLIO_ROLE_SIZING_CONCENTRATION','SQP_ID_SCORE','FINAL_DECISION','NEXT_REVIEW_TRIGGER'];
const money = (v:number|null|undefined) => v==null ? '—' : new Intl.NumberFormat('id-ID',{maximumFractionDigits:0}).format(v);
function Panel({title,children,icon:Icon}:{title:string;children:React.ReactNode;icon:React.ElementType}) {
 return <section className="rounded-2xl border border-slate-800 bg-[#0b1220] p-4 shadow-lg shadow-black/10"><div className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-200"><Icon size={16} className="text-amber-400"/>{title}</div>{children}</section>;
}
export default function AnalisisV83(){
 const [searchParams]=useSearchParams();
 const initialCode=(searchParams.get('code')||'BBCA').toUpperCase();
 const [raw,setRaw]=useState(()=>JSON.stringify({...EMPTY_TEMPLATE,analysis:{...EMPTY_TEMPLATE.analysis,kode:initialCode}},null,2));
 const [kode,setKode]=useState(initialCode);
 const [result,setResult]=useState<Result|null>(null);
 const [history,setHistory]=useState<any[]>([]);
 const [error,setError]=useState<string|null>(null);
 const [busy,setBusy]=useState(false);
 const [showInput,setShowInput]=useState(true);
 const [activeTab,setActiveTab]=useState<'overview'|'report'|'history'>('overview');
 const [issuerData,setIssuerData]=useState<any>(null);
 const [issuerError,setIssuerError]=useState<string|null>(null);
 const [guidedPrice,setGuidedPrice]=useState('');
 const [guidedConfidence,setGuidedConfidence]=useState('MEDIUM');
 const [guidedScores,setGuidedScores]=useState<Record<string,string>>({});
 const [guidedRationale,setGuidedRationale]=useState('');
 const [guidedEvidence,setGuidedEvidence]=useState('');

 async function loadIssuerData(code:string){setIssuerError(null);try{const r=await fetch('/api/fundamental?code='+encodeURIComponent(code));const j=await r.json();if(!r.ok)throw new Error(j.error||'Gagal memuat data');setIssuerData(j)}catch(e){setIssuerError(e instanceof Error?e.message:'Gagal memuat fundamental')}}

 const parsed=useMemo(()=>{try{return JSON.parse(raw)}catch{return null}},[raw]);
 const completedSections=result ? SECTIONS.length-result.report.missing.length : 0;
 useMemo(()=>{void loadIssuerData(initialCode);return null},[]);
 async function loadHistory(code=kode){
  try{const j=await adminRead<{data:any[]}>('/api/sqp-v83/history?code='+encodeURIComponent(code));setHistory(j.data||[]);setError(null)}
  catch(e){setError(e instanceof Error?e.message:'Gagal membaca histori analisis')}
 }
 async function submit(){
  setBusy(true);setError(null);setResult(null);
  try{const payload=JSON.parse(raw);
    const target=payload.analysis??payload;
    if(issuerData){
      const h=evaluasiGerbang({tahunan:issuerData.tahunan,dividen:issuerData.dividen,harga:Number(target.marketPrice)||null,sbnPct:7.785,bank:isBank(issuerData.industri),manual:issuerData.manual});
      target.gates={ember:h.ember==='BELUM'?null:h.ember,jendelaPenuh:h.jendelaPenuh,statuses:h.gerbang.map(g=>g.status)};
    }const j=await adminWrite<{ok:boolean;result:Result}>('POST','/api/sqp-v83/analysis',payload);setResult(j.result);setKode(j.result.kode);setActiveTab('overview');await loadHistory(j.result.kode)}
  catch(e){setError(e instanceof Error?e.message:'Input analisis tidak valid')}
  finally{setBusy(false)}
 }
 function loadTemplate(){setRaw(JSON.stringify({...EMPTY_TEMPLATE,analysis:{...EMPTY_TEMPLATE.analysis,kode:kode||'BBCA'}},null,2))}
 return <div className="mx-auto max-w-[1500px] space-y-5 text-slate-100">
  <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-end">
   <div><div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[.2em] text-amber-400"><Activity size={14}/> Institutional equity research</div><h1 className="text-3xl font-bold tracking-tight">SQP-ID <span className="text-amber-400">V8.3</span></h1><p className="mt-1 max-w-2xl text-sm text-slate-400">Dashboard analisis fundamental, kualitas bisnis, valuasi, risiko, dan keputusan investasi berbasis bukti primer.</p></div>
   <div className="flex flex-wrap gap-2"><span className="rounded-full border border-emerald-900 bg-emerald-950/50 px-3 py-1.5 text-xs text-emerald-300"><ShieldCheck size={13} className="mr-1 inline"/>Evidence-first controls</span><span className="rounded-full border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-400"><Database size={13} className="mr-1 inline"/>Turso history</span></div>
  </div>
  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
   {[{label:'STATUS ANALISIS',value:result?.status||'BELUM DIJALANKAN',sub:'Data harus lolos validasi',icon:ShieldCheck},{label:'SKOR SQP-ID',value:result?.score.score==null?'—':result.score.score.toFixed(1),sub:result?.score.band||'10 dimensi berbobot',icon:BarChart3},{label:'FAIR VALUE BASE',value:result?.valuation.base==null?'—':money(result.valuation.base),sub:'Triangulasi metode eligible',icon:TrendingUp},{label:'LAPORAN 23 BAGIAN',value:result?completedSections+'/23':'0/23',sub:result?.report.complete?'Seluruh bagian tervalidasi':'Menunggu data & bukti',icon:FileCheck2}].map((x,i)=><div key={x.label} className="rounded-2xl border border-slate-800 bg-gradient-to-br from-[#111b2d] to-[#0a101c] p-4"><div className="flex items-center justify-between"><span className="text-[10px] font-semibold tracking-widest text-slate-500">{x.label}</span><x.icon size={17} className="text-amber-400"/></div><div className="mt-3 text-2xl font-bold tracking-tight">{x.value}</div><div className="mt-1 text-xs text-slate-500">{x.sub}</div></div>)}
  </div>
  {error&&<ErrorBox msg={error}/>}
  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
   <div className="flex gap-1">{(['overview','report','history'] as const).map(t=><button key={t} onClick={()=>{setActiveTab(t);if(t==='history')loadHistory()}} className={`rounded-lg px-4 py-2 text-sm font-medium capitalize ${activeTab===t?'bg-amber-500 text-slate-950':'text-slate-400 hover:bg-slate-800'}`}>{t==='overview'?'Ikhtisar':t==='report'?'Laporan 23 Bagian':'Histori'}</button>)}</div>
   <div className="flex items-center gap-2"><input value={kode} onChange={e=>setKode(e.target.value.toUpperCase())} aria-label="Kode emiten" className="w-28 rounded-lg border border-slate-700 bg-[#0b111e] px-3 py-2 text-sm font-bold text-white"/><button onClick={()=>loadHistory()} className="rounded-lg border border-slate-700 p-2 text-slate-300 hover:bg-slate-800" title="Muat histori"><RefreshCw size={16}/></button></div>
  </div>
  {activeTab==='overview'&&<section className="mb-4 rounded-2xl border border-slate-800 bg-[#0b1220] p-4"><div className="flex items-center justify-between"><div><h2 className="text-sm font-semibold">Data emiten aktual dari database</h2><p className="mt-1 text-xs text-slate-500">Fundamental dan dividen untuk kode aktif.</p></div><button onClick={()=>loadIssuerData(kode)} className="rounded-lg border border-slate-700 px-3 py-2 text-xs">Muat ulang</button></div>{issuerError&&<p className="mt-2 text-xs text-amber-300">{issuerError}</p>}{issuerData&&<><div className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-4"><div className="rounded-lg bg-slate-900 p-3 text-xs">Tahun: <b>{issuerData.tahunan?.length||0}</b></div><div className="rounded-lg bg-slate-900 p-3 text-xs">Dividen: <b>{issuerData.dividen?.length||0}</b></div><div className="rounded-lg bg-slate-900 p-3 text-xs">Kualitas: <b>{issuerData.dataQualityStatus||'UNKNOWN'}</b></div><div className="rounded-lg bg-slate-900 p-3 text-xs">Data bank: <b>{issuerData.bankMetricsQuality?.length||0}</b></div></div><div className="mt-3 max-h-44 overflow-auto">{(issuerData.tahunan||[]).slice(-6).reverse().map((r:any)=><div key={r.tahun} className="grid grid-cols-3 gap-2 border-b border-slate-800 py-2 text-xs"><b>{r.tahun}</b><span>Laba {money(r.laba_bersih)}</span><span>Ekuitas {money(r.ekuitas)}</span></div>)}</div><p className="mt-2 text-[10px] text-slate-500">Data legacy/Yahoo Finance tidak dianggap telah direkonsiliasi ke laporan primer.</p></>}</section>}
  {activeTab==='overview'&&<div className="grid gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(320px,.8fr)]">
   <div className="space-y-4">
    <Panel title="Hasil keputusan analisis" icon={BarChart3}>
     {result?<><div className="flex flex-wrap items-center justify-between gap-3"><div><div className="text-xs text-slate-500">{result.kode} • {result.asOf}</div><div className="mt-1 text-2xl font-bold">{result.finalDecision?.calon??result.decision.decision}</div><p className="mt-1 max-w-2xl text-sm text-slate-400">{(result.finalDecision?.alasan??[result.decision.reason]).join(" ")}</p><p className="mt-1 text-[11px] text-slate-500">Keputusan final mengikuti SQP-ID V8.5. Catatan skor V8.3: {result.decision.decision}.</p></div><span className="rounded-full border border-amber-800 bg-amber-950/40 px-3 py-1 text-xs text-amber-300">{result.disqualifier.overall}</span></div><div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">{[{k:'Fair value Bear',v:money(result.valuation.bear)},{k:'Fair value Base',v:money(result.valuation.base)},{k:'Fair value Bull',v:money(result.valuation.bull)},{k:'MOS Base',v:result.valuation.mos.base==null?'—':result.valuation.mos.base.toFixed(1)+'%'}].map(x=><div key={x.k} className="rounded-xl bg-slate-900/80 p-3"><div className="text-[11px] text-slate-500">{x.k}</div><div className="mt-1 font-semibold">{x.v}</div></div>)}</div>{result.valuation.issues.length>0&&<div className="mt-3 rounded-xl border border-amber-900/70 bg-amber-950/20 p-3 text-xs text-amber-200"><AlertTriangle size={14} className="mr-1 inline"/> {result.valuation.issues.join(' ')}</div>}</>:<div className="rounded-xl border border-dashed border-slate-700 p-8 text-center"><BarChart3 size={28} className="mx-auto text-slate-600"/><p className="mt-3 font-medium text-slate-300">Belum ada hasil analisis</p><p className="mt-1 text-xs text-slate-500">Isi data dan jalankan mesin SQP-ID untuk menghasilkan skor, valuasi, dan keputusan.</p></div>}
    </Panel>
    <Panel title="Kontrol kualitas & kelengkapan bukti" icon={ClipboardList}>
     <div className="space-y-3">{[{name:'Skor 10 dimensi',desc:'Bobot, alasan, dan referensi bukti',ok:!!result&&result.score.score!==null},{name:'Valuasi multi-metode',desc:'Bear / Base / Bull dan kelayakan metode',ok:!!result&&result.valuation.base!==null},{name:'Automatic disqualifier',desc:'7 pemeriksaan risiko fatal',ok:!!result&&result.disqualifier.overall!=='DATA_TIDAK_CUKUP'},{name:'Laporan riset 23 bagian',desc:'Setiap fakta wajib punya referensi sumber',ok:!!result&&result.report.complete}].map(x=><div key={x.name} className="flex items-center gap-3 border-b border-slate-800 pb-3 last:border-0 last:pb-0"><span className={x.ok?'text-emerald-400':'text-slate-600'}>{x.ok?<CheckCircle2 size={18}/>:<AlertTriangle size={18}/>}</span><div className="min-w-0 flex-1"><div className="text-sm font-medium">{x.name}</div><div className="text-xs text-slate-500">{x.desc}</div></div><span className={`text-[10px] font-semibold ${x.ok?'text-emerald-400':'text-amber-400'}`}>{x.ok?'LOLOS':'BELUM'}</span></div>)}</div>
    </Panel>
   </div>
   <div className="space-y-4">
    <Panel title="Form riset terpandu — input tanpa JSON" icon={ClipboardList}>
     <div className="grid grid-cols-2 gap-2"><label className="text-xs text-slate-400">Harga pasar<input type="number" value={guidedPrice} onChange={e=>setGuidedPrice(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-700 bg-[#080e19] p-2 text-sm text-white" placeholder="Harga terakhir"/></label><label className="text-xs text-slate-400">Confidence<select value={guidedConfidence} onChange={e=>setGuidedConfidence(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-700 bg-[#080e19] p-2 text-sm text-white"><option>HIGH</option><option>MEDIUM</option><option>LOW</option></select></label></div>
     <div className="mt-3 grid grid-cols-2 gap-2">{[['businessQuality','Kualitas bisnis'],['economicMoat','Economic moat'],['financialStrength','Kekuatan keuangan'],['cashFlowQuality','Kualitas arus kas'],['profitabilityValueCreation','Penciptaan nilai'],['managementGovernance','Manajemen & tata kelola'],['valuationAttractiveness','Daya tarik valuasi'],['dividendSustainability','Keberlanjutan dividen'],['risk','Risiko'],['liquidityPortfolioFit','Likuiditas & portofolio']].map(([key,label])=><label key={key} className="text-xs text-slate-400">{label}<input type="number" min="0" max="100" value={guidedScores[key]||''} onChange={e=>setGuidedScores(v=>({...v,[key]:e.target.value}))} className="mt-1 w-full rounded-lg border border-slate-700 bg-[#080e19] p-2 text-sm text-white" placeholder="0–100"/></label>)}</div>
     <label className="mt-3 block text-xs text-slate-400">Alasan penilaian<textarea value={guidedRationale} onChange={e=>setGuidedRationale(e.target.value)} className="mt-1 min-h-20 w-full rounded-lg border border-slate-700 bg-[#080e19] p-2 text-sm text-white" placeholder="Tuliskan alasan dan analisis pendukung skor."/></label>
     <label className="mt-3 block text-xs text-slate-400">URL bukti primer<input value={guidedEvidence} onChange={e=>setGuidedEvidence(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-700 bg-[#080e19] p-2 text-sm text-white" placeholder="URL laporan tahunan / laporan keuangan"/></label>
     <button onClick={()=>{const dimensions=Object.fromEntries(Object.entries(guidedScores).reduce((a,[k,v])=>{a.push([k,{score:v===''?null:Number(v),rationale:guidedRationale,evidenceRefs:guidedEvidence.trim()?[guidedEvidence.trim()]:[]}]);return a},[] as any[]));const payload={analysis:{kode,asOf:new Date().toISOString().slice(0,10),marketPrice:Number(guidedPrice),confidence:guidedConfidence,dimensions,valuationMethods:[],disqualifiers:{asOf:new Date().toISOString().slice(0,10),auditorOpinion:{value:null,evidence:[]},goingConcern:{value:null,evidence:[]},officialFraudFinding:{value:null,evidence:[]},rightsIssues:null,forcedSuspension:{value:null,evidence:[]},debtDefault:{value:null,evidence:[]},dividends:null},reportSections:[]}};setRaw(JSON.stringify(payload,null,2));setShowInput(true)}} className="mt-3 w-full rounded-lg bg-slate-700 px-3 py-2 text-sm font-semibold text-white">Bangun input mesin dari form</button>
     <p className="mt-2 text-[10px] text-slate-500">Form ini menyiapkan data skor. Valuasi dan status disqualifier tetap perlu bukti tersendiri; kolom kosong tidak dianggap lolos.</p>
    </Panel>
    <Panel title="Jalankan analisis" icon={Play}>
     <label className="mb-1 block text-xs text-slate-400">Kode emiten</label><input value={kode} onChange={e=>setKode(e.target.value.toUpperCase())} className="mb-3 w-full rounded-lg border border-slate-700 bg-[#080e19] px-3 py-2 text-sm font-bold"/>
     <div className="rounded-xl border border-slate-800 bg-[#080e19] p-3"><div className="flex items-center justify-between"><span className="text-sm font-semibold">Payload analisis V8.3</span><span className={`text-[10px] ${parsed?'text-emerald-400':'text-rose-400'}`}>{parsed?'JSON VALID':'JSON ERROR'}</span></div><p className="mt-1 text-xs text-slate-500">Data mentah, skor, valuasi, disqualifier, dan bukti sumber.</p><button onClick={()=>setShowInput(!showInput)} className="mt-2 text-xs text-amber-400">{showInput?'Sembunyikan editor':'Buka editor JSON'}</button>{showInput&&<textarea value={raw} onChange={e=>setRaw(e.target.value)} spellCheck={false} className="mt-3 min-h-[340px] w-full rounded-lg border border-slate-700 bg-[#050912] p-3 font-mono text-[11px] leading-5 text-slate-300 outline-none focus:border-amber-500"/>}</div>
     <div className="mt-3 flex flex-wrap gap-2"><button disabled={busy||!parsed} onClick={submit} className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-40"><Play size={15}/>{busy?'Memproses…':'Jalankan & simpan'}</button><button onClick={loadTemplate} className="rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800">Template</button></div>
     <p className="mt-2 text-[10px] leading-4 text-slate-500">Sistem tidak mengarang angka. Kolom kosong/UNKNOWN akan menahan keputusan; template awal bukan hasil riset.</p>
    </Panel>
    <Panel title="Status penyimpanan" icon={Database}><div className="flex items-center justify-between text-sm"><span className="text-slate-400">Histori analisis</span><span className="font-semibold">{history.length} snapshot</span></div><div className="mt-2 flex items-center justify-between text-sm"><span className="text-slate-400">Emiten aktif</span><span className="font-semibold">{kode||'—'}</span></div><button onClick={()=>{setActiveTab('history');loadHistory()}} className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800">Lihat histori <ArrowUpRight size={14}/></button></Panel>
   </div>
  </div>}
  {activeTab==='report'&&<Panel title="Checklist laporan institusional — 23 bagian" icon={FileCheck2}><div className="mb-4 flex items-center justify-between"><p className="text-xs text-slate-500">Status terakhir dari validasi mesin analisis.</p><b className="text-sm text-amber-400">{completedSections}/23 tervalidasi</b></div><div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{SECTIONS.map((s,i)=>{const missing=result?.report.missing.includes(s)??true;return <div key={s} className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/50 p-3"><span className="text-xs text-slate-500">{String(i+1).padStart(2,'0')}</span><span className="min-w-0 flex-1 truncate text-xs text-slate-300">{s.split('_').join(' ')}</span>{missing?<AlertTriangle size={14} className="text-amber-500"/>:<CheckCircle2 size={14} className="text-emerald-400"/>}</div>})}</div></Panel>}
  {activeTab==='history'&&<Panel title="Riwayat snapshot analisis" icon={History}><div className="mb-3 flex items-center justify-between"><p className="text-xs text-slate-500">Snapshot tersimpan di database untuk kode {kode}.</p><button onClick={()=>loadHistory()} className="inline-flex items-center gap-1 text-xs text-amber-400"><RefreshCw size={13}/> Muat ulang</button></div><div className="space-y-2">{history.map((h,i)=><div key={h.id||i} className="grid gap-2 rounded-xl border border-slate-800 bg-slate-900/40 p-3 text-sm sm:grid-cols-[1fr_auto_auto] sm:items-center"><div><div className="font-semibold">{h.as_of||'Tanggal tidak tersedia'}</div><div className="text-xs text-slate-500">{h.status||'—'} • Skor {h.score??'—'}</div></div><span className="text-xs text-slate-400">{h.decision||'—'}</span><span className="text-[10px] text-slate-500">{h.id||''}</span></div>)}{history.length===0&&<div className="rounded-xl border border-dashed border-slate-700 p-8 text-center text-sm text-slate-500">Belum ada snapshot untuk emiten ini.</div>}</div></Panel>}
  <div className="border-t border-slate-800 pt-3 text-[10px] text-slate-600">SQP-ID Institutional V8.3 • Data primer wajib diverifikasi • Bukan rekomendasi investasi otomatis</div>
 </div>;
}

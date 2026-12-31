import { createClient } from "@libsql/client";
import { readFile } from "node:fs/promises";
const client=createClient({url:process.env.TURSO_DATABASE_URL,authToken:process.env.TURSO_AUTH_TOKEN});
const x=JSON.parse(await readFile("data/seed/bbca-fy2024-bank-metrics.json","utf8"));
const args=[x.kode,x.tahun,JSON.stringify(x.metrics),JSON.stringify(x.line_item_map),JSON.stringify(x.sumber_ref),x.basis_laporan,x.status_audit,JSON.stringify(x.validasi),new Date().toISOString()];
try{
 const parent=await client.execute({sql:"SELECT 1 FROM fund_tahunan WHERE kode=? AND tahun=?",args:[x.kode,x.tahun]});
 if(!parent.rows.length)throw new Error("Parent fund_tahunan BBCA 2024 tidak ditemukan; seed dibatalkan.");
 await client.execute({sql:"INSERT INTO fund_bank_metrics_quality (kode,tahun,metrics,line_item_map,sumber_ref,basis_laporan,status_audit,validasi,diperbarui) VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(kode,tahun) DO UPDATE SET metrics=excluded.metrics,line_item_map=excluded.line_item_map,sumber_ref=excluded.sumber_ref,basis_laporan=excluded.basis_laporan,status_audit=excluded.status_audit,validasi=excluded.validasi,diperbarui=excluded.diperbarui",args});
 const verify=await client.execute({sql:"SELECT kode,tahun,basis_laporan,status_audit,metrics,validasi FROM fund_bank_metrics_quality WHERE kode=? AND tahun=?",args:[x.kode,x.tahun]});
 const row=verify.rows[0];
 console.log(JSON.stringify({seed:"SAVED",kode:row.kode,tahun:row.tahun,basis:row.basis_laporan,audit:row.status_audit,metrics:JSON.parse(row.metrics),validation:JSON.parse(row.validasi)},null,2));
}finally{client.close()}

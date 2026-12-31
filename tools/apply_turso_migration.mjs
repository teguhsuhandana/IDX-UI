import { createClient } from "@libsql/client";
import { readFile } from "node:fs/promises";

const url = process.env.TURSO_DATABASE_URL;
const authToken = process.env.TURSO_AUTH_TOKEN;
if (!url || !authToken) throw new Error("TURSO_DATABASE_URL / TURSO_AUTH_TOKEN belum tersedia.");
const client = createClient({ url, authToken });
const source = await readFile("migrations/20261231_fundamental_data_quality.sql", "utf8");
const withoutComments = source.replace(/^\s*--.*$/gm, "");
const statements = withoutComments.split(";").map(s => s.trim()).filter(Boolean);
try {
  for (const sql of statements) await client.execute(sql);
  const names = ["fund_tahunan_quality","fund_dividen_quality","fund_bank_metrics_quality","sqp_v83_analysis_history"];
  const tables = {};
  for (const name of names) {
    const exists = await client.execute({sql:"SELECT name FROM sqlite_master WHERE type='table' AND name=?",args:[name]});
    if (!exists.rows.length) throw new Error("Tabel belum terbentuk: "+name);
    const fk = await client.execute('PRAGMA foreign_key_list("'+name+'")');
    tables[name] = {exists:true,foreignKeys:fk.rows.map(x=>({table:x.table,from:x.from,to:x.to}))};
  }
  console.log(JSON.stringify({migration:"APPLIED_AND_VERIFIED",statements:statements.length,tables},null,2));
} finally { client.close(); }

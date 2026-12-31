"""Read-only inspection of live Turso schema required by the SQP-ID lineage migration."""
import json
import os
import sys
import libsql_client

url=os.environ["TURSO_DATABASE_URL"].replace("libsql://","https://")
token=os.environ["TURSO_AUTH_TOKEN"]
client=libsql_client.create_client_sync(url=url,auth_token=token)

def rows(sql,args=None):
    return client.execute(sql,args or []).rows

def inspect_table(name):
    exists=rows("SELECT name FROM sqlite_master WHERE type='table' AND name=?",[name])
    if not exists:
        return {"exists":False,"columns":[],"primary_key":[],"unique_indexes":[],"foreign_keys":[]}
    columns=rows(f'PRAGMA table_info("{name}")')
    indexes=rows(f'PRAGMA index_list("{name}")')
    unique=[]
    for idx in indexes:
        if int(idx["unique"]):
            info=rows(f'PRAGMA index_info("{idx["name"]}")')
            unique.append({"name":idx["name"],"columns":[x["name"] for x in info]})
    fks=rows(f'PRAGMA foreign_key_list("{name}")')
    return {
        "exists":True,
        "columns":[{"name":x["name"],"type":x["type"],"notnull":bool(x["notnull"]),"pk":int(x["pk"])} for x in columns],
        "primary_key":[x["name"] for x in sorted(columns,key=lambda x:int(x["pk"])) if int(x["pk"])>0],
        "unique_indexes":unique,
        "foreign_keys":[{"table":x["table"],"from":x["from"],"to":x["to"]} for x in fks]
    }

names=["fund_tahunan","fund_dividen","fund_tahunan_quality","fund_dividen_quality","fund_bank_metrics_quality","sqp_v83_analysis_history"]
result={name:inspect_table(name) for name in names}
required={
 "fund_tahunan":["kode","tahun"],
 "fund_dividen":["kode","tanggal"],
}
checks={}
for table,cols in required.items():
    meta=result[table]
    unique=[meta["primary_key"]]+[x["columns"] for x in meta["unique_indexes"]]
    checks[f"{table}_composite_unique"]=cols in unique
checks["annual_quality_parent_exists"]=result["fund_tahunan_quality"]["exists"]
checks["dividend_quality_parent_exists"]=result["fund_dividen_quality"]["exists"]
checks["bank_quality_parent_exists"]=result["fund_bank_metrics_quality"]["exists"]
checks["history_table_exists"]=result["sqp_v83_analysis_history"]["exists"]
checks["quality_tables_exist"]=all(result[n]["exists"] for n in ["fund_tahunan_quality","fund_dividen_quality","fund_bank_metrics_quality"])
checks["quality_foreign_keys_match"]=all(any(x["table"]==parent and x["from"]==col and x["to"]==col for x in result[child]["foreign_keys"]) for child,parent,col in [("fund_tahunan_quality","fund_tahunan","kode"),("fund_tahunan_quality","fund_tahunan","tahun"),("fund_dividen_quality","fund_dividen","kode"),("fund_dividen_quality","fund_dividen","tanggal"),("fund_bank_metrics_quality","fund_tahunan","kode"),("fund_bank_metrics_quality","fund_tahunan","tahun")])
coverage={}
for table,query,fields in [
 ("stock_screener","SELECT COUNT(*) AS rows FROM stock_screener",["rows"]),
 ("fund_tahunan","SELECT COUNT(*) AS rows, COUNT(DISTINCT kode) AS issuers, MIN(tahun) AS first_year, MAX(tahun) AS last_year FROM fund_tahunan",["rows","issuers","first_year","last_year"]),
 ("fund_dividen","SELECT COUNT(*) AS rows, COUNT(DISTINCT kode) AS issuers, MIN(tanggal) AS first_date, MAX(tanggal) AS last_date FROM fund_dividen",["rows","issuers","first_date","last_date"])
]:
    try:
        result_rows=rows(query)
        coverage[table]=dict(zip(fields,list(result_rows[0]))) if result_rows else {}
    except Exception as exc:
        coverage[table]={"query_error":type(exc).__name__}
try:
    x=rows("SELECT COUNT(*), COUNT(DISTINCT kode) FROM fund_bank_metrics_quality")
    coverage["fund_bank_metrics_quality"]={"rows":x[0][0],"issuers":x[0][1]}
    x=rows("SELECT status_audit,basis_laporan,metrics,validasi FROM fund_bank_metrics_quality WHERE kode='BBCA' AND tahun=2024")
    if x:
        coverage["bbca_fy2024_bank_metrics"]={"present":True,"status_audit":x[0][0],"basis_laporan":x[0][1],"metrics":json.loads(x[0][2]),"validasi":json.loads(x[0][3])}
    else:
        coverage["bbca_fy2024_bank_metrics"]={"present":False}
except Exception as exc:
    coverage["fund_bank_metrics_quality"]={"query_error":type(exc).__name__}

source_distribution=[]
try:
    source_distribution=[dict(zip(["source","rows","issuers"],list(x))) for x in rows("SELECT COALESCE(sumber,'UNKNOWN') AS source, COUNT(*) AS rows, COUNT(DISTINCT kode) AS issuers FROM fund_tahunan GROUP BY sumber ORDER BY COUNT(*) DESC")]
except Exception as exc:
    source_distribution=[{"query_error":type(exc).__name__}]
annual_year_counts=[]
four_year_coverage={}
try:
    annual_year_counts=[dict(zip(["year","rows","issuers"],list(x))) for x in rows("SELECT tahun, COUNT(*) AS rows, COUNT(DISTINCT kode) AS issuers FROM fund_tahunan GROUP BY tahun ORDER BY tahun")]
    x=rows("SELECT COUNT(*) FROM (SELECT kode FROM fund_tahunan WHERE tahun BETWEEN 2022 AND 2025 GROUP BY kode HAVING COUNT(DISTINCT tahun)=4)")
    four_year_coverage={"window":"2022-2025","issuers_with_all_four_years":x[0][0]}
except Exception as exc:
    four_year_coverage={"query_error":type(exc).__name__}

print(json.dumps({"tables":result,"checks":checks,"coverage":coverage ,"annual_source_distribution":source_distribution,"annual_year_counts":annual_year_counts,"four_year_coverage":four_year_coverage},indent=2,ensure_ascii=False))
client.close()
if not all(checks[k] for k in ["fund_tahunan_composite_unique","fund_dividen_composite_unique","quality_tables_exist","history_table_exists","quality_foreign_keys_match"]):
    sys.exit(2)

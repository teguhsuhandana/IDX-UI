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
print(json.dumps({"tables":result,"checks":checks},indent=2,ensure_ascii=False))
client.close()
if not all(checks[k] for k in ["fund_tahunan_composite_unique","fund_dividen_composite_unique"]):
    sys.exit(2)

"""Apply only the additive SQP-ID quality/history migration to Turso."""
import os, re, sys, json
import libsql_client

url=os.environ["TURSO_DATABASE_URL"].replace("libsql://","https://")
token=os.environ["TURSO_AUTH_TOKEN"]
client=libsql_client.create_client_sync(url=url,auth_token=token)
sql=open("migrations/20261231_fundamental_data_quality.sql",encoding="utf-8").read()
statements=[x.strip() for x in sql.split(";") if x.strip() and not x.strip().startswith("--")]
# Preserve SQL after comment blocks by stripping comments per statement.
clean=[]
for stmt in statements:
    stmt=re.sub(r"(?m)^\s*--.*$","",stmt).strip()
    if stmt: clean.append(stmt)
try:
    for stmt in clean:
        client.execute(stmt)
    names=["fund_tahunan_quality","fund_dividen_quality","fund_bank_metrics_quality","sqp_v83_analysis_history"]
    result={}
    for name in names:
        exists=client.execute("SELECT name FROM sqlite_master WHERE type='table' AND name=?",[name]).rows
        if not exists: raise RuntimeError("Table not created: "+name)
        fks=client.execute(f'PRAGMA foreign_key_list("{name}")').rows
        result[name]={"exists":True,"foreign_keys":[{"table":x["table"],"from":x["from"],"to":x["to"]} for x in fks]}
    print(json.dumps({"migration":"applied","statements":len(clean),"tables":result,"verified_at":"live Turso"},indent=2))
finally:
    client.close()

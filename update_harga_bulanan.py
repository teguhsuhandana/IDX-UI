"""
Ambil harga penutupan bulanan (belum disesuaikan dividen, sudah split-adjusted) dari Yahoo Finance.
Dipakai untuk simulasi DRIP. Sumber sekunder (UNVERIFIED). Jalankan lewat GitHub Actions.
"""
import os, csv, time
import yfinance as yf
import libsql_client

client = libsql_client.create_client_sync(
    url=os.environ["TURSO_DATABASE_URL"].replace("libsql://", "https://"),
    auth_token=os.environ["TURSO_AUTH_TOKEN"])
SEED = os.path.join(os.path.dirname(os.path.abspath(__file__)), "seed", "emiten_idx.csv")

client.execute("""
CREATE TABLE IF NOT EXISTS harga_bulanan (
  kode TEXT NOT NULL, bulan TEXT NOT NULL, close REAL,
  PRIMARY KEY (kode, bulan))""")

def simpan(kode, baris):
    # Sisipkan per potongan 200 baris agar tidak terlalu banyak permintaan ke Turso
    for i in range(0, len(baris), 200):
        potongan = baris[i:i + 200]
        ph = ",".join(["(?,?,?)"] * len(potongan))
        args = []
        for b in potongan:
            args += [kode, b[0], b[1]]
        client.execute(
            f"INSERT INTO harga_bulanan (kode, bulan, close) VALUES {ph} "
            "ON CONFLICT(kode, bulan) DO UPDATE SET close=excluded.close", args)

def proses(kode):
    df = yf.Ticker(f"{kode}.JK").history(period="max", interval="1mo", auto_adjust=False)
    if df is None or df.empty:
        raise ValueError("riwayat kosong")
    baris = []
    for idx, row in df.iterrows():
        close = float(row["Close"])
        if close > 0 and close == close:  # buang NaN dan nol
            baris.append((idx.strftime("%Y-%m"), close))
    simpan(kode, baris)
    return len(baris)

def main():
    with open(SEED, newline="", encoding="utf-8") as f:
        kodes = [r["code"] for r in csv.DictReader(f)]
    ok = skip = 0
    for kode in kodes:
        try:
            n = proses(kode)
            ok += 1
            print(f"[OK] {kode} | bulan {n}")
        except Exception as e:
            skip += 1
            print(f"[SKIP] {kode}: {str(e)[:120]}")
        time.sleep(1.0)
    print(f"Selesai. OK={ok} SKIP={skip}")
    client.close()

if __name__ == "__main__":
    main()

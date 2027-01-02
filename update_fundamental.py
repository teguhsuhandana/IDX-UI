"""
Ambil data laporan tahunan dan riwayat dividen dari Yahoo Finance (sumber sekunder, UNVERIFIED).
Nilai yang tidak ditemukan disimpan sebagai NULL. Tidak ada angka yang diisi dari perkiraan (P5).
Jalankan lewat GitHub Actions (update_fundamental.yml).
"""
import os
import csv
import time
import datetime
import math
import yfinance as yf
import libsql_client

TURSO_URL = os.environ["TURSO_DATABASE_URL"].replace("libsql://", "https://")
TURSO_TOKEN = os.environ["TURSO_AUTH_TOKEN"]
client = libsql_client.create_client_sync(url=TURSO_URL, auth_token=TURSO_TOKEN)

SEED = os.path.join(os.path.dirname(os.path.abspath(__file__)), "seed", "emiten_idx.csv")

# Kandidat nama baris di Yahoo (nama berbeda antar emiten/versi). Pilih yang pertama ditemukan.
BARIS = {
    "pendapatan": ["Total Revenue", "Operating Revenue"],
    "laba_bersih": ["Net Income Common Stockholders", "Net Income"],
    "ebit": ["EBIT", "Operating Income"],
    "dna": ["Reconciled Depreciation", "Depreciation And Amortization In Income Statement"],
    "ebitda": ["EBITDA", "Normalized EBITDA"],
    "cfo": ["Operating Cash Flow", "Cash Flow From Continuing Operating Activities"],
    "capex": ["Capital Expenditure"],
    "ekuitas": ["Stockholders Equity", "Common Stock Equity"],
    "utang": ["Total Debt"],
    "kas": ["Cash And Cash Equivalents", "Cash Cash Equivalents And Short Term Investments"],
    "saham": ["Ordinary Shares Number", "Share Issued"],
}

client.execute("""
CREATE TABLE IF NOT EXISTS fund_tahunan (
  kode TEXT NOT NULL, tahun INTEGER NOT NULL,
  pendapatan REAL, laba_bersih REAL, ebit REAL, dna REAL, ebitda REAL,
  cfo REAL, capex REAL, ekuitas REAL, utang REAL, kas REAL, saham REAL,
  sumber TEXT, diambil TEXT,
  PRIMARY KEY (kode, tahun)
)""")
client.execute("""
CREATE TABLE IF NOT EXISTS fund_dividen (
  kode TEXT NOT NULL, tanggal TEXT NOT NULL, jumlah REAL,
  sumber TEXT, diambil TEXT,
  PRIMARY KEY (kode, tanggal)
)""")


def optional_finite_float(value):
    """Konversi angka sumber menjadi float finite; data kosong/invalid menjadi None."""
    try:
        number = float(value)
        return number if math.isfinite(number) else None
    except (TypeError, ValueError, OverflowError):
        return None


def has_usable_fundamental_data(values):
    """True hanya bila setidaknya satu metrik laporan benar-benar tersedia."""
    return any(value is not None for value in values.values())


def ambil(df, kandidat, kolom):
    """Nilai baris pertama yang ditemukan pada kolom tahun kolom. None bila tidak ada.
    Kolom tahun yang tidak ada di laporan ini (neraca/arus kas bisa beda tahun) dikosongkan, bukan membatalkan emiten."""
    if df is None or df.empty or kolom not in df.columns:
        return None
    for nama in kandidat:
        if nama in df.index:
            v = df.loc[nama, kolom]
            return optional_finite_float(v)
    return None


def proses(kode):
    tk = yf.Ticker(f"{kode}.JK")
    inc, bal, cf = tk.financials, tk.balance_sheet, tk.cashflow
    diambil = datetime.datetime.utcnow().isoformat(timespec="seconds")
    if inc is None or inc.empty:
        raise ValueError("laporan laba rugi kosong")

    tahun_ditulis = 0
    for kol in inc.columns:
        tahun = int(getattr(kol, "year", str(kol)[:4]))
        nilai = {
            "pendapatan": ambil(inc, BARIS["pendapatan"], kol),
            "laba_bersih": ambil(inc, BARIS["laba_bersih"], kol),
            "ebit": ambil(inc, BARIS["ebit"], kol),
            "dna": ambil(inc, BARIS["dna"], kol),
            "ebitda": ambil(inc, BARIS["ebitda"], kol),
            "cfo": ambil(cf, BARIS["cfo"], kol),
            "capex": ambil(cf, BARIS["capex"], kol),
            "ekuitas": ambil(bal, BARIS["ekuitas"], kol),
            "utang": ambil(bal, BARIS["utang"], kol),
            "kas": ambil(bal, BARIS["kas"], kol),
            "saham": ambil(bal, BARIS["saham"], kol),
        }
        if not has_usable_fundamental_data(nilai):
            print(f"[WARN] {kode} {tahun}: tidak ada metrik fundamental yang cocok dengan baris Yahoo; baris dilewati")
            continue
        client.execute(
            "INSERT INTO fund_tahunan (kode, tahun, pendapatan, laba_bersih, ebit, dna, ebitda, cfo, capex, ekuitas, utang, kas, saham, sumber, diambil) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'yfinance', ?) "
            "ON CONFLICT(kode, tahun) DO UPDATE SET "
            "pendapatan=COALESCE(excluded.pendapatan, fund_tahunan.pendapatan), "
            "laba_bersih=COALESCE(excluded.laba_bersih, fund_tahunan.laba_bersih), "
            "ebit=COALESCE(excluded.ebit, fund_tahunan.ebit), "
            "dna=COALESCE(excluded.dna, fund_tahunan.dna), "
            "ebitda=COALESCE(excluded.ebitda, fund_tahunan.ebitda), "
            "cfo=COALESCE(excluded.cfo, fund_tahunan.cfo), "
            "capex=COALESCE(excluded.capex, fund_tahunan.capex), "
            "ekuitas=COALESCE(excluded.ekuitas, fund_tahunan.ekuitas), "
            "utang=COALESCE(excluded.utang, fund_tahunan.utang), "
            "kas=COALESCE(excluded.kas, fund_tahunan.kas), "
            "saham=COALESCE(excluded.saham, fund_tahunan.saham), diambil=excluded.diambil",
            [kode, tahun, nilai["pendapatan"], nilai["laba_bersih"], nilai["ebit"], nilai["dna"], nilai["ebitda"],
             nilai["cfo"], nilai["capex"], nilai["ekuitas"], nilai["utang"], nilai["kas"], nilai["saham"], diambil],
        )
        tahun_ditulis += 1

    if tahun_ditulis == 0:
        raise ValueError("tidak ada tahun dengan metrik fundamental yang berhasil dipetakan")

    try:
        dv = tk.dividends
        if dv is not None and not dv.empty:
            for tgl, jml in dv.items():
                jumlah = optional_finite_float(jml)
                if jumlah is None or jumlah <= 0:
                    print(f"[WARN] {kode} {tgl}: nilai dividen kosong/invalid, baris dilewati")
                    continue
                client.execute(
                    "INSERT INTO fund_dividen (kode, tanggal, jumlah, sumber, diambil) VALUES (?, ?, ?, 'yfinance', ?) "
                    "ON CONFLICT(kode, tanggal) DO UPDATE SET "
                    "jumlah=COALESCE(excluded.jumlah, fund_dividen.jumlah), diambil=excluded.diambil",
                    [kode, tgl.strftime("%Y-%m-%d"), jumlah, diambil],
                )
    except Exception as e:
        print(f"[WARN] {kode} dividen: {e}")
    return tahun_ditulis


def main():
    with open(SEED, newline="", encoding="utf-8") as f:
        kodes = [r["code"] for r in csv.DictReader(f)]
    if not kodes:
        raise SystemExit("Updater fundamental gagal: daftar emiten kosong.")
    ok = skip = 0
    try:
        for kode in kodes:
            try:
                n = proses(kode)
                ok += 1
                print(f"[OK] {kode} | tahun {n}")
            except Exception as e:
                skip += 1
                print(f"[SKIP] {kode}: {str(e)[:120]}")
            time.sleep(1.0)  # jeda agar tidak membebani sumber
        print(f"REKAP FUNDAMENTAL: TOTAL={len(kodes)} OK={ok} SKIP={skip}")
        if ok == 0:
            raise SystemExit("Updater fundamental gagal: tidak ada emiten berhasil diproses.")
    finally:
        client.close()


if __name__ == "__main__":
    main()

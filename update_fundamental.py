"""
Ambil fundamental tahunan dan dividen dari Yahoo Finance (sumber sekunder, UNVERIFIED).
Metadata yang tidak dibuktikan provider ditandai UNKNOWN; tidak ada angka/unit/basis yang ditebak.
Tabel lineage harus dibuat lebih dahulu lewat migration 20261231_fundamental_data_quality.sql.
"""
import os
import csv
import time
import datetime
import math
import json
import yfinance as yf
import libsql_client

TURSO_URL = os.environ["TURSO_DATABASE_URL"].replace("libsql://", "https://")
TURSO_TOKEN = os.environ["TURSO_AUTH_TOKEN"]
client = libsql_client.create_client_sync(url=TURSO_URL, auth_token=TURSO_TOKEN)
SEED = os.path.join(os.path.dirname(os.path.abspath(__file__)), "seed", "emiten_idx.csv")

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


def ambil_detail(df, kandidat, kolom):
    """Return (finite value, exact provider row label). Never converts invalid data to zero."""
    if df is None or df.empty or kolom not in df.columns:
        return None, None
    for nama in kandidat:
        if nama in df.index:
            try:
                value = float(df.loc[nama, kolom])
            except (TypeError, ValueError, OverflowError):
                return None, nama
            return (value if math.isfinite(value) else None), nama
    return None, None


def tanggal_periode(kolom):
    try:
        return kolom.date().isoformat()
    except AttributeError:
        try:
            return datetime.datetime.fromisoformat(str(kolom)[:10]).date().isoformat()
        except ValueError:
            return None


def cek_tabel_lineage():
    required = {"fund_tahunan_quality", "fund_dividen_quality"}
    rows = client.execute(
        "SELECT name FROM sqlite_master WHERE type='table' AND name IN (?, ?)",
        ["fund_tahunan_quality", "fund_dividen_quality"],
    ).rows
    found = {str(row["name"]) for row in rows}
    missing = sorted(required - found)
    if missing:
        raise RuntimeError(
            "Migration lineage belum diterapkan; tabel tidak ada: "
            + ", ".join(missing)
            + ". Import dibatalkan sebelum mengambil data."
        )


def proses(kode):
    tk = yf.Ticker(f"{kode}.JK")
    inc, bal, cf = tk.financials, tk.balance_sheet, tk.cashflow
    diambil = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds")
    if inc is None or inc.empty:
        raise ValueError("laporan laba rugi kosong")

    tahun_ditulis = 0
    for kol in inc.columns:
        periode = tanggal_periode(kol)
        if not periode:
            print(f"[WARN] {kode}: tanggal periode tidak terbaca: {kol}")
            continue
        tahun = int(periode[:4])
        detail = {
            "pendapatan": ambil_detail(inc, BARIS["pendapatan"], kol),
            "laba_bersih": ambil_detail(inc, BARIS["laba_bersih"], kol),
            "ebit": ambil_detail(inc, BARIS["ebit"], kol),
            "dna": ambil_detail(inc, BARIS["dna"], kol),
            "ebitda": ambil_detail(inc, BARIS["ebitda"], kol),
            "cfo": ambil_detail(cf, BARIS["cfo"], kol),
            "capex": ambil_detail(cf, BARIS["capex"], kol),
            "ekuitas": ambil_detail(bal, BARIS["ekuitas"], kol),
            "utang": ambil_detail(bal, BARIS["utang"], kol),
            "kas": ambil_detail(bal, BARIS["kas"], kol),
            "saham": ambil_detail(bal, BARIS["saham"], kol),
        }
        values = {key: pair[0] for key, pair in detail.items()}
        labels = {key: pair[1] for key, pair in detail.items()}
        validation = {
            key: ("OK" if values[key] is not None and labels[key] else
                  "INVALID_NUMBER" if labels[key] else "MISSING_SOURCE")
            for key in detail
        }

        client.execute(
            "INSERT INTO fund_tahunan (kode, tahun, pendapatan, laba_bersih, ebit, dna, ebitda, cfo, capex, ekuitas, utang, kas, saham, sumber, diambil) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'yfinance', ?) "
            "ON CONFLICT(kode, tahun) DO UPDATE SET "
            "pendapatan=COALESCE(excluded.pendapatan, fund_tahunan.pendapatan), "
            "laba_bersih=COALESCE(excluded.laba_bersih, fund_tahunan.laba_bersih), "
            "ebit=COALESCE(excluded.ebit, fund_tahunan.ebit), dna=COALESCE(excluded.dna, fund_tahunan.dna), "
            "ebitda=COALESCE(excluded.ebitda, fund_tahunan.ebitda), cfo=COALESCE(excluded.cfo, fund_tahunan.cfo), "
            "capex=COALESCE(excluded.capex, fund_tahunan.capex), ekuitas=COALESCE(excluded.ekuitas, fund_tahunan.ekuitas), "
            "utang=COALESCE(excluded.utang, fund_tahunan.utang), kas=COALESCE(excluded.kas, fund_tahunan.kas), "
            "saham=COALESCE(excluded.saham, fund_tahunan.saham), diambil=excluded.diambil",
            [kode, tahun, values["pendapatan"], values["laba_bersih"], values["ebit"], values["dna"], values["ebitda"],
             values["cfo"], values["capex"], values["ekuitas"], values["utang"], values["kas"], values["saham"], diambil],
        )
        client.execute(
            "INSERT INTO fund_tahunan_quality "
            "(kode, tahun, periode_akhir, mata_uang, skala, basis_laporan, status_audit, sumber_ref, line_item_map, validasi, diperbarui) "
            "VALUES (?, ?, ?, NULL, NULL, 'TIDAK_DIKETAHUI', 'UNKNOWN', ?, ?, ?, ?) "
            "ON CONFLICT(kode, tahun) DO UPDATE SET "
            "periode_akhir=excluded.periode_akhir, sumber_ref=excluded.sumber_ref, "
            "line_item_map=excluded.line_item_map, validasi=excluded.validasi, diperbarui=excluded.diperbarui",
            [kode, tahun, periode, f"yfinance:{kode}:{periode}",
             json.dumps(labels, ensure_ascii=False), json.dumps(validation, ensure_ascii=False), diambil],
        )
        tahun_ditulis += 1

    try:
        dv = tk.dividends
        if dv is not None and not dv.empty:
            for tgl, jml in dv.items():
                jumlah = float(jml)
                if not math.isfinite(jumlah) or jumlah <= 0:
                    continue
                tanggal = tgl.strftime("%Y-%m-%d")
                ref = f"yfinance:{kode}:dividend:{tanggal}"
                client.execute(
                    "INSERT INTO fund_dividen (kode, tanggal, jumlah, sumber, diambil) VALUES (?, ?, ?, 'yfinance', ?) "
                    "ON CONFLICT(kode, tanggal) DO UPDATE SET jumlah=excluded.jumlah, diambil=excluded.diambil",
                    [kode, tanggal, jumlah, diambil],
                )
                client.execute(
                    "INSERT INTO fund_dividen_quality "
                    "(kode, tanggal, adjustment_basis, corporate_action_ref, sumber_ref, validasi, diperbarui) "
                    "VALUES (?, ?, 'UNKNOWN', NULL, ?, '{\"jumlah\":\"OK\"}', ?) "
                    "ON CONFLICT(kode, tanggal) DO UPDATE SET "
                    "sumber_ref=excluded.sumber_ref, validasi=excluded.validasi, diperbarui=excluded.diperbarui",
                    [kode, tanggal, ref, diambil],
                )
    except Exception as e:
        print(f"[WARN] {kode} dividen: {e}")
    return tahun_ditulis


def main():
    cek_tabel_lineage()
    with open(SEED, newline="", encoding="utf-8") as f:
        kodes = [r["code"] for r in csv.DictReader(f)]
    ok = skip = 0
    for kode in kodes:
        try:
            n = proses(kode)
            ok += 1
            print(f"[OK] {kode} | tahun {n}")
        except Exception as e:
            skip += 1
            print(f"[SKIP] {kode}: {str(e)[:160]}")
        time.sleep(1.0)
    print(f"Selesai. OK={ok} SKIP={skip}")
    client.close()


if __name__ == "__main__":
    main()

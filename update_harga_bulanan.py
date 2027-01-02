"""
Harga penutupan bulanan dari Yahoo Finance (sekunder, belum diverifikasi), untuk simulasi DRIP.
- Diunduh per batch dengan yf.download (lebih cepat). Batch yang gagal dicoba satu per satu.
- Setiap emiten dicatat statusnya di tabel emiten_status: ok, tanpa_data, gagal_sementara, gagal_lain.
- Emiten 'tanpa_data' BELUM tentu delisted. Penandaan delisted dilakukan manual setelah dicek.
"""
import os, csv, time, math
import pandas as pd
import yfinance as yf
import libsql_client

UKURAN_BATCH = 40
JEDA_BATCH_DETIK = 2.0
SEED = os.path.join(os.path.dirname(os.path.abspath(__file__)), "seed", "emiten_idx.csv")

client = None  # diisi oleh mulai(); tidak ada koneksi saat modul diimpor (aman untuk tes)


def mulai():
    """Buka koneksi Turso dan pastikan tabel ada. Dipanggil dari main()."""
    global client
    client = libsql_client.create_client_sync(
        url=os.environ["TURSO_DATABASE_URL"].replace("libsql://", "https://"),
        auth_token=os.environ["TURSO_AUTH_TOKEN"])
    client.execute("""
CREATE TABLE IF NOT EXISTS harga_bulanan (
  kode TEXT NOT NULL, bulan TEXT NOT NULL, close REAL,
  PRIMARY KEY (kode, bulan))""")
    client.execute("""
CREATE TABLE IF NOT EXISTS emiten_status (
  kode TEXT PRIMARY KEY, status TEXT NOT NULL, alasan TEXT, diperbarui TEXT)""")


def optional_finite_float(value):
    """Nilai harga harus finite dan positif; data rusak tidak boleh masuk DB."""
    try:
        number = float(value)
        return number if math.isfinite(number) and number > 0 else None
    except (TypeError, ValueError, OverflowError):
        return None


def klasifikasi(pesan: str) -> str:
    """Kelompokkan alasan kegagalan. Bukan keputusan delisted."""
    e = pesan.lower()
    if "possibly delisted" in e or "no data found" in e or "not found" in e or "404" in e or "riwayat kosong" in e:
        return "tanpa_data"
    if "429" in e or "too many" in e or "timed out" in e or "timeout" in e or "connection" in e:
        return "gagal_sementara"
    return "gagal_lain"


def baris_dari_df(df, ticker, bertingkat):
    """Ambil (bulan, close) untuk satu ticker dari hasil yf.download. Melempar error bila kosong."""
    sub = df[ticker] if bertingkat else df
    if "Close" not in sub.columns:
        raise ValueError("riwayat kosong")
    close = sub["Close"].dropna()
    baris = []
    for idx, value in close.items():
        harga = optional_finite_float(value)
        if harga is not None:
            baris.append((idx.strftime("%Y-%m"), harga))
    if not baris:
        raise ValueError("riwayat kosong")
    return baris


def simpan(kode, baris):
    for i in range(0, len(baris), 200):
        potongan = baris[i:i + 200]
        ph = ",".join(["(?,?,?)"] * len(potongan))
        args = []
        for bulan, close in potongan:
            args += [kode, bulan, close]
        client.execute(
            f"INSERT INTO harga_bulanan (kode, bulan, close) VALUES {ph} "
            "ON CONFLICT(kode, bulan) DO UPDATE SET close=excluded.close", args)


def catat_status(kode, status, alasan=""):
    client.execute(
        "INSERT INTO emiten_status (kode, status, alasan, diperbarui) VALUES (?, ?, ?, datetime('now')) "
        "ON CONFLICT(kode) DO UPDATE SET status=excluded.status, alasan=excluded.alasan, diperbarui=excluded.diperbarui",
        [kode, status, alasan[:200]])


def proses_satu(kode):
    """Cadangan untuk emiten yang gagal dalam batch."""
    df = yf.Ticker(f"{kode}.JK").history(period="max", interval="1mo", auto_adjust=False)
    if df is None or df.empty:
        raise ValueError("riwayat kosong")
    baris = []
    for idx, value in df["Close"].dropna().items():
        harga = optional_finite_float(value)
        if harga is not None:
            baris.append((idx.strftime("%Y-%m"), harga))
    if not baris:
        raise ValueError("riwayat kosong")
    return baris


def proses_batch(kodes):
    stats = {"ok": 0, "skip": 0}
    tickers = [f"{k}.JK" for k in kodes]
    try:
        df = yf.download(tickers, period="max", interval="1mo", auto_adjust=False,
                         group_by="ticker", threads=True, progress=False)
    except Exception as e:
        print(f"[BATCH GAGAL] {len(kodes)} emiten: {str(e)[:120]}. Dicoba satu per satu.")
        for k in kodes:
            if await_satu(k):
                stats["ok"] += 1
            else:
                stats["skip"] += 1
        return stats
    bertingkat = isinstance(df.columns, pd.MultiIndex)
    for k in kodes:
        t = f"{k}.JK"
        try:
            baris = baris_dari_df(df, t, bertingkat)
            simpan(k, baris)
            catat_status(k, "ok")
            stats["ok"] += 1
            print(f"[OK] {k} | bulan {len(baris)}")
        except Exception as e:
            status = klasifikasi(str(e))
            catat_status(k, status, str(e))
            stats["skip"] += 1
            print(f"[{status.upper()}] {k}: {str(e)[:120]}")
    return stats


def await_satu(kode):
    try:
        baris = proses_satu(kode)
        simpan(kode, baris)
        catat_status(kode, "ok")
        print(f"[OK] {kode} | bulan {len(baris)} (satu per satu)")
        return True
    except Exception as e:
        status = klasifikasi(str(e))
        catat_status(kode, status, str(e))
        print(f"[{status.upper()}] {kode}: {str(e)[:120]}")
        return False


def main():
    mulai()
    with open(SEED, newline="", encoding="utf-8") as f:
        kodes = [r["code"] for r in csv.DictReader(f)]
    if not kodes:
        raise SystemExit("Updater harga bulanan gagal: daftar emiten kosong.")
    total = {"ok": 0, "skip": 0}
    try:
        for i in range(0, len(kodes), UKURAN_BATCH):
            batch_stats = proses_batch(kodes[i:i + UKURAN_BATCH])
            total["ok"] += batch_stats["ok"]
            total["skip"] += batch_stats["skip"]
            time.sleep(JEDA_BATCH_DETIK)
        rekap = client.execute("SELECT status, COUNT(*) FROM emiten_status GROUP BY status").rows
        print("Rekap status database:", {str(r[0]): int(r[1]) for r in rekap})
        print(f"REKAP HARGA BULANAN: TOTAL={len(kodes)} OK={total['ok']} SKIP={total['skip']}")
        if total["ok"] == 0:
            raise SystemExit("Updater harga bulanan gagal: tidak ada emiten berhasil diperbarui.")
    finally:
        client.close()


if __name__ == "__main__":
    main()

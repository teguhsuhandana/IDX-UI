"""
Bandingkan data Yahoo di aplikasi dengan laporan resmi BEI (XBRL).
Pemakaian:  python3 verifikasi_xbrl.py xbrl_ringkasan.csv
Butuh internet (mengambil data dari API aplikasi). Tanpa instalasi tambahan.
Laporan dalam USD (mis. ADRO) dibandingkan lewat rasio laba/ekuitas, karena kurs tidak diketahui di sini.
"""
import csv, json, sys, urllib.request

API = "https://idx-ui-one.vercel.app/api/fundamental?code="
TOL = 0.05  # 5%


def ambil_yahoo(kode):
    with urllib.request.urlopen(API + kode, timeout=30) as r:
        return json.loads(r.read().decode("utf-8"))["tahunan"]


def cek(a, b):
    """Selisih relatif a terhadap b. None bila salah satu kosong."""
    if a in (None, "") or b in (None, "") or float(b) == 0:
        return None
    return abs(float(a) - float(b)) / abs(float(b))


def bandingkan(yahoo_rows, xbrl, tahun):
    y = next((r for r in yahoo_rows if r["tahun"] == tahun), None)
    if y is None:
        return {"status": "tidak ada data Yahoo untuk tahun ini"}
    laba_y, eq_y = y.get("laba_bersih"), y.get("ekuitas")
    laba_x, eq_x = float(xbrl["laba_induk"]), float(xbrl["ekuitas_induk"])
    if xbrl["mata_uang"] == "USD":
        ry = (laba_y / eq_y) if laba_y and eq_y else None
        rx = laba_x / eq_x
        sel = cek(ry, rx) if ry is not None else None
        return {"mode": "rasio laba/ekuitas (USD)", "yahoo": round(ry * 100, 2) if ry else None,
                "bei": round(rx * 100, 2), "selisih_%": round(sel * 100, 2) if sel is not None else None,
                "status": ("cocok" if sel is not None and sel <= TOL else "beda" if sel is not None else "tidak ada data")}
    sl, se = cek(laba_y, laba_x), cek(eq_y, eq_x)
    status_l = "cocok" if sl is not None and sl <= TOL else "beda" if sl is not None else "tidak ada data"
    status_e = "cocok" if se is not None and se <= TOL else "beda" if se is not None else "tidak ada data"
    return {"mode": "nilai (IDR)", "laba_yahoo": laba_y, "laba_bei": laba_x,
            "laba_selisih_%": round(sl * 100, 2) if sl is not None else None, "laba_status": status_l,
            "ekuitas_yahoo": eq_y, "ekuitas_bei": eq_x,
            "ekuitas_selisih_%": round(se * 100, 2) if se is not None else None, "ekuitas_status": status_e}


def main():
    if len(sys.argv) < 2:
        print(__doc__); return
    xbrl_rows = list(csv.DictReader(open(sys.argv[1], encoding="utf-8")))
    for x in xbrl_rows:
        kode, tahun = x["kode"], int(x["tahun"])
        try:
            yahoo = ambil_yahoo(kode)
        except Exception as e:
            print(f"{kode}: gagal ambil data aplikasi ({e})"); continue
        hasil = bandingkan(yahoo, x, tahun)
        print(f"\n{kode} {tahun} [{x['mata_uang']}]  {hasil}")


if __name__ == "__main__":
    main()

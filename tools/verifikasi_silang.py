"""
Verifikasi silang: bandingkan data Yahoo di aplikasi dengan financial_ratio.json (idx-bei).
Hanya untuk pengecekan pribadi. JANGAN masukkan file idx-bei ke repo (lisensi data IDX).

Pemakaian (di komputer Anda):
  python tools/verifikasi_silang.py financial_ratio.json BBCA BBRI AKRA
Hasil: tabel per tahun di layar dan file verifikasi_silang.csv.
"""
import csv, json, sys, statistics, urllib.request

API = "https://idx-ui-one.vercel.app/api/fundamental?code="
TOL = 0.05  # selisih relatif yang masih dianggap cocok (5%)


def ambil_yahoo(kode):
    with urllib.request.urlopen(API + kode, timeout=30) as r:
        return json.loads(r.read().decode("utf-8"))["tahunan"]


def ambil_idx(data, kode):
    """Ambil baris akhir tahun (fsDate 31 Des) untuk satu emiten dari financial_ratio.json."""
    rows = data["data"] if isinstance(data, dict) else data
    out = {}
    for r in rows:
        if r.get("code") != kode:
            continue
        tgl = str(r.get("fsDate", ""))
        if not tgl.endswith("-12-31"):
            continue
        out[int(tgl[:4])] = r
    return out


def skala_terbaik(pasangan):
    """Cari pengali satuan (1, 1e3, 1e6, 1e9) yang membuat median rasio paling dekat 1."""
    pilihan = [1, 1e3, 1e6, 1e9]
    best, best_dev = 1, float("inf")
    for s in pilihan:
        rasio = [a / (b * s) for a, b in pasangan if b and a]
        if not rasio:
            continue
        dev = abs(statistics.median(rasio) - 1)
        if dev < best_dev:
            best, best_dev = s, dev
    return best


def bandingkan(yahoo_rows, idx_rows):
    """Hasil per tahun: laba, ekuitas, EPS. Mengembalikan daftar dict dan skala yang dipakai."""
    yh = {r["tahun"]: r for r in yahoo_rows}
    tahun = sorted(set(yh) & set(idx_rows))
    pasang_laba = [(yh[t]["laba_bersih"], idx_rows[t]["profitAttrOwner"]) for t in tahun
                   if yh[t].get("laba_bersih") and idx_rows[t].get("profitAttrOwner")]
    pasang_eq = [(yh[t]["ekuitas"], idx_rows[t]["equity"]) for t in tahun
                 if yh[t].get("ekuitas") and idx_rows[t].get("equity")]
    s_laba = skala_terbaik(pasang_laba)
    s_eq = skala_terbaik(pasang_eq)
    hasil = []
    for t in tahun:
        y, i = yh[t], idx_rows[t]
        def cek(nama, a, b, skala):
            if not a or not b:
                return (nama, None, "tidak ada data")
            selisih = abs(a - b * skala) / abs(a)
            return (nama, round(selisih * 100, 2), "cocok" if selisih <= TOL else "beda")
        hasil.append({"tahun": t,
                      "laba": cek("laba", y.get("laba_bersih"), i.get("profitAttrOwner"), s_laba),
                      "ekuitas": cek("ekuitas", y.get("ekuitas"), i.get("equity"), s_eq)})
    return hasil, {"laba": s_laba, "ekuitas": s_eq}


def main():
    if len(sys.argv) < 3:
        print(__doc__); return
    data = json.load(open(sys.argv[1], encoding="utf-8"))
    kodes = [k.upper() for k in sys.argv[2:]]
    baris_csv = []
    for kode in kodes:
        try:
            yahoo = ambil_yahoo(kode)
        except Exception as e:
            print(f"{kode}: gagal ambil data Yahoo dari aplikasi ({e})"); continue
        idx = ambil_idx(data, kode)
        if not idx:
            print(f"{kode}: tidak ada baris akhir tahun di financial_ratio.json"); continue
        hasil, skala = bandingkan(yahoo, idx)
        print(f"\n{kode}  (skala laba 1/{int(skala['laba'])}, ekuitas 1/{int(skala['ekuitas'])})")
        for h in hasil:
            print(f"  {h['tahun']}  laba: {h['laba'][1]}% {h['laba'][2]:<14} ekuitas: {h['ekuitas'][1]}% {h['ekuitas'][2]}")
            baris_csv.append({"kode": kode, "tahun": h["tahun"], "laba_selisih_%": h["laba"][1], "laba_status": h["laba"][2],
                              "ekuitas_selisih_%": h["ekuitas"][1], "ekuitas_status": h["ekuitas"][2]})
    if baris_csv:
        with open("verifikasi_silang.csv", "w", newline="", encoding="utf-8") as f:
            w = csv.DictWriter(f, fieldnames=list(baris_csv[0].keys()))
            w.writeheader(); w.writerows(baris_csv)
        cocok = sum(1 for b in baris_csv if b["laba_status"] == "cocok")
        print(f"\nRingkasan laba: {cocok}/{len(baris_csv)} tahun cocok (selisih ≤ {int(TOL*100)}%). Detail: verifikasi_silang.csv")


if __name__ == "__main__":
    main()

"""
Backtest awal (sederhana) dari laporan BEI + harga bulanan.
Hanya menguji satu gerbang: ROE >= 15% (Q1 bank) dengan laba dan ekuitas induk.
Bukan backtest framework lengkap.

Pemakaian:
  python3 backtest_awal.py xbrl_50.csv harga_bulanan.csv

Aturan waktu (point-in-time):
- Laporan tahun t dianggap tersedia pada 30 April tahun t+1 (asumsi konservatif).
- Harga masuk: penutupan bulan April t+1. Harga keluar: penutupan bulan April t+2.
- Emiten tanpa harga di kedua titik dilewati.
Biaya transaksi dan pajak TIDAK dihitung. Emiten yang sudah delisted tidak ada di data (bias).
"""
import csv, sys, statistics
from collections import defaultdict

AMBANG_ROE = 15.0
TAHUN_UJI = range(2018, 2023)  # t: tahun laporan yang diuji; butuh harga sampai April t+2


def muat_harga(path):
    harga = {}
    with open(path, encoding='utf-8', newline='') as f:
        baca = list(csv.DictReader(f))
    for r in baca:
        try:
            harga[(r['kode'], r['bulan'])] = float(r['close'])
        except (TypeError, ValueError):
            pass
    return harga


def muat_laporan(path):
    out = {}
    with open(path, encoding='utf-8', newline='') as f:
        baca = list(csv.DictReader(f))
    for r in baca:
        try:
            laba, eq = float(r['laba_induk']), float(r['ekuitas_induk'])
        except (TypeError, ValueError):
            continue
        if eq <= 0:
            continue
        out[(r['kode'], int(r['tahun']))] = laba / eq * 100  # ROE %; rasio, tidak tergantung kurs
    return out


def jalankan(laporan, harga):
    hasil = []
    for (kode, t), roe in laporan.items():
        if t not in TAHUN_UJI:
            continue
        masuk = harga.get((kode, f'{t+1}-04'))
        keluar = harga.get((kode, f'{t+2}-04'))
        if not masuk or not keluar:
            continue
        hasil.append({'kode': kode, 'tahun': t, 'roe': roe, 'ret': (keluar / masuk - 1) * 100})
    return hasil


def ringkas(hasil):
    grup = {'ROE >= 15%': [h for h in hasil if h['roe'] >= AMBANG_ROE],
            'ROE < 15%': [h for h in hasil if h['roe'] < AMBANG_ROE]}
    print('Grup                     n   rata-rata return   median   emiten unik')
    for nama, lst in grup.items():
        if not lst:
            print(f'{nama:22s} 0   (tidak ada data)')
            continue
        r = [x['ret'] for x in lst]
        print(f'{nama:22s} {len(lst):3d}   {statistics.mean(r):8.2f}%        {statistics.median(r):8.2f}%   {len({x["kode"] for x in lst})}')
    print('\nPer tahun (rata-rata return, n):')
    for t in sorted({h['tahun'] for h in hasil}):
        cells = []
        for nama, lst in grup.items():
            sub = [x['ret'] for x in lst if x['tahun'] == t]
            cells.append(f'{nama}: {statistics.mean(sub):7.2f}% (n={len(sub)})' if sub else f'{nama}: -')
        print(f'  {t}: ' + ' | '.join(cells))


if __name__ == '__main__':
    if len(sys.argv) < 3:
        print(__doc__); sys.exit()
    laporan = muat_laporan(sys.argv[1])
    harga = muat_harga(sys.argv[2])
    hasil = jalankan(laporan, harga)
    print(f'Pasangan emiten-tahun yang bisa diuji: {len(hasil)}\n')
    if hasil:
        ringkas(hasil)
    else:
        print('Tidak ada pasangan yang bisa diuji. Periksa format harga (kode,bulan,close) dan bulan (YYYY-MM).')

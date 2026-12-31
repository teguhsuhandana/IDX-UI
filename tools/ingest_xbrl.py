"""
Ekstrak laporan keuangan tahunan BEI (XBRL, file instance.xbrl di dalam zip) menjadi satu CSV.
Pemakaian:
  python3 tools/ingest_xbrl.py <folder_berisi_zip> xbrl_gabung.csv
Bisa membaca taksonomi IDX 2014 dan 2020. Tidak butuh internet atau kunci database.
Tahun yang muncul di lebih dari satu laporan dicek selisihnya dan dilaporkan.
"""
import csv, glob, os, sys, zipfile, tempfile
import xml.etree.ElementTree as ET
from collections import defaultdict

XBRLI = 'http://www.xbrl.org/2003/instance'
ELEMEN = {
    'laba_induk': 'ProfitLossAttributableToParentEntity',
    'pendapatan': 'SalesAndRevenue',
    'ekuitas_induk': 'EquityAttributableToEquityOwnersOfParentEntity',
    'ekuitas_total': 'Equity',
    'aset': 'Assets',
    'liabilitas': 'Liabilities',
    'kas': 'CashAndCashEquivalents',
    'arus_kas_operasi': 'NetCashFlowsReceivedFromUsedInOperatingActivities',
}
KOLOM = ['kode', 'tahun', 'mata_uang', 'laba_induk', 'ekuitas_induk', 'ekuitas_total',
         'pendapatan', 'aset', 'liabilitas', 'kas', 'arus_kas_operasi', 'sumber']


def _lokal(tag):
    return tag.split('}')[-1] if '}' in tag else tag


def _ns(tag):
    return tag[1:].split('}')[0] if tag.startswith('{') else ''


def baca_instance(path):
    """Kembalikan (kode_emiten, {kunci: {tahun: {nilai, unit}}}) untuk akhir tahun saja."""
    root = ET.parse(path).getroot()
    ctx = {}
    for c in root.iter(f'{{{XBRLI}}}context'):
        seg = c.find(f'.//{{{XBRLI}}}segment')
        if seg is not None and len(list(seg)) > 0:
            continue  # konteks dengan dimensi dilewati
        pr = c.find(f'{{{XBRLI}}}period')
        inst = pr.find(f'{{{XBRLI}}}instant')
        ctx[c.get('id')] = inst.text if inst is not None else pr.find(f'{{{XBRLI}}}endDate').text
    kode = None
    for e in root.iter():
        if _lokal(e.tag) == 'EntityCode' and 'idx.co.id' in _ns(e.tag):
            kode = (e.text or '').strip()
            break
    hasil = defaultdict(dict)
    for e in root.iter():
        if 'idx.co.id/xbrl/taxonomy' not in _ns(e.tag):
            continue
        kunci = next((k for k, v in ELEMEN.items() if v == _lokal(e.tag)), None)
        if not kunci:
            continue
        tgl = ctx.get(e.get('contextRef'))
        if not tgl or not tgl.endswith('-12-31'):
            continue
        try:
            nilai = float(e.text)
        except (TypeError, ValueError):
            continue
        tahun = tgl[:4]
        if tahun not in hasil[kunci]:
            hasil[kunci][tahun] = {'nilai': nilai, 'unit': e.get('unitRef')}
    return kode, hasil


def main():
    if len(sys.argv) < 3:
        print(__doc__)
        return
    folder, keluar = sys.argv[1], sys.argv[2]
    zips = sorted(glob.glob(os.path.join(folder, '*.zip')))
    if not zips:
        print('Tidak ada file .zip di folder itu.')
        return
    per_tahun = defaultdict(list)  # (kode, tahun) -> [(sumber, baris)]
    gagal = []
    for z in zips:
        nama = os.path.basename(z)
        try:
            with tempfile.TemporaryDirectory() as tmp:
                zipfile.ZipFile(z).extractall(tmp)
                cari = glob.glob(os.path.join(tmp, '**', 'instance.xbrl'), recursive=True)
                if not cari:
                    gagal.append((nama, 'tidak ada instance.xbrl'))
                    continue
                kode, h = baca_instance(cari[0])
        except Exception as e:
            gagal.append((nama, str(e)[:120]))
            continue
        if not kode:
            gagal.append((nama, 'kode emiten tidak ditemukan'))
            continue
        for tahun in sorted({t for v in h.values() for t in v}):
            g = lambda k: h.get(k, {}).get(tahun, {}).get('nilai', '')
            unit = h.get('laba_induk', {}).get(tahun, {}).get('unit') or h.get('ekuitas_induk', {}).get(tahun, {}).get('unit', '')
            baris = {'kode': kode, 'tahun': tahun, 'mata_uang': unit, 'laba_induk': g('laba_induk'),
                     'ekuitas_induk': g('ekuitas_induk'), 'ekuitas_total': g('ekuitas_total'),
                     'pendapatan': g('pendapatan'), 'aset': g('aset'), 'liabilitas': g('liabilitas'),
                     'kas': g('kas'), 'arus_kas_operasi': g('arus_kas_operasi'), 'sumber': nama}
            per_tahun[(kode, tahun)].append((nama, baris))

    akhir, konflik = [], []
    for (kode, tahun), lst in sorted(per_tahun.items()):
        _, pertama = lst[0]
        if pertama['laba_induk'] == '' and pertama['ekuitas_induk'] == '':
            continue
        akhir.append(pertama)
        for nama, b in lst[1:]:
            for k in ('laba_induk', 'ekuitas_induk'):
                a, c = pertama[k], b[k]
                if a not in ('', None) and c not in ('', None) and float(a) != 0:
                    selisih = abs(float(c) - float(a)) / abs(float(a)) * 100
                    if selisih > 0.01:
                        konflik.append((kode, tahun, k, pertama['sumber'], nama, round(selisih, 2)))

    with open(keluar, 'w', newline='', encoding='utf-8') as f:
        w = csv.DictWriter(f, fieldnames=KOLOM)
        w.writeheader()
        w.writerows(akhir)

    print(f'Berhasil: {len(akhir)} baris emiten-tahun dari {len({r["kode"] for r in akhir})} emiten -> {keluar}')
    if gagal:
        print('\nGagal dibaca:')
        for n, why in gagal:
            print(f'  {n}: {why}')
    if konflik:
        print('\nPERHATIAN: tahun yang sama beda antar laporan (selisih > 0,01%):')
        for kode, tahun, k, a, b, s in konflik:
            print(f'  {kode} {tahun} {k}: {a} vs {b} selisih {s}%')


if __name__ == '__main__':
    main()

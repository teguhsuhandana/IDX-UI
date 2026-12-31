"""Tes Python: skrip verifikasi, backtest awal, dan klasifikasi pengambilan harga. Tanpa jaringan."""
import csv, importlib.util, os, sys, tempfile, types, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def muat(nama, relatif):
    spec = importlib.util.spec_from_file_location(nama, os.path.join(ROOT, relatif))
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


class TesVerifikasiXbrl(unittest.TestCase):
    def setUp(self):
        self.v = muat('vx', 'tools/verifikasi_xbrl.py')

    def test_idr_cocok(self):
        y = [{'tahun': 2025, 'laba_bersih': 400.5e9, 'ekuitas': 1896.8e9}]
        x = {'mata_uang': 'IDR', 'laba_induk': '400475916944', 'ekuitas_induk': '1896801133401'}
        r = self.v.bandingkan(y, x, 2025)
        self.assertEqual(r['laba_status'], 'cocok')
        self.assertEqual(r['ekuitas_status'], 'cocok')

    def test_selisih_50_persen_beda(self):
        y = [{'tahun': 2025, 'laba_bersih': 600e9, 'ekuitas': 1896.8e9}]
        x = {'mata_uang': 'IDR', 'laba_induk': '400475916944', 'ekuitas_induk': '1896801133401'}
        self.assertEqual(self.v.bandingkan(y, x, 2025)['laba_status'], 'beda')

    def test_usd_memakai_rasio(self):
        y = [{'tahun': 2025, 'laba_bersih': 10.0, 'ekuitas': 22.4}]
        x = {'mata_uang': 'USD', 'laba_induk': '447694000', 'ekuitas_induk': '4485423000'}
        self.assertTrue(self.v.bandingkan(y, x, 2025)['mode'].startswith('rasio'))

    def test_tahun_tidak_ada(self):
        x = {'mata_uang': 'IDR', 'laba_induk': '1', 'ekuitas_induk': '1'}
        self.assertIn('tidak ada', self.v.bandingkan([], x, 2025)['status'])


class TesBacktestAwal(unittest.TestCase):
    def setUp(self):
        self.b = muat('bt', 'tools/backtest_awal.py')
        self.dir = tempfile.mkdtemp()

    def _tulis(self, nama, header, baris):
        p = os.path.join(self.dir, nama)
        with open(p, 'w', newline='', encoding='utf-8') as f:
            w = csv.writer(f); w.writerow(header); w.writerows(baris)
        return p

    def test_roe_dan_ekuitas_nol(self):
        lap = self._tulis('l.csv', ['kode', 'tahun', 'laba_induk', 'ekuitas_induk'],
                          [['AAAA', 2019, 10e9, 100e9], ['BBBB', 2019, 5e9, 0]])
        d = self.b.muat_laporan(lap)
        self.assertAlmostEqual(d[('AAAA', 2019)], 10.0)
        self.assertNotIn(('BBBB', 2019), d)

    def test_waktu_point_in_time(self):
        lap = self._tulis('l.csv', ['kode', 'tahun', 'laba_induk', 'ekuitas_induk'], [['AAAA', 2019, 10e9, 100e9]])
        har = self._tulis('h.csv', ['kode', 'bulan', 'close'],
                          [['AAAA', '2020-04', 100], ['AAAA', '2021-04', 150], ['AAAA', '2020-03', 999]])
        hasil = self.b.jalankan(self.b.muat_laporan(lap), self.b.muat_harga(har))
        self.assertEqual(len(hasil), 1)
        self.assertAlmostEqual(hasil[0]['ret'], 50.0)  # masuk Apr 2020, keluar Apr 2021; bulan Maret diabaikan

    def test_tahun_2023_tidak_diuji(self):
        lap = self._tulis('l.csv', ['kode', 'tahun', 'laba_induk', 'ekuitas_induk'], [['AAAA', 2023, 10e9, 100e9]])
        har = self._tulis('h.csv', ['kode', 'bulan', 'close'], [['AAAA', '2024-04', 100], ['AAAA', '2025-04', 120]])
        self.assertEqual(self.b.jalankan(self.b.muat_laporan(lap), self.b.muat_harga(har)), [])


class TesKlasifikasiHarga(unittest.TestCase):
    def setUp(self):
        # Stub libsql/yfinance agar modul bisa diimpor tanpa jaringan
        sys.modules.setdefault('libsql_client', types.SimpleNamespace(create_client_sync=lambda **k: types.SimpleNamespace(execute=lambda *a, **k: types.SimpleNamespace(rows=[]), close=lambda: None)))
        sys.modules.setdefault('yfinance', types.SimpleNamespace(download=None, Ticker=None))
        os.environ.setdefault('TURSO_DATABASE_URL', 'libsql://x'); os.environ.setdefault('TURSO_AUTH_TOKEN', 'x')
        self.h = muat('hb', 'update_harga_bulanan.py')

    def test_delisted_tanpa_data(self):
        self.assertEqual(self.h.klasifikasi('$BOSS.JK: possibly delisted; no price data found'), 'tanpa_data')

    def test_batas_permintaan(self):
        self.assertEqual(self.h.klasifikasi('HTTP Error 429: Too Many Requests'), 'gagal_sementara')

    def test_lain(self):
        self.assertEqual(self.h.klasifikasi('KeyError: Close'), 'gagal_lain')


if __name__ == '__main__':
    unittest.main()

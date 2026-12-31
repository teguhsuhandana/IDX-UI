# Verifikasi Handover ChatGPT → Claude (31 Des 2026)

Diverifikasi langsung di repository `teguhsuhandana/IDX-UI`, branch `phase3/dashboard-workbench`, commit `d85d45a`.

## Yang terbukti benar
- Commit `d85d45a` dan branch ada di GitHub. Branch mengubah 59 file dibanding `main`.
- Build Vite lolos (`vite build` exit 0).
- Angka parent BBCA FY2024 di seed (laba induk 54.836.305 juta, ekuitas induk 262.640.621 juta) cocok dengan laporan XBRL resmi yang kita ekstrak sendiri.
- Branch dapat digabung dengan `main` terbaru tanpa konflik.

## Yang ternyata salah atau belum jalan
1. **ROE bank tervalidasi tidak dipakai.** `DetailSaham`/`CekSaham` mengirim `bankRoePct`, tapi `evaluasiGerbang` tidak menerimanya. Diperbaiki: gerbang Q1 bank sekarang memakai ROE tervalidasi bila ada.
2. **Strict TypeScript gagal** (`tsc` exit 2): error tipe di `riskGovernanceV83.ts` (`.trim()` pada array, bisa crash saat runtime), `replaceAll` di luar target ES2020, dan import berekstensi `.ts`. Semua diperbaiki; sekarang `tsc` exit 0.
3. **Branch belum punya script `test`** karena dibuat sebelum CI masuk `main`. Setelah digabung dengan `main`, `npm test` lulus 20/20 (14 tes rumus, 20 tes mesin gerbang termasuk tes ROE bank baru, 8 tes kalender/DRIP/portofolio, 12 tes Python).

## Perlu dicek sebelum dipakai
- **ROE BBCA 24,6% di seed tidak sama dengan hitungan dari angka yang ada**: laba induk / ekuitas induk akhir tahun = 20,9%. Mungkin basisnya rata-rata ekuitas atau definisi lain. Basis harus dicantumkan di sumber, dan belum saya verifikasi ke laporan.
- **Gross NPL 1,8% dan LDR 78,4%** belum saya verifikasi ke dokumen primer.
- **Angka "282 ZIP", "76/76 Node tests", dan "22/22" PR #1** tidak bisa saya verifikasi dari sandbox ini.
- **Preview Vercel** belum bisa saya buka. Koneksi Vercel → `teguhsuhandana/IDX-UI` sudah terbukti (terlihat di Settings → Git).

## Belum dikerjakan (tetap terbuka)
- Rekonsiliasi laporan primer untuk seluruh emiten (baru 8 emiten yang dicocokkan).
- Ingest XBRL terstruktur dari arsip pengguna (saat ini via skrip `ingest_xbrl.py`).
- Pengujian end-to-end browser dan pemeriksaan tampilan desktop/mobile.
- Keputusan merge ke `main` dan deploy production: ada di tangan Anda.

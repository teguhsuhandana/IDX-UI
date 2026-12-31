-- Additive SQP-ID source-lineage tables.
-- Safe to apply repeatedly; intentionally does not alter existing production tables.
-- New metadata remains explicitly UNKNOWN until a source can prove it.

CREATE TABLE IF NOT EXISTS fund_tahunan_quality (
  kode TEXT NOT NULL,
  tahun INTEGER NOT NULL,
  periode_akhir TEXT,
  mata_uang TEXT,
  skala REAL,
  basis_laporan TEXT NOT NULL DEFAULT 'TIDAK_DIKETAHUI',
  status_audit TEXT NOT NULL DEFAULT 'UNKNOWN',
  sumber_ref TEXT,
  line_item_map TEXT NOT NULL DEFAULT '{}',
  validasi TEXT NOT NULL DEFAULT '{}',
  diperbarui TEXT,
  PRIMARY KEY (kode, tahun),
  FOREIGN KEY (kode, tahun) REFERENCES fund_tahunan(kode, tahun)
);

CREATE TABLE IF NOT EXISTS fund_dividen_quality (
  kode TEXT NOT NULL,
  tanggal TEXT NOT NULL,
  adjustment_basis TEXT NOT NULL DEFAULT 'UNKNOWN',
  corporate_action_ref TEXT,
  sumber_ref TEXT,
  validasi TEXT NOT NULL DEFAULT '{}',
  diperbarui TEXT,
  PRIMARY KEY (kode, tanggal),
  FOREIGN KEY (kode, tanggal) REFERENCES fund_dividen(kode, tanggal)
);

CREATE INDEX IF NOT EXISTS idx_fund_tahunan_quality_period
  ON fund_tahunan_quality(kode, periode_akhir);
CREATE INDEX IF NOT EXISTS idx_fund_dividen_quality_date
  ON fund_dividen_quality(kode, tanggal);

-- Sector-specific bank data contract. Ratios are annual, sourced from audited
-- annual reports / regulatory disclosures, and remain empty until evidenced.
CREATE TABLE IF NOT EXISTS fund_bank_metrics_quality (
  kode TEXT NOT NULL,
  tahun INTEGER NOT NULL,
  metrics TEXT NOT NULL DEFAULT '{}',
  line_item_map TEXT NOT NULL DEFAULT '{}',
  sumber_ref TEXT,
  basis_laporan TEXT NOT NULL DEFAULT 'TIDAK_DIKETAHUI',
  status_audit TEXT NOT NULL DEFAULT 'UNKNOWN',
  validasi TEXT NOT NULL DEFAULT '{}',
  diperbarui TEXT,
  PRIMARY KEY (kode, tahun),
  FOREIGN KEY (kode, tahun) REFERENCES fund_tahunan(kode, tahun)
);
CREATE INDEX IF NOT EXISTS idx_fund_bank_metrics_quality_year
  ON fund_bank_metrics_quality(kode, tahun);

-- Persisted SQP-ID V8.3 analysis snapshots. Inputs and outputs are retained
-- together so later methodology revisions do not rewrite historical decisions.
CREATE TABLE IF NOT EXISTS sqp_v83_analysis_history (
  id TEXT PRIMARY KEY,
  kode TEXT NOT NULL,
  as_of TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('COMPLETE', 'INCOMPLETE')),
  score REAL,
  decision TEXT NOT NULL,
  input_json TEXT NOT NULL,
  report_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sqp_v83_history_code_date
  ON sqp_v83_analysis_history(kode, as_of DESC, created_at DESC);

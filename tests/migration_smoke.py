"""SQLite smoke test for the additive lineage migration.

Uses the composite keys required by the existing updater's ON CONFLICT clauses.
This validates migration syntax/idempotency/FK behavior only; it is not a live DB test.
"""
import sqlite3
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MIGRATION = ROOT / "migrations" / "20261231_fundamental_data_quality.sql"

def main() -> None:
    db = sqlite3.connect(":memory:")
    db.execute("PRAGMA foreign_keys = ON")
    db.execute("""
        CREATE TABLE fund_tahunan (
            kode TEXT NOT NULL,
            tahun INTEGER NOT NULL,
            PRIMARY KEY (kode, tahun)
        )
    """)
    db.execute("""
        CREATE TABLE fund_dividen (
            kode TEXT NOT NULL,
            tanggal TEXT NOT NULL,
            jumlah REAL,
            PRIMARY KEY (kode, tanggal)
        )
    """)
    sql = MIGRATION.read_text(encoding="utf-8")
    db.executescript(sql)
    db.executescript(sql)  # migration must be idempotent

    db.execute("INSERT INTO fund_tahunan (kode, tahun) VALUES ('BBCA', 2025)")
    db.execute("INSERT INTO fund_tahunan_quality (kode, tahun) VALUES ('BBCA', 2025)")
    db.execute("INSERT INTO fund_bank_metrics_quality (kode, tahun) VALUES ('BBCA', 2025)")
    db.execute("INSERT INTO fund_dividen (kode, tanggal, jumlah) VALUES ('BBCA', '2025-06-01', 100)")
    db.execute("INSERT INTO fund_dividen_quality (kode, tanggal) VALUES ('BBCA', '2025-06-01')")

    annual_defaults = db.execute(
        "SELECT basis_laporan, status_audit FROM fund_tahunan_quality WHERE kode='BBCA' AND tahun=2025"
    ).fetchone()
    dividend_default = db.execute(
        "SELECT adjustment_basis FROM fund_dividen_quality WHERE kode='BBCA' AND tanggal='2025-06-01'"
    ).fetchone()
    assert annual_defaults == ("TIDAK_DIKETAHUI", "UNKNOWN")
    assert dividend_default == ("UNKNOWN",)
    bank_default = db.execute("SELECT metrics, line_item_map, basis_laporan, status_audit FROM fund_bank_metrics_quality WHERE kode='BBCA' AND tahun=2025").fetchone()
    assert bank_default == ('{}', '{}', 'TIDAK_DIKETAHUI', 'UNKNOWN')

    try:
        db.execute("INSERT INTO fund_tahunan_quality (kode, tahun) VALUES ('XXXX', 2025)")
    except sqlite3.IntegrityError:
        pass
    else:
        raise AssertionError("annual metadata foreign key did not reject orphan row")

    try:
        db.execute("INSERT INTO fund_bank_metrics_quality (kode, tahun) VALUES ('XXXX', 2025)")
    except sqlite3.IntegrityError:
        pass
    else:
        raise AssertionError("bank metrics foreign key did not reject orphan row")

    db.execute("INSERT INTO sqp_v83_analysis_history (id, kode, as_of, status, decision, input_json, report_json, created_at) VALUES ('a1', 'BBCA', '2026-12-31', 'INCOMPLETE', 'BELUM BISA DIUJI', '{}', '{}', '2026-12-31T00:00:00Z')")
    history = db.execute("SELECT kode, status, decision FROM sqp_v83_analysis_history WHERE id='a1'").fetchone()
    assert history == ("BBCA", "INCOMPLETE", "BELUM BISA DIUJI")

    db.commit()
    print("PASS: migration syntax, idempotency, defaults, composite foreign keys, and V8.3 history table")
    db.close()

if __name__ == "__main__":
    main()

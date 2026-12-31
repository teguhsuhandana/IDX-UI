import os
import time
import math
import json
import datetime
import requests
import yfinance as yf
import libsql_client

def finite_float(value, default=0.0):
    """Normalize Yahoo Finance values before binding them to SQLite/Turso."""
    try:
        number = float(value)
        return number if math.isfinite(number) else default
    except (TypeError, ValueError, OverflowError):
        return default


def optional_finite_float(value):
    """Return None for unavailable/non-finite source data instead of inventing zero."""
    return finite_float(value, None)


def safe_ratio(numerator, denominator, default=0.0):
    """Calculate a ratio without allowing invalid or infinite results downstream."""
    try:
        if not denominator:
            return default
        return finite_float(numerator / denominator, default)
    except (TypeError, ValueError, OverflowError, ZeroDivisionError):
        return default


def div_months_json(value):
    """Serialize dividend months; unavailable data must bind SQL NULL, not the text 'null'."""
    return json.dumps(value) if value is not None else None


TURSO_URL = os.environ["TURSO_DATABASE_URL"].replace("libsql://", "https://")
TURSO_TOKEN = os.environ["TURSO_AUTH_TOKEN"]
client = libsql_client.create_client_sync(url=TURSO_URL, auth_token=TURSO_TOKEN)

# 1. Buat & lengkapi semua tabel di Turso
client.execute("""
CREATE TABLE IF NOT EXISTS stock_screener (
  code TEXT PRIMARY KEY, name TEXT, industry TEXT, sector TEXT,
  market_capital REAL, per REAL, pbv REAL, roe REAL, roa REAL, npm REAL, der REAL,
  eps REAL, bvps REAL, dps REAL, div_yield REAL, div_months TEXT,
  fair_value REAL, entry_price REAL, mos_pct REAL,
  week4_pc REAL, week26_pc REAL, week52_pc REAL, status TEXT
)
""")

# Pastikan kolom baru ditambahkan jika tabel lama sudah ada
for col_def in [
    "eps REAL", "bvps REAL", "dps REAL", "div_yield REAL", "div_months TEXT",
    "fair_value REAL", "entry_price REAL", "mos_pct REAL"
]:
    try:
        client.execute(f"ALTER TABLE stock_screener ADD COLUMN {col_def}")
    except Exception:
        pass

client.execute("""
CREATE TABLE IF NOT EXISTS stock_summary (
  id TEXT PRIMARY KEY, date REAL NOT NULL, stock_code TEXT NOT NULL, stock_name TEXT,
  price_open REAL, price_high REAL, price_low REAL, price_close REAL,
  change REAL, volume REAL, value REAL
)
""")

client.execute("""
CREATE TABLE IF NOT EXISTS portfolios (
  id TEXT PRIMARY KEY, portfolio_name TEXT, stock_code TEXT,
  lots REAL, avg_price REAL, buy_date TEXT
)
""")

client.execute("""
CREATE TABLE IF NOT EXISTS wealth_items (
  id TEXT PRIMARY KEY, category TEXT, name TEXT, amount REAL, notes TEXT
)
""")

# Daftar emiten dari daftar resmi IDX (seed/emiten_idx.csv), bukan daftar tetap di kode
import csv as _csv
_SEED = os.path.join(os.path.dirname(os.path.abspath(__file__)), "seed", "emiten_idx.csv")
with open(_SEED, newline="", encoding="utf-8") as _f:
    EMITEN = list(_csv.DictReader(_f))
TICKERS = [e["code"] for e in EMITEN]

# Simpan daftar emiten ke Turso (universe lengkap, walau data harga belum tersedia)
client.execute("""
CREATE TABLE IF NOT EXISTS emiten (
  code TEXT PRIMARY KEY, name TEXT, listing_date TEXT, shares INTEGER, board TEXT
)
""")
for e in EMITEN:
    client.execute(
        "INSERT INTO emiten (code, name, listing_date, shares, board) VALUES (?, ?, ?, ?, ?) "
        "ON CONFLICT(code) DO UPDATE SET name=excluded.name, listing_date=excluded.listing_date, "
        "shares=excluded.shares, board=excluded.board",
        [e["code"], e["name"], e["listing_date"], int(e["shares"] or 0), e["board"]]
    )

def update_all():
    today_ts = int(datetime.datetime.now().replace(hour=0, minute=0, second=0, microsecond=0).timestamp() * 1000)
    stats = {"total": len(TICKERS), "ok": 0, "skip": 0, "no_history": 0}
    for code in TICKERS:
        try:
            tk = yf.Ticker(f"{code}.JK")
            info = tk.info or {}
            hist = tk.history(period="1y")
            if hist is None or hist.empty:
                stats["skip"] += 1
                stats["no_history"] += 1
                print(f"[SKIP] {code}: riwayat harga kosong")
                continue

            close_p = finite_float(hist["Close"].iloc[-1], float("nan"))
            if not math.isfinite(close_p) or close_p <= 0:
                stats["skip"] += 1
                print(f"[SKIP] {code}: harga penutupan tidak valid")
                continue
            prev_p = finite_float(hist["Close"].iloc[-2], close_p) if len(hist) > 1 else close_p
            eps_source = optional_finite_float(info.get("trailingEps"))
            bvps_source = optional_finite_float(info.get("bookValue"))
            eps = eps_source if eps_source is not None else 0.0
            bvps = bvps_source if bvps_source is not None else 0.0
            per = optional_finite_float(info.get("trailingPE"))
            pbv = optional_finite_float(info.get("priceToBook"))
            if not per and eps > 0:
                per = safe_ratio(close_p, eps, None)
            if not pbv and bvps > 0:
                pbv = safe_ratio(close_p, bvps, None)
            roe_raw = optional_finite_float(info.get("returnOnEquity"))
            roa_raw = optional_finite_float(info.get("returnOnAssets"))
            npm_raw = optional_finite_float(info.get("profitMargins"))
            roe = finite_float(roe_raw * 100, None) if roe_raw is not None else None
            roa = finite_float(roa_raw * 100, None) if roa_raw is not None else None
            npm = finite_float(npm_raw * 100, None) if npm_raw is not None else None
            der = optional_finite_float(info.get("debtToEquity"))

            # Hitung DPS & Bulan Pembayaran Dividen 12 bulan terakhir
            divs = tk.dividends
            dps = None
            div_months = None
            if divs is not None and not divs.empty:
                one_yr_ago = datetime.datetime.now(divs.index.tz) - datetime.timedelta(days=370)
                recent_divs = divs[divs.index >= one_yr_ago]
                if not recent_divs.empty:
                    dps = finite_float(recent_divs.sum(), None)
                    div_months = sorted(list(set([int(d.month) for d in recent_divs.index])))
                else:
                    dps = finite_float(divs.tail(1).sum(), None)
                    div_months = [int(divs.index[-1].month)]

            div_yield = finite_float(safe_ratio(dps, close_p) * 100, None) if dps is not None else None

            # Rumus Harga Wajar (Gabungan Graham Number & Dividend Yield 7.5%)
            graham = finite_float(math.sqrt(finite_float(22.5 * eps * bvps))) if (eps > 0 and bvps > 0) else 0
            yield_val = finite_float(safe_ratio(dps, 0.075)) if dps is not None and dps > 0 else 0
            if graham > 0 and yield_val > 0:
                fair_value = finite_float((graham + yield_val) / 2)
            elif graham > 0:
                fair_value = graham
            elif yield_val > 0:
                fair_value = yield_val
            else:
                fair_value = close_p

            valuation_valid = (eps > 0 and bvps > 0) or (dps is not None and dps > 0)
            entry_price = finite_float(fair_value * 0.75) if valuation_valid else None  # Target Entry Point di diskon 25%
            mos_pct = finite_float(safe_ratio(fair_value - close_p, fair_value) * 100) if valuation_valid else None
            stored_fair_value = fair_value if valuation_valid else None

            def pct(days):
                if len(hist) > days:
                    old = finite_float(hist["Close"].iloc[-days], float("nan"))
                    if not math.isfinite(old):
                        return None
                    return finite_float(safe_ratio(close_p - old, old) * 100, None)
                return None

            client.execute(
                """
                INSERT INTO stock_screener (
                    code, name, industry, sector, market_capital, per, pbv, roe, roa, npm, der,
                    eps, bvps, dps, div_yield, div_months, fair_value, entry_price, mos_pct,
                    week4_pc, week26_pc, week52_pc, status
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(code) DO UPDATE SET
                    name=excluded.name, sector=excluded.sector, industry=excluded.industry,
                    market_capital=COALESCE(excluded.market_capital, stock_screener.market_capital),
                    per=COALESCE(excluded.per, stock_screener.per), pbv=COALESCE(excluded.pbv, stock_screener.pbv),
                    roe=COALESCE(excluded.roe, stock_screener.roe), roa=COALESCE(excluded.roa, stock_screener.roa),
                    npm=COALESCE(excluded.npm, stock_screener.npm), der=COALESCE(excluded.der, stock_screener.der),
                    eps=COALESCE(excluded.eps, stock_screener.eps), bvps=COALESCE(excluded.bvps, stock_screener.bvps),
                    dps=COALESCE(excluded.dps, stock_screener.dps),
                    div_yield=COALESCE(excluded.div_yield, stock_screener.div_yield),
                    div_months=COALESCE(excluded.div_months, stock_screener.div_months),
                    fair_value=COALESCE(excluded.fair_value, stock_screener.fair_value),
                    entry_price=COALESCE(excluded.entry_price, stock_screener.entry_price),
                    mos_pct=COALESCE(excluded.mos_pct, stock_screener.mos_pct),
                    week4_pc=COALESCE(excluded.week4_pc, stock_screener.week4_pc),
                    week26_pc=COALESCE(excluded.week26_pc, stock_screener.week26_pc),
                    week52_pc=COALESCE(excluded.week52_pc, stock_screener.week52_pc)
                """,
                [
                    code, info.get("longName", code), info.get("industry", "Umum"),
                    info.get("sector", "Lainnya"), optional_finite_float(info.get("marketCap")),
                    per, pbv, roe, roa, npm, der, eps_source, bvps_source, dps, div_yield,
                    div_months_json(div_months), stored_fair_value, entry_price, mos_pct,
                    pct(20), pct(130), pct(250), "Active"
                ]
            )

            client.execute(
                """
                INSERT INTO stock_summary (
                    id, date, stock_code, stock_name, price_open, price_high, price_low,
                    price_close, change, volume, value
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET
                    price_open=COALESCE(excluded.price_open, stock_summary.price_open),
                    price_high=COALESCE(excluded.price_high, stock_summary.price_high),
                    price_low=COALESCE(excluded.price_low, stock_summary.price_low),
                    price_close=excluded.price_close, change=excluded.change,
                    volume=COALESCE(excluded.volume, stock_summary.volume),
                    value=COALESCE(excluded.value, stock_summary.value)
                """,
                [
                    f"{code}_{today_ts}", today_ts, code, info.get("longName", code),
                    optional_finite_float(hist["Open"].iloc[-1]), optional_finite_float(hist["High"].iloc[-1]),
                    optional_finite_float(hist["Low"].iloc[-1]), close_p, finite_float(close_p - prev_p),
                    optional_finite_float(hist["Volume"].iloc[-1]),
                    (finite_float(close_p * optional_finite_float(hist["Volume"].iloc[-1]), None)
                     if optional_finite_float(hist["Volume"].iloc[-1]) is not None else None)
                ]
            )
            fair_value_label = f"{fair_value:,.0f}" if valuation_valid else "belum tersedia"
            mos_label = f"{mos_pct:.1f}%" if mos_pct is not None else "belum tersedia"
            print(f"[OK] {code} | Harga: {close_p:,.0f} | Wajar: {fair_value_label} | MoS: {mos_label}")
            stats["ok"] += 1
            time.sleep(0.25)
        except Exception as e:
            stats["skip"] += 1
            print(f"[SKIP] {code}: {str(e)[:200]}")

    stats["other_skip"] = stats["skip"] - stats["no_history"]
    print(
        "REKAP PEMBARUAN: "
        f"TOTAL={stats['total']} OK={stats['ok']} SKIP={stats['skip']} "
        f"TANPA_RIWAYAT={stats['no_history']} GAGAL_LAIN={stats['other_skip']}"
    )
    return stats


if __name__ == "__main__":
    try:
        result = update_all()
        if result["ok"] == 0:
            raise SystemExit("Updater gagal: tidak ada satu pun emiten berhasil diperbarui.")
    finally:
        client.close()

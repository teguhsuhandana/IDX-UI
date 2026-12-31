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


def safe_ratio(numerator, denominator, default=0.0):
    """Calculate a ratio without allowing invalid or infinite results downstream."""
    try:
        if not denominator:
            return default
        return finite_float(numerator / denominator, default)
    except (TypeError, ValueError, OverflowError, ZeroDivisionError):
        return default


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
    for code in TICKERS:
        try:
            tk = yf.Ticker(f"{code}.JK")
            info = tk.info or {}
            hist = tk.history(period="1y")
            if hist.empty:
                continue

            close_p = finite_float(hist["Close"].iloc[-1], float("nan"))
            if not math.isfinite(close_p) or close_p <= 0:
                print(f"[SKIP] {code}: harga penutupan tidak valid")
                continue
            prev_p = finite_float(hist["Close"].iloc[-2], close_p) if len(hist) > 1 else close_p
            eps = finite_float(info.get("trailingEps"))
            bvps = finite_float(info.get("bookValue"))
            per = finite_float(info.get("trailingPE")) or safe_ratio(close_p, eps)
            pbv = finite_float(info.get("priceToBook")) or safe_ratio(close_p, bvps)
            roe = finite_float(finite_float(info.get("returnOnEquity")) * 100)
            roa = finite_float(finite_float(info.get("returnOnAssets")) * 100)
            npm = finite_float(finite_float(info.get("profitMargins")) * 100)
            der = finite_float(info.get("debtToEquity"))

            # Hitung DPS & Bulan Pembayaran Dividen 12 bulan terakhir
            divs = tk.dividends
            dps = 0.0
            div_months = []
            if divs is not None and not divs.empty:
                one_yr_ago = datetime.datetime.now(divs.index.tz) - datetime.timedelta(days=370)
                recent_divs = divs[divs.index >= one_yr_ago]
                if not recent_divs.empty:
                    dps = finite_float(recent_divs.sum())
                    div_months = sorted(list(set([int(d.month) for d in recent_divs.index])))
                else:
                    dps = finite_float(divs.tail(1).sum())
                    div_months = [int(divs.index[-1].month)]

            div_yield = finite_float(safe_ratio(dps, close_p) * 100)

            # Rumus Harga Wajar (Gabungan Graham Number & Dividend Yield 7.5%)
            graham = finite_float(math.sqrt(finite_float(22.5 * eps * bvps))) if (eps > 0 and bvps > 0) else 0
            yield_val = finite_float(safe_ratio(dps, 0.075)) if dps > 0 else 0
            if graham > 0 and yield_val > 0:
                fair_value = finite_float((graham + yield_val) / 2)
            elif graham > 0:
                fair_value = graham
            elif yield_val > 0:
                fair_value = yield_val
            else:
                fair_value = close_p

            entry_price = finite_float(fair_value * 0.75)  # Target Entry Point di diskon 25%
            mos_pct = finite_float(safe_ratio(fair_value - close_p, fair_value) * 100)

            def pct(days):
                if len(hist) > days:
                    old = finite_float(hist["Close"].iloc[-days], float("nan"))
                    if not math.isfinite(old):
                        return 0
                    return finite_float(safe_ratio(close_p - old, old) * 100)
                return 0

            client.execute(
                """
                INSERT INTO stock_screener (
                    code, name, industry, sector, market_capital, per, pbv, roe, roa, npm, der,
                    eps, bvps, dps, div_yield, div_months, fair_value, entry_price, mos_pct,
                    week4_pc, week26_pc, week52_pc, status
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(code) DO UPDATE SET
                    name=excluded.name, sector=excluded.sector, industry=excluded.industry,
                    market_capital=excluded.market_capital, per=excluded.per, pbv=excluded.pbv,
                    roe=excluded.roe, roa=excluded.roa, npm=excluded.npm, der=excluded.der,
                    eps=excluded.eps, bvps=excluded.bvps, dps=excluded.dps,
                    div_yield=excluded.div_yield, div_months=excluded.div_months,
                    fair_value=excluded.fair_value, entry_price=excluded.entry_price,
                    mos_pct=excluded.mos_pct, week4_pc=excluded.week4_pc,
                    week26_pc=excluded.week26_pc, week52_pc=excluded.week52_pc
                """,
                [
                    code, info.get("longName", code), info.get("industry", "Umum"),
                    info.get("sector", "Lainnya"), finite_float(info.get("marketCap")),
                    per, pbv, roe, roa, npm, der, eps, bvps, dps, div_yield,
                    json.dumps(div_months), fair_value, entry_price, mos_pct,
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
                    price_close=excluded.price_close, change=excluded.change, volume=excluded.volume
                """,
                [
                    f"{code}_{today_ts}", today_ts, code, info.get("longName", code),
                    finite_float(hist["Open"].iloc[-1]), finite_float(hist["High"].iloc[-1]),
                    finite_float(hist["Low"].iloc[-1]), close_p, finite_float(close_p - prev_p),
                    finite_float(hist["Volume"].iloc[-1]), finite_float(close_p * finite_float(hist["Volume"].iloc[-1]))
                ]
            )
            print(f"[OK] {code} | Harga: {close_p:,.0f} | Wajar: {fair_value:,.0f} | MoS: {mos_pct:.1f}%")
            time.sleep(0.25)
        except Exception as e:
            print(f"[SKIP] {code}: {e}")

if __name__ == "__main__":
    update_all()
    client.close()

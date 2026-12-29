import os
import time
import datetime
import requests
import yfinance as yf
import libsql_client

TURSO_URL = os.environ["TURSO_DATABASE_URL"].replace("libsql://", "https://")
TURSO_TOKEN = os.environ["TURSO_AUTH_TOKEN"]

client = libsql_client.create_client_sync(url=TURSO_URL, auth_token=TURSO_TOKEN)

# 1. Buat tabel otomatis di Turso (tidak perlu manual di web)
client.execute("""
CREATE TABLE IF NOT EXISTS stock_screener (
  code TEXT PRIMARY KEY, name TEXT, industry TEXT, sector TEXT,
  sub_sector TEXT, sub_industry TEXT, sub_industry_code TEXT, index_code TEXT,
  market_capital REAL, total_revenue REAL, npm REAL, per REAL, pbv REAL,
  roa REAL, roe REAL, der REAL, week4_pc REAL, week13_pc REAL,
  week26_pc REAL, week52_pc REAL, ytdpc REAL, mtdpc REAL,
  uma_date TEXT, notation TEXT, status TEXT, corp_action TEXT, corp_action_date TEXT
)
""")

client.execute("""
CREATE TABLE IF NOT EXISTS stock_summary (
  id TEXT PRIMARY KEY, date REAL NOT NULL, stock_code TEXT NOT NULL, stock_name TEXT,
  remarks TEXT, previous REAL, first_trade REAL, price_open REAL, price_high REAL,
  price_low REAL, price_close REAL, change REAL, volume REAL, value REAL,
  frequency REAL, individual_index REAL, weight_for_index REAL, offer_value REAL,
  offer_volume REAL, bid_value REAL, bid_volume REAL, listed_shares REAL,
  tradable_shares REAL, foreign_buy REAL, foreign_sell REAL
)
""")

DEFAULT_TICKERS = [
    "BBCA", "BBRI", "BMRI", "BBNI", "TLKM", "ASII", "ADRO", "AKRA",
    "ARNA", "SIDO", "MPMX", "TSPC", "SSMS", "BJTM", "ICBP", "INDF",
    "UNTR", "PTBA", "ITMG", "PGAS", "AMRT", "KLBF", "CPIN", "BRIS"
]

def fetch_from_idx():
    url = "https://idx.co.id"
    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        "Referer": "https://idx.co.id"
    }
    res = requests.get(url, headers=headers, timeout=15)
    if res.status_code != 200:
        raise Exception(f"Status {res.status_code}")
    data = res.json().get("data", [])
    if not data:
        raise Exception("Kosong")
    return [item["Code"] for item in data if item.get("Code")]

def update_via_yahoo(tickers):
    today_ts = int(datetime.datetime.now().replace(hour=0, minute=0, second=0, microsecond=0).timestamp() * 1000)
    for code in tickers:
        try:
            tk = yf.Ticker(f"{code}.JK")
            info = tk.info or {}
            hist = tk.history(period="1y")
            if hist.empty:
                continue

            close_now = float(hist["Close"].iloc[-1])
            prev_close = float(hist["Close"].iloc[-2]) if len(hist) > 1 else close_now
            open_p = float(hist["Open"].iloc[-1])
            high_p = float(hist["High"].iloc[-1])
            low_p = float(hist["Low"].iloc[-1])
            vol = float(hist["Volume"].iloc[-1])

            def pct(days):
                if len(hist) > days:
                    old = float(hist["Close"].iloc[-days])
                    return ((close_now - old) / old) * 100 if old else 0
                return 0

            client.execute(
                """
                INSERT INTO stock_screener (
                    code, name, industry, sector, market_capital, total_revenue,
                    npm, per, pbv, roa, roe, der, week4_pc, week13_pc, week26_pc, week52_pc, status
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(code) DO UPDATE SET
                    name=excluded.name, sector=excluded.sector, industry=excluded.industry,
                    market_capital=excluded.market_capital, per=excluded.per, pbv=excluded.pbv,
                    roe=excluded.roe, roa=excluded.roa, der=excluded.der,
                    week4_pc=excluded.week4_pc, week13_pc=excluded.week13_pc,
                    week26_pc=excluded.week26_pc, week52_pc=excluded.week52_pc
                """,
                [
                    code, info.get("longName", code), info.get("industry", "General"),
                    info.get("sector", "Other"), float(info.get("marketCap") or 0),
                    float(info.get("totalRevenue") or 0), float((info.get("profitMargins") or 0) * 100),
                    float(info.get("trailingPE") or 0), float(info.get("priceToBook") or 0),
                    float((info.get("returnOnAssets") or 0) * 100),
                    float((info.get("returnOnEquity") or 0) * 100),
                    float(info.get("debtToEquity") or 0),
                    pct(20), pct(65), pct(130), pct(250), "Active"
                ]
            )

            client.execute(
                """
                INSERT INTO stock_summary (
                    id, date, stock_code, stock_name, previous, price_open,
                    price_high, price_low, price_close, change, volume, value
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET
                    price_close=excluded.price_close, change=excluded.change, volume=excluded.volume
                """,
                [
                    f"{code}_{today_ts}", today_ts, code, info.get("longName", code),
                    prev_close, open_p, high_p, low_p, close_now, close_now - prev_close, vol, close_now * vol
                ]
            )
            print(f"[OK] {code}: {close_now}")
            time.sleep(0.3)
        except Exception as e:
            print(f"[SKIP] {code}: {e}")

if __name__ == "__main__":
    try:
        idx_tickers = fetch_from_idx()
        update_via_yahoo(idx_tickers[:80])
    except Exception:
        update_via_yahoo(DEFAULT_TICKERS)
    client.close()

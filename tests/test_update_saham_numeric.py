import ast
import math
import pathlib
import sqlite3
import unittest

SOURCE = pathlib.Path("update_saham.py").read_text(encoding="utf-8")
TREE = ast.parse(SOURCE)
NODES = [
    node for node in TREE.body
    if isinstance(node, ast.FunctionDef) and node.name in {"finite_float", "optional_finite_float", "safe_ratio", "div_months_json"}
]
MODULE = ast.Module(body=NODES, type_ignores=[])
NAMESPACE = {"math": math, "json": __import__("json")}
exec(compile(MODULE, "update_saham.py", "exec"), NAMESPACE)
finite_float = NAMESPACE["finite_float"]
safe_ratio = NAMESPACE["safe_ratio"]
optional_finite_float = NAMESPACE["optional_finite_float"]
div_months_json = NAMESPACE["div_months_json"]


class FiniteFloatTests(unittest.TestCase):
    def test_valid_number(self):
        self.assertEqual(finite_float(12.5), 12.5)

    def test_numeric_string(self):
        self.assertEqual(finite_float("123.4"), 123.4)

    def test_none_uses_default(self):
        self.assertEqual(finite_float(None), 0.0)
        self.assertEqual(finite_float(None, -1), -1)

    def test_nan_and_infinity_use_default(self):
        for value in (float("nan"), float("inf"), float("-inf")):
            self.assertEqual(finite_float(value), 0.0)

    def test_invalid_text_uses_default(self):
        self.assertEqual(finite_float("not-a-number", 7), 7)

    def test_overflow_uses_default(self):
        self.assertEqual(finite_float(10**10000, 9), 9)

    def test_optional_values_preserve_missing_as_none(self):
        self.assertEqual(optional_finite_float(12.5), 12.5)
        self.assertIsNone(optional_finite_float(None))
        self.assertIsNone(optional_finite_float(float("nan")))
        self.assertIsNone(optional_finite_float(float("inf")))

    def test_safe_ratio_handles_zero_and_overflow(self):
        self.assertEqual(safe_ratio(10, 0), 0.0)
        self.assertEqual(safe_ratio(10**308, 1e-308), 0.0)
        self.assertEqual(safe_ratio(12, 3), 4.0)

    def test_safe_ratio_handles_invalid_inputs(self):
        self.assertEqual(safe_ratio(float("nan"), 2, 5), 5)
        self.assertEqual(safe_ratio(10, None, 7), 7)

    def test_missing_dividend_months_bind_sql_null(self):
        self.assertIsNone(div_months_json(None))
        self.assertEqual(div_months_json([1, 7]), "[1, 7]")


def extract_upsert_sql(table_name):
    for node in ast.walk(TREE):
        if not isinstance(node, ast.Call) or not isinstance(node.func, ast.Attribute):
            continue
        if node.func.attr != "execute" or not node.args:
            continue
        query = node.args[0]
        if isinstance(query, ast.Constant) and isinstance(query.value, str):
            if f"INSERT INTO {table_name}" in query.value:
                return query.value
    raise AssertionError(f"Upsert SQL for {table_name} not found")


class UpsertIntegrationTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.db.execute("""
            CREATE TABLE stock_screener (
                code TEXT PRIMARY KEY, name TEXT, industry TEXT, sector TEXT,
                market_capital REAL, per REAL, pbv REAL, roe REAL, roa REAL, npm REAL, der REAL,
                eps REAL, bvps REAL, dps REAL, div_yield REAL, div_months TEXT,
                fair_value REAL, entry_price REAL, mos_pct REAL,
                week4_pc REAL, week26_pc REAL, week52_pc REAL, status TEXT
            )
        """)
        self.db.execute("""
            CREATE TABLE stock_summary (
                id TEXT PRIMARY KEY, date REAL NOT NULL, stock_code TEXT NOT NULL, stock_name TEXT,
                price_open REAL, price_high REAL, price_low REAL, price_close REAL,
                change REAL, volume REAL, value REAL
            )
        """)

    def tearDown(self):
        self.db.close()

    def test_missing_fundamentals_do_not_erase_existing_values(self):
        sql = extract_upsert_sql("stock_screener")
        initial = (
            "ABCD", "Company", "Industry", "Sector", 1000000, 10, 1.2, 15, 8, 5, 50,
            100, 800, 25, 3, "[1, 7]", 900, 675, 10, 2, 4, 6, "Active"
        )
        missing_refresh = (
            "ABCD", "Company Updated", "Industry", "Sector", None, None, None, None, None, None, None,
            None, None, None, None, None, None, None, None, None, None, None, "Active"
        )
        self.db.execute(sql, initial)
        self.db.execute(sql, missing_refresh)
        row = self.db.execute(
            "SELECT market_capital, per, pbv, roe, eps, bvps, dps, div_months, "
            "fair_value, entry_price, mos_pct, week4_pc, week26_pc, week52_pc "
            "FROM stock_screener WHERE code='ABCD'"
        ).fetchone()
        self.assertEqual(row, (1000000, 10, 1.2, 15, 100, 800, 25, "[1, 7]", 900, 675, 10, 2, 4, 6))
        self.assertEqual(self.db.execute("SELECT name FROM stock_screener").fetchone()[0], "Company Updated")

    def test_daily_summary_refresh_keeps_unavailable_ohlcv(self):
        sql = extract_upsert_sql("stock_summary")
        initial = ("ABCD_1", 1, "ABCD", "Company", 100, 110, 90, 105, 5, 1000, 105000)
        refresh = ("ABCD_1", 1, "ABCD", "Company", None, None, None, 108, 3, None, None)
        self.db.execute(sql, initial)
        self.db.execute(sql, refresh)
        row = self.db.execute(
            "SELECT price_open, price_high, price_low, price_close, change, volume, value "
            "FROM stock_summary WHERE id='ABCD_1'"
        ).fetchone()
        self.assertEqual(row, (100, 110, 90, 108, 3, 1000, 105000))


FUND_SOURCE = pathlib.Path("update_fundamental.py").read_text(encoding="utf-8")
FUND_TREE = ast.parse(FUND_SOURCE)
FUND_HELPERS = [
    node for node in FUND_TREE.body
    if isinstance(node, ast.FunctionDef) and node.name in {"optional_finite_float", "has_usable_fundamental_data", "ambil"}
]
FUND_BARIS = next(node for node in FUND_TREE.body if isinstance(node, ast.Assign) and any(isinstance(t, ast.Name) and t.id == "BARIS" for t in node.targets))
FUND_NAMESPACE = {"math": math}
exec(compile(ast.Module(body=[FUND_BARIS, *FUND_HELPERS], type_ignores=[]), "update_fundamental.py", "exec"), FUND_NAMESPACE)
fund_optional_float = FUND_NAMESPACE["optional_finite_float"]
has_usable_fundamental_data = FUND_NAMESPACE["has_usable_fundamental_data"]
ambil_fundamental = FUND_NAMESPACE["ambil"]
BARIS = FUND_NAMESPACE["BARIS"]


def extract_fund_upsert(table_name):
    for node in ast.walk(FUND_TREE):
        if not isinstance(node, ast.Call) or not isinstance(node.func, ast.Attribute):
            continue
        if node.func.attr != "execute" or not node.args:
            continue
        query = node.args[0]
        if isinstance(query, ast.Constant) and isinstance(query.value, str):
            if f"INSERT INTO {table_name}" in query.value:
                return query.value
    raise AssertionError(f"Upsert SQL for {table_name} not found")


class FundamentalUpdaterTests(unittest.TestCase):
    def test_empty_mapped_fundamentals_are_not_counted_as_usable_data(self):
        self.assertFalse(has_usable_fundamental_data({"pendapatan": None, "laba_bersih": None}))
        self.assertTrue(has_usable_fundamental_data({"pendapatan": 100, "laba_bersih": None}))
        self.assertTrue(has_usable_fundamental_data({"pendapatan": 0, "laba_bersih": None}))

    def test_optional_finite_float_rejects_non_finite_and_invalid_values(self):
        self.assertEqual(fund_optional_float("12.5"), 12.5)
        for value in (None, float("nan"), float("inf"), float("-inf"), "invalid", 10**10000):
            self.assertIsNone(fund_optional_float(value))

    def test_annual_fundamentals_null_refresh_preserves_existing_values(self):
        db = sqlite3.connect(":memory:")
        self.addCleanup(db.close)
        db.execute("""CREATE TABLE fund_tahunan (
            kode TEXT, tahun INTEGER, pendapatan REAL, laba_bersih REAL, ebit REAL, dna REAL,
            ebitda REAL, cfo REAL, capex REAL, ekuitas REAL, utang REAL, kas REAL, saham REAL,
            sumber TEXT, diambil TEXT, PRIMARY KEY(kode, tahun))""")
        sql = extract_fund_upsert("fund_tahunan")
        old = ("ABCD", 2025, 1000, 100, 120, 20, 140, 90, -10, 500, 200, 50, 100, "old")
        new = ("ABCD", 2025, None, None, None, None, None, None, None, None, None, None, None, "new")
        db.execute(sql, old)
        db.execute(sql, new)
        row = db.execute("SELECT pendapatan, laba_bersih, cfo, ekuitas, saham, diambil FROM fund_tahunan").fetchone()
        self.assertEqual(row, (1000, 100, 90, 500, 100, "new"))

    def test_dividend_null_refresh_preserves_existing_amount(self):
        db = sqlite3.connect(":memory:")
        self.addCleanup(db.close)
        db.execute("""CREATE TABLE fund_dividen (
            kode TEXT, tanggal TEXT, jumlah REAL, sumber TEXT, diambil TEXT,
            PRIMARY KEY(kode, tanggal))""")
        sql = extract_fund_upsert("fund_dividen")
        db.execute(sql, ("ABCD", "2026-05-01", 25, "old"))
        db.execute(sql, ("ABCD", "2026-05-01", None, "new"))
        self.assertEqual(db.execute("SELECT jumlah FROM fund_dividen").fetchone()[0], 25)


MONTHLY_SOURCE = pathlib.Path("update_harga_bulanan.py").read_text(encoding="utf-8")
MONTHLY_TREE = ast.parse(MONTHLY_SOURCE)
MONTHLY_HELPER = next(
    node for node in MONTHLY_TREE.body
    if isinstance(node, ast.FunctionDef) and node.name == "optional_finite_float"
)
MONTHLY_NAMESPACE = {"math": math}
exec(compile(ast.Module(body=[MONTHLY_HELPER], type_ignores=[]), "update_harga_bulanan.py", "exec"), MONTHLY_NAMESPACE)
monthly_optional_float = MONTHLY_NAMESPACE["optional_finite_float"]


class MonthlyPriceSafetyTests(unittest.TestCase):
    def test_only_positive_finite_monthly_prices_are_accepted(self):
        self.assertEqual(monthly_optional_float(125.5), 125.5)
        for value in (None, 0, -1, float("nan"), float("inf"), float("-inf"), "invalid", 10**10000):
            self.assertIsNone(monthly_optional_float(value))


class FakeYahooFrame:
    def __init__(self, rows, columns=None):
        self.rows = rows
        self.empty = not bool(rows)
        self.index = list(rows.keys())
        self.columns = columns if columns is not None else ["2025-12-31"]
        self.loc = self

    def __getitem__(self, key):
        row, column = key
        return self.rows[row]


class YahooFundamentalMappingTests(unittest.TestCase):
    def test_income_statement_aliases_map_to_expected_metrics(self):
        frame = FakeYahooFrame({
            "Total Revenue": 1200,
            "Net Income Common Stockholders": 125,
            "Operating Income": 180,
            "Reconciled Depreciation": 35,
            "EBITDA": 215,
        })
        self.assertEqual(ambil_fundamental(frame, BARIS["pendapatan"], "2025-12-31"), 1200)
        self.assertEqual(ambil_fundamental(frame, BARIS["laba_bersih"], "2025-12-31"), 125)
        self.assertEqual(ambil_fundamental(frame, BARIS["ebit"], "2025-12-31"), 180)
        self.assertEqual(ambil_fundamental(frame, BARIS["dna"], "2025-12-31"), 35)
        self.assertEqual(ambil_fundamental(frame, BARIS["ebitda"], "2025-12-31"), 215)

    def test_cashflow_and_balance_sheet_aliases_map(self):
        cashflow = FakeYahooFrame({
            "Operating Cash Flow": 210,
            "Capital Expenditure": -45,
        })
        balance = FakeYahooFrame({
            "Stockholders Equity": 800,
            "Total Debt": 250,
            "Cash Cash Equivalents And Short Term Investments": 100,
            "Ordinary Shares Number": 500,
        })
        self.assertEqual(ambil_fundamental(cashflow, BARIS["cfo"], "2025-12-31"), 210)
        self.assertEqual(ambil_fundamental(cashflow, BARIS["capex"], "2025-12-31"), -45)
        self.assertEqual(ambil_fundamental(balance, BARIS["ekuitas"], "2025-12-31"), 800)
        self.assertEqual(ambil_fundamental(balance, BARIS["utang"], "2025-12-31"), 250)
        self.assertEqual(ambil_fundamental(balance, BARIS["kas"], "2025-12-31"), 100)
        self.assertEqual(ambil_fundamental(balance, BARIS["saham"], "2025-12-31"), 500)

    def test_missing_or_non_finite_yahoo_rows_become_none(self):
        frame = FakeYahooFrame({"Total Revenue": float("nan")})
        self.assertIsNone(ambil_fundamental(frame, BARIS["pendapatan"], "2025-12-31"))
        self.assertIsNone(ambil_fundamental(frame, ["Unknown Yahoo Row"], "2025-12-31"))
        self.assertIsNone(ambil_fundamental(frame, BARIS["pendapatan"], "2024-12-31"))
        self.assertIsNone(ambil_fundamental(None, BARIS["pendapatan"], "2025-12-31"))



class FakeYahooDividendSeries:
    def __init__(self, items):
        self._items = items
        self.empty = not bool(items)

    def items(self):
        return self._items


class FakeYahooTicker:
    def __init__(self, financials, balance_sheet, cashflow, dividends):
        self.financials = financials
        self.balance_sheet = balance_sheet
        self.cashflow = cashflow
        self.dividends = dividends


class FakeYahooClient:
    def __init__(self, ticker):
        self.ticker = ticker

    def Ticker(self, symbol):
        self.symbol = symbol
        return self.ticker


class FakeFundamentalDB:
    def __init__(self):
        self.calls = []

    def execute(self, sql, args=None):
        self.calls.append((sql, args))


def run_mocked_fundamental_process(ticker):
    import datetime
    process_node = next(
        node for node in FUND_TREE.body
        if isinstance(node, ast.FunctionDef) and node.name == "proses"
    )
    namespace = {
        "datetime": datetime,
        "BARIS": BARIS,
        "ambil": ambil_fundamental,
        "has_usable_fundamental_data": has_usable_fundamental_data,
        "optional_finite_float": fund_optional_float,
        "yf": FakeYahooClient(ticker),
        "client": FakeFundamentalDB(),
        "print": lambda *args, **kwargs: None,
    }
    exec(compile(ast.Module(body=[process_node], type_ignores=[]), "update_fundamental.py", "exec"), namespace)
    result = namespace["proses"]("TST")
    return result, namespace["client"]


class YahooOfflineProcessSimulationTests(unittest.TestCase):
    def test_mock_yahoo_ticker_writes_annual_metrics_and_positive_dividend(self):
        import datetime
        period = datetime.datetime(2025, 12, 31)
        ticker = FakeYahooTicker(
            FakeYahooFrame({
                "Total Revenue": 1500,
                "Net Income Common Stockholders": 150,
                "Operating Income": 210,
                "Reconciled Depreciation": 30,
                "EBITDA": 240,
            }, columns=[period]),
            FakeYahooFrame({
                "Stockholders Equity": 900,
                "Total Debt": 200,
                "Cash Cash Equivalents And Short Term Investments": 80,
                "Ordinary Shares Number": 600,
            }, columns=[period]),
            FakeYahooFrame({
                "Operating Cash Flow": 190,
                "Capital Expenditure": -35,
            }, columns=[period]),
            FakeYahooDividendSeries([(datetime.date(2025, 5, 20), 12.5)]),
        )
        tahun, db = run_mocked_fundamental_process(ticker)
        self.assertEqual(tahun, 1)
        self.assertEqual(len(db.calls), 2)
        annual_args = db.calls[0][1]
        self.assertEqual(annual_args[:13], [
            "TST", 2025, 1500, 150, 210, 30, 240, 190, -35, 900, 200, 80, 600
        ])
        self.assertEqual(db.calls[1][1][:3], ["TST", "2025-05-20", 12.5])

    def test_mock_yahoo_ticker_rejects_unmapped_year_without_writing(self):
        import datetime
        period = datetime.datetime(2025, 12, 31)
        unmapped = FakeYahooFrame({"Unmapped Yahoo Row": 1}, columns=[period])
        ticker = FakeYahooTicker(unmapped, unmapped, unmapped, FakeYahooDividendSeries([]))
        with self.assertRaisesRegex(ValueError, "tidak ada tahun"):
            run_mocked_fundamental_process(ticker)

if __name__ == "__main__":
    unittest.main()

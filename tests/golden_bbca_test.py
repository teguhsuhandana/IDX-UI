"""Assertions for the BBCA FY2024 official-report golden fixture."""
import json
import unittest
from pathlib import Path

FIXTURE = Path(__file__).parent / "fixtures" / "bbca_fy2024_official.json"

class BbcaFy2024GoldenTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.data = json.loads(FIXTURE.read_text(encoding="utf-8"))

    def test_period_and_provenance_are_explicit(self):
        d = self.data
        self.assertEqual(d["ticker"], "BBCA")
        self.assertEqual(d["fiscal_period_end"], "2024-12-31")
        self.assertEqual(d["currency"], "IDR")
        self.assertEqual(d["scale"], "million")
        self.assertEqual(d["statement_basis"], "consolidated")
        self.assertEqual(d["audit_status"], "audited")

    def test_parent_and_total_values_are_not_conflated(self):
        f = self.data["annual_financials"]
        self.assertEqual(f["net_income_total"], 54_851_274)
        self.assertEqual(f["net_income_attributable_to_parent"], 54_836_305)
        self.assertNotEqual(f["net_income_total"], f["net_income_attributable_to_parent"])
        self.assertEqual(f["total_equity"], 262_835_087)
        self.assertEqual(f["parent_equity"], 262_640_621)
        self.assertNotEqual(f["total_equity"], f["parent_equity"])

    def test_bank_metrics_keep_car_scope_conflict_explicit(self):
        m = self.data["bank_metrics"]
        self.assertEqual(m["roe_pct"], 24.6)
        self.assertEqual(m["nim_pct"], 5.8)
        self.assertEqual(m["npl_gross_pct"], 1.8)
        self.assertEqual(m["ldr_pct"], 78.4)
        self.assertEqual(m["car_status"], "SCOPE_CONFLICT_REQUIRES_RECONCILIATION")
        self.assertIsNone(m["cost_of_credit_pct"])
        self.assertEqual(m["net_income_parent"], 54_836_305)
        self.assertEqual(m["parent_equity"], 262_640_621)
        self.assertEqual(m["validasi"]["car_pct"], "MISSING_SOURCE")
        self.assertEqual(m["validasi"]["cost_of_credit_pct"], "MISSING_SOURCE")
        f = self.data["annual_financials"]
        self.assertEqual(f["total_liabilities"], 1_177_403_108)
        self.assertEqual(f["temporary_syirkah_funds"], 9_063_133)
        self.assertEqual(f["total_liabilities_and_temporary_syirkah_funds"], 1_186_466_241)

    def test_no_xbrl_reconciliation_is_claimed(self):
        self.assertEqual(
            self.data["validation_status"],
            "OFFICIAL_REPORT_GOLDEN_FIXTURE; XBRL ZIP reconciliation pending",
        )

if __name__ == "__main__":
    unittest.main()

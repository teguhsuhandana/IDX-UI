import ast
import math
import pathlib
import unittest

SOURCE = pathlib.Path("update_saham.py").read_text(encoding="utf-8")
TREE = ast.parse(SOURCE)
NODES = [
    node for node in TREE.body
    if isinstance(node, ast.FunctionDef) and node.name in {"finite_float", "optional_finite_float", "safe_ratio"}
]
MODULE = ast.Module(body=NODES, type_ignores=[])
NAMESPACE = {"math": math}
exec(compile(MODULE, "update_saham.py", "exec"), NAMESPACE)
finite_float = NAMESPACE["finite_float"]
safe_ratio = NAMESPACE["safe_ratio"]
optional_finite_float = NAMESPACE["optional_finite_float"]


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


if __name__ == "__main__":
    unittest.main()

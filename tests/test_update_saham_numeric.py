import ast
import math
import pathlib
import unittest

SOURCE = pathlib.Path("update_saham.py").read_text(encoding="utf-8")
TREE = ast.parse(SOURCE)
NODE = next(
    node for node in TREE.body
    if isinstance(node, ast.FunctionDef) and node.name == "finite_float"
)
MODULE = ast.Module(body=[NODE], type_ignores=[])
NAMESPACE = {"math": math}
exec(compile(MODULE, "update_saham.py", "exec"), NAMESPACE)
finite_float = NAMESPACE["finite_float"]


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


if __name__ == "__main__":
    unittest.main()

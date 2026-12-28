"""The test households, their expected results, and what counts as a match.

Shared by the native tests (test_native.py) and the WASM run (wasm/run.mjs runs `main` inside
Pyodide), so both hold the engine to the same answer.

Copyright (C) 2026 Nominigan Financial Group. GPL-3.0-or-later; see LICENSE.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
HOUSEHOLDS = HERE / "households"
EXPECTED = HERE / "expected"

TODAY = "2026-12-01"   # the plans start here, whatever day the tests run
DOLLARS = 1.0          # amounts match to the dollar
HEADLINE = ("spending_level", "legacy", "total_spending")
SKIP = {"seconds"}     # varies run to run


def setup_path() -> None:
    """Put the engine and the web entry point first on the path."""
    for p in (ROOT / "py", ROOT / "engine" / "bowl" / "src", ROOT / "engine"):
        s = str(p)
        if s not in sys.path:
            sys.path.insert(0, s)


def households() -> list[Path]:
    """Household files (*.toml) and the planner form's inputs (*.json)."""
    return sorted([*HOUSEHOLDS.glob("*.toml"), *HOUSEHOLDS.glob("*.json")])


def run(path: Path) -> dict:
    setup_path()
    from wbowl import solve, solve_lite

    text = path.read_text(encoding="utf-8")
    if path.suffix == ".json":
        return solve_lite(json.loads(text), today=TODAY)
    return solve(text, today=TODAY)


def differences(expected, got, where: str = "") -> list[str]:
    """Every place `got` differs from `expected`: numbers by more than a dollar, anything else at all."""
    out: list[str] = []
    if isinstance(expected, dict) and isinstance(got, dict):
        for k in sorted(set(expected) | set(got)):
            if k in SKIP:
                continue
            w = f"{where}.{k}" if where else k
            if k not in got:
                out.append(f"{w}: missing")
            elif k not in expected:
                out.append(f"{w}: not expected ({got[k]!r})")
            else:
                out += differences(expected[k], got[k], w)
    elif isinstance(expected, list) and isinstance(got, list):
        if len(expected) != len(got):
            out.append(f"{where}: {len(got)} items, expected {len(expected)}")
        else:
            for i, (e, g) in enumerate(zip(expected, got)):
                out += differences(e, g, f"{where}[{i}]")
    elif isinstance(expected, (int, float)) and isinstance(got, (int, float)) \
            and not isinstance(expected, bool) and not isinstance(got, bool):
        if abs(expected - got) > DOLLARS:
            out.append(f"{where}: {got:,.2f}, expected {expected:,.2f}")
    elif expected != got:
        out.append(f"{where}: {got!r}, expected {expected!r}")
    return out


def expected_for(path: Path) -> dict | None:
    p = EXPECTED / f"{path.stem}.json"
    return json.loads(p.read_text()) if p.exists() else None


def main() -> dict:
    """Solve every household and compare: what the WASM run reports back to Node."""
    report = {}
    for path in households():
        got = run(path)
        exp = expected_for(path)
        diffs = ["no expected result; run make expected"] if exp is None else differences(exp, got)
        report[path.stem] = {
            "status": got["status"],
            "seconds": got["seconds"],
            "iterations": got["iterations"],
            "headline": {k: got.get("summary", {}).get(k) for k in HEADLINE},
            "differences": diffs,
        }
    return report

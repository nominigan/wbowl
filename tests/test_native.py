"""The engine, natively, on every test household: the answer matches tests/expected/.

    make test                  check
    make expected              write tests/expected/ from this run (after a deliberate change)
"""

import json
import os

import pytest

import check

HOUSEHOLDS = check.households()


@pytest.mark.parametrize("path", HOUSEHOLDS, ids=[p.stem for p in HOUSEHOLDS])
def test_household(path):
    got = check.run(path)
    assert got["status"] == "solved", got
    assert got["converged"], "the loop did not settle"
    if os.environ.get("WBOWL_WRITE_EXPECTED"):
        check.EXPECTED.mkdir(exist_ok=True)
        keep = {k: v for k, v in got.items() if k not in check.SKIP}
        (check.EXPECTED / f"{path.stem}.json").write_text(json.dumps(keep, indent=1, sort_keys=True) + "\n")
        return
    exp = check.expected_for(path)
    assert exp is not None, "no expected result; run make expected"
    assert check.differences(exp, got) == []


def test_no_outside_imports():
    """The engine loads without Owl's Plan and its heavy imports (plotting, pydantic, openpyxl)."""
    import sys

    check.run(HOUSEHOLDS[0])
    heavy = {"matplotlib", "plotly", "pydantic", "openpyxl", "scipy", "seaborn"}
    assert heavy.isdisjoint(m.split(".")[0] for m in sys.modules)


def test_the_page_offers_the_engines_index_options():
    """site/planner/info.js lists the cash-balance options by hand; they must be the engine's, in order."""
    import re
    from pathlib import Path

    js = (Path(__file__).parents[1] / "site/planner/info.js").read_text()
    block = js[js.index("export const INDEX_OPTIONS"):js.index("];", js.index("export const INDEX_OPTIONS"))]
    ours = re.findall(r'^\s*\["([^"]+)",', block, re.M)
    import wbowl

    assert ours == wbowl.choices()["index_options"]


def test_the_normal_retirement_age_comes_from_the_rules():
    """62 for participants before 2015-12-31, 65 from then on (Net Plan Brochure)."""
    import wbowl

    assert wbowl.choices()["normal_age"] == {"age": 62, "later_age": 65, "later_from": "2015-12-31"}

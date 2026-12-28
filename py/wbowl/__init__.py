"""wbowl: the web entry point to the bowl engine.

What the browser (through Pyodide) and the tests call alike, plain JSON-ready values in and out:

    solve(household)     a household file (TOML text or its dict): the plan
    solve_lite(lite)     the planner form's inputs (bowl.lite): the plan
    choices()            what the form offers: states, statuses, the cash-balance options

The engine itself is in engine/, generated from bowl; nothing here changes how a plan is solved.

Copyright (C) 2026 Nominigan Financial Group. GPL-3.0-or-later; see LICENSE.
"""

from __future__ import annotations

import time
import tomllib
from datetime import date, datetime

import numpy as np

__version__ = "0.1.0"


def plain(x):
    """JSON-ready copies: numpy to Python, dates to ISO text, NaN to None."""
    if isinstance(x, dict):
        return {str(k): plain(v) for k, v in x.items()}
    if isinstance(x, (list, tuple)):
        return [plain(v) for v in x]
    if isinstance(x, np.ndarray):
        return plain(x.tolist())
    if isinstance(x, np.integer):
        return int(x)
    if isinstance(x, (np.floating, float)):
        return None if np.isnan(x) else float(x)
    if isinstance(x, np.bool_):
        return bool(x)
    if isinstance(x, (date, datetime)):
        return x.isoformat()
    return x


def engine_versions() -> dict:
    """The versions the answer rests on: the engine copy, Owl, and the HiGHS solver."""
    import highspy
    import owlplanner

    return {"wbowl": __version__, "owl": owlplanner.__version__, "highs": highspy.Highs().version()}


def choices() -> dict:
    """What the form offers, from the engine itself so the two cannot disagree."""
    from bowl import lite
    from owlplanner.tax_state import valid_states

    states = valid_states() if callable(valid_states) else valid_states
    return plain({"lite_version": lite.VERSION, "states": sorted(states), "statuses": lite.STATUSES,
                  "survivor": lite.SURVIVOR, "objectives": lite.OBJECTIVES,
                  "index_options": lite.index_options(), "normal_age": normal_age(),
                  "versions": engine_versions()})


def normal_age() -> dict:
    """The Net Plan's Normal Retirement Age by date of joining the plan, from the engine's rules."""
    from bowl.rules import Rules

    db = Rules.load().db
    later = db.get("normal_age_later") or {}
    return {"age": db["normal_age"], "later_age": later.get("age", db["normal_age"]),
            "later_from": later.get("from_plan_entry", "9999-12-31")}


def _today(today) -> date | None:
    return date.fromisoformat(today) if isinstance(today, str) else today


def solve(household: str | dict, today: str | date | None = None, ltcg: str = "loop") -> dict:
    """Solve one household file and return the plan.

    `household` is the text of a household file (TOML) or the dict it reads to. `today` fixes the
    date the plan starts from (ISO text or a date), so a test gives the same answer every day.
    Loop mode is the default: exact mode solves integer programs that take minutes, too long for
    a browser. A file bowl cannot read comes back as status "invalid" with its errors.
    """
    from bowl.clientfile import ClientFileError, parse_client
    from bowl.program import Options, solve_client
    from bowl.scenarios import plan_table, summarize

    raw = tomllib.loads(household) if isinstance(household, str) else household
    t0 = time.perf_counter()
    try:
        client = parse_client(raw, today=_today(today))
    except ClientFileError as e:
        return plain({"status": "invalid", "errors": list(e.errors), "versions": engine_versions()})
    res = solve_client(client, options=Options(ltcg=ltcg))
    seconds = time.perf_counter() - t0

    out = {
        "status": res.status,
        "converged": bool(res.converged),
        "iterations": int(res.iterations),
        "seconds": seconds,
        "people": [p.key for p in client.people],
        "warnings": list(client.warnings),
        "followups": list(client.followups),
        "flags": list(res.flags),
    }
    if res.ok and res.program is not None:
        out["summary"] = summarize(res.program.pr, res)
        out["years"] = plan_table(res).to_dict("list")       # today's dollars, one entry per year
    out["versions"] = engine_versions()
    return plain(out)


def solve_lite(lite: dict, today: str | date | None = None) -> dict:
    """Solve the planner form's inputs. Inputs that cannot make a household come back as status
    "invalid", with `problems` keyed by the form's field paths."""
    from bowl.lite import LiteError, to_household

    t = _today(today)
    try:
        raw = to_household(lite, today=t)
    except LiteError as e:
        return plain({"status": "invalid", "problems": e.problems, "versions": engine_versions()})
    return solve(raw, today=t)

#!/usr/bin/env python3
"""Pack the engine and the entry point into site/planner/engine.zip, which the page's worker
unpacks into Pyodide. Generated (make bundle); not in the repository.

Copyright (C) 2026 Nominigan Financial Group. GPL-3.0-or-later; see LICENSE.
"""

import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "site" / "planner" / "engine.zip"
TREES = ("engine", "py")


def main() -> int:
    files = sorted(p for t in TREES for p in (ROOT / t).rglob("*")
                   if p.is_file() and "__pycache__" not in p.parts)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(OUT, "w", zipfile.ZIP_DEFLATED) as z:
        for p in files:
            info = zipfile.ZipInfo(str(p.relative_to(ROOT)), date_time=(2026, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            z.writestr(info, p.read_bytes())       # fixed dates: the same files make the same zip
    print(f"site/planner/engine.zip: {len(files)} files, {OUT.stat().st_size / 1024:.0f} KB")
    return 0


if __name__ == "__main__":
    sys.exit(main())

#!/usr/bin/env python3
"""Put a pinned Pyodide into site/pyodide/, with only the packages wbowl needs.

    python tools/fetch_pyodide.py

The site serves Pyodide itself, so a visitor's browser asks nothing of any other server. The full
release (about 320 MB) is downloaded once into ~/.cache/wbowl/ (or $WBOWL_CACHE), checked against
the digest GitHub publishes for it, and only Pyodide's core (CORE) and the packages listed in NEEDED,
with everything they depend on, are unpacked. site/pyodide/ is not in the repository; CI runs this too.

Copyright (C) 2026 Nominigan Financial Group. GPL-3.0-or-later; see LICENSE.
"""

from __future__ import annotations

import hashlib
import json
import os
import shutil
import sys
import tarfile
import urllib.request
from pathlib import Path

VERSION = "314.0.8"
SHA256 = "ce4ac9b450c22b1cee278ddda7c12ee5b83acb1f967d0675fff189be6739e574"
URL = f"https://github.com/pyodide/pyodide/releases/download/{VERSION}/pyodide-{VERSION}.tar.bz2"
NEEDED = ["numpy", "pandas", "highspy"]
# The runtime itself: the loader, the interpreter, the standard library and the package index.
CORE = {"pyodide.mjs", "pyodide.js", "pyodide.asm.mjs", "pyodide.asm.wasm", "python_stdlib.zip",
        "pyodide-lock.json", "package.json"}

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / "site" / "pyodide"
CACHE = Path(os.environ.get("WBOWL_CACHE", Path.home() / ".cache" / "wbowl"))


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for block in iter(lambda: fh.read(1 << 20), b""):
            h.update(block)
    return h.hexdigest()


def fetch() -> Path:
    tarball = CACHE / f"pyodide-{VERSION}.tar.bz2"
    if tarball.exists() and sha256(tarball) == SHA256:
        return tarball
    CACHE.mkdir(parents=True, exist_ok=True)
    part = tarball.with_suffix(".part")
    print(f"downloading {URL}")
    with urllib.request.urlopen(URL) as r, open(part, "wb") as fh:
        shutil.copyfileobj(r, fh, 1 << 20)
    got = sha256(part)
    if got != SHA256:
        part.unlink()
        sys.exit(f"pyodide {VERSION}: digest {got} does not match the pinned {SHA256}")
    part.rename(tarball)
    return tarball


def closure(lock: dict, names: list[str]) -> set[str]:
    """The packages named, and everything they depend on."""
    pkgs = lock["packages"]
    seen: set[str] = set()
    todo = list(names)
    while todo:
        n = todo.pop()
        if n in seen:
            continue
        if n not in pkgs:
            sys.exit(f"pyodide {VERSION} has no package {n!r}")
        seen.add(n)
        todo.extend(pkgs[n].get("depends", []))
    return seen


def main() -> int:
    stamp = DEST / ".wbowl-pyodide"
    want = f"{VERSION} {SHA256} {' '.join(NEEDED)}"
    if stamp.exists() and stamp.read_text() == want:
        print(f"site/pyodide/ already holds Pyodide {VERSION}")
        return 0

    tarball = fetch()
    with tarfile.open(tarball, "r:bz2") as tar:
        members = {m.name: m for m in tar.getmembers()}
        lock_file = tar.extractfile(members["pyodide/pyodide-lock.json"])
        assert lock_file is not None
        lock = json.load(lock_file)
        keep = closure(lock, NEEDED)
        wanted = {lock["packages"][n]["file_name"] for n in keep}

        if DEST.exists():
            shutil.rmtree(DEST)
        DEST.mkdir(parents=True)
        count = size = 0
        for name, m in members.items():
            if not m.isfile() or not name.startswith("pyodide/"):
                continue
            rel = name[len("pyodide/"):]
            if rel not in CORE and rel not in wanted:
                continue
            src = tar.extractfile(m)
            assert src is not None
            with src, open(DEST / rel, "wb") as out:
                shutil.copyfileobj(src, out)
            count += 1
            size += m.size

    stamp.write_text(want)
    print(f"site/pyodide/: Pyodide {VERSION}, {count} files, {size / 1048576:.1f} MB; "
          f"packages: {', '.join(sorted(keep))}")
    return 0


if __name__ == "__main__":
    sys.exit(main())

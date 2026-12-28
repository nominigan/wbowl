# wbowl: local checks. CI runs the same targets.
#
#   make venv        the native environment (.venv, Python 3.14 with Pyodide's library versions)
#   make test        the engine natively, against tests/expected/
#   make expected    rewrite tests/expected/ from a native run (after a deliberate change)
#   make pyodide     the pinned Pyodide and its packages into site/pyodide/
#   make test-wasm   the engine in WebAssembly (Pyodide under Node), against tests/expected/
#   make bundle      the engine into site/planner/engine.zip, for the page
#   make serve       the site at http://localhost:8000 (the planner at /planner/)
#   make check       test and test-wasm

PY     ?= .venv/bin/python
NODE   ?= node
PORT   ?= 8000

.PHONY: venv test expected pyodide bundle test-wasm serve check

# A stamp file marks the environment as built: .venv/bin/python is a link into uv's own Python,
# which touch would follow.
venv: .venv/.built
.venv/.built: requirements.txt
	rm -rf .venv && uv venv -q --python 3.14 .venv
	uv pip install -q --python .venv/bin/python -r requirements.txt
	touch $@

test: venv
	$(PY) -m pytest -q tests

expected: venv
	WBOWL_WRITE_EXPECTED=1 $(PY) -m pytest -q tests/test_native.py -k test_household

pyodide:
	python3 tools/fetch_pyodide.py

test-wasm: pyodide
	$(NODE) tests/wasm/run.mjs

bundle:
	python3 tools/bundle.py

serve: pyodide bundle
	python3 -m http.server $(PORT) --bind 127.0.0.1 --directory site

check: test test-wasm

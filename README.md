# wbowl

A retirement planner for World Bank staff that runs entirely in the browser, published at
<https://plan.nominigan.com>. Nothing you enter is sent anywhere: the optimization runs on your
own computer.

wbowl is the public, lighter version of the planning engine Nominigan Financial Group uses with
its clients. It is built on [Owl](https://github.com/mdlacasse/Owl), the open-source retirement
optimizer by Martin-D. Lacasse and contributors, and runs in the browser with
[Pyodide](https://pyodide.org) (Python compiled to WebAssembly) and the
[HiGHS](https://highs.dev) solver.

**Status:** the planner works at `/planner/`; the front page is a placeholder until it is
published.

## Layout

| Path | What it is |
|---|---|
| `engine/` | the planning engine and the parts of Owl it uses; generated, see `engine/UPSTREAM.toml` |
| `py/wbowl/` | the entry point the page calls: `solve(household)` |
| `site/` | the published website; `site/pyodide/` is fetched by `make pyodide` |
| `site/planner/` | the planner: the form, the charts, and the worker that runs the engine |
| `tests/` | made-up households, their expected results, the native and WebAssembly runs |
| `tools/fetch_pyodide.py` | the pinned Pyodide, with only the packages the engine needs |
| `.github/workflows/pages.yml` | runs the tests, then publishes `site/` on every push to `main` |

`engine/` is written by an export from the firm's own repository and is not edited here.

## Running the checks

Needs [uv](https://docs.astral.sh/uv/), Node 22 or later, and make.

```sh
make test        # the engine natively (Python 3.14, the library versions Pyodide has)
make test-wasm   # the same households in Pyodide under Node
make check       # both
make serve       # the site at http://localhost:8000, the planner at /planner/
```

Both runs compare every field of the result, to the dollar, with `tests/expected/`.

## Licence

The code is free software under the GNU General Public License, version 3 or (at your option)
any later version; see [LICENSE](LICENSE).

Not covered by the GPL:

- The fonts in `site/fonts/` (Fira Sans, Libre Caslon Text) are under the SIL Open Font
  License 1.1; their licences are alongside them.
- The Nominigan name, wordmark and logo are the firm's own and are not licensed for reuse.

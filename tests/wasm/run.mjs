// The engine in WebAssembly: Pyodide under Node solves every test household and compares the
// answer with tests/expected/, using the same check.py as the native tests.
//
//     make test-wasm
//
// Pyodide and its packages load from site/pyodide/ (make pyodide), the same files the website
// serves, so nothing is fetched from anywhere else. The repository is mounted read-only into
// Pyodide's file system at /wbowl.
//
// Copyright (C) 2026 Nominigan Financial Group. GPL-3.0-or-later; see LICENSE.

import path from "node:path";
import { fileURLToPath } from "node:url";
import { performance } from "node:perf_hooks";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const indexURL = path.join(root, "site", "pyodide") + path.sep;
const { loadPyodide } = await import(path.join(indexURL, "pyodide.mjs"));

const t0 = performance.now();
const py = await loadPyodide({ indexURL, stdout: () => {}, stderr: (s) => process.stderr.write(s + "\n") });
await py.loadPackage(["numpy", "pandas", "highspy"], { messageCallback: () => {} });
const loaded = performance.now();

py.FS.mkdir("/wbowl");
py.FS.mount(py.FS.filesystems.NODEFS, { root }, "/wbowl");
const report = JSON.parse(py.runPython(`
import json, sys
sys.path.insert(0, "/wbowl/tests")
import check
json.dumps({"python": sys.version.split()[0], "results": check.main()})
`));
const done = performance.now();

let failed = 0;
console.log(`Pyodide ${py.version}, Python ${report.python}: started in ${((loaded - t0) / 1000).toFixed(1)} s`);
for (const [name, r] of Object.entries(report.results)) {
  const ok = r.status === "solved" && r.differences.length === 0;
  if (!ok) failed += 1;
  const h = r.headline;
  const money = (x) => (x == null ? "-" : Math.round(x).toLocaleString("en-US"));
  console.log(`${ok ? "ok  " : "FAIL"} ${name}: ${r.status}, ${r.iterations} solves, ${r.seconds.toFixed(2)} s; ` +
              `spending ${money(h.spending_level)} a year, legacy ${money(h.legacy)}`);
  for (const d of r.differences) console.log(`       ${d}`);
}
console.log(`${Object.keys(report.results).length} households in ${((done - loaded) / 1000).toFixed(1)} s`);
process.exit(failed ? 1 : 0);

// The engine, in a Web Worker so the page stays responsive while a plan is solved.
// A module worker (Pyodide no longer runs in classic ones). Pyodide and its packages come from
// ../pyodide/, the engine from engine.zip, all on this site.
//
// Messages in:  {id, call: "choices" | "solve_lite", args: [...]}
// Messages out: {progress: text} while starting; {id, ok: true, value} or {id, ok: false, error}
//
// Copyright (C) 2026 Nominigan Financial Group. GPL-3.0-or-later; see LICENSE.

import { loadPyodide } from "../pyodide/pyodide.mjs";

const base = new URL("../pyodide/", import.meta.url).href;

const progress = (text) => postMessage({ progress: text });

async function start() {
  const t0 = performance.now();
  progress("Starting Python");
  const py = await loadPyodide({ indexURL: base, stdout: () => {}, stderr: () => {} });
  progress("Loading the solver");
  await py.loadPackage(["numpy", "pandas", "highspy"], { messageCallback: () => {} });
  progress("Loading the planner");
  const zip = await fetch(new URL("engine.zip", import.meta.url)).then((r) => {
    if (!r.ok) throw new Error(`engine.zip: ${r.status}`);
    return r.arrayBuffer();
  });
  py.unpackArchive(zip, "zip", { extractDir: "/wbowl" });
  py.runPython(`
import sys
sys.path[:0] = ["/wbowl/py", "/wbowl/engine/bowl/src", "/wbowl/engine"]
import json, wbowl
import bowl.program, bowl.scenarios, bowl.clientfile, bowl.lite
`);
  postMessage({ ready: true, seconds: (performance.now() - t0) / 1000 });
  return py;
}

const ready = start();
ready.catch((err) => postMessage({ failed: String(err && err.message ? err.message : err) }));

onmessage = async ({ data }) => {
  const { id, call, args = [] } = data;
  try {
    const py = await ready;
    if (!["choices", "solve_lite"].includes(call)) throw new Error(`no such call: ${call}`);
    py.globals.set("call_args", JSON.stringify(args));
    const out = py.runPython(`json.dumps(wbowl.${call}(*json.loads(call_args)))`);
    postMessage({ id, ok: true, value: JSON.parse(out) });
  } catch (err) {
    postMessage({ id, ok: false, error: String(err && err.message ? err.message : err) });
  }
};

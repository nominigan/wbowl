// The planner page: the form, the engine in its worker, the results.
// Nothing leaves this browser: the figures are kept in localStorage, the plan is solved in the
// worker, and the page's policy allows requests to this site only.
//
// Copyright (C) 2026 Nominigan Financial Group. GPL-3.0-or-later; see LICENSE.

import { incomeChart, savingsChart } from "./charts.js";

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const STORE = "wbowl.figures.v1";
const STAFF = "Staff";

// ---------------------------------------------------------------- the engine
const worker = new Worker("worker.js", { type: "module" });
const pending = new Map();
let nextId = 1;

function call(name, ...args) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    worker.postMessage({ id, call: name, args });
  });
}

worker.onmessage = ({ data }) => {
  if (data.progress) {
    $("#status").textContent = data.progress + "…";
  } else if (data.ready) {
    call("choices").then((ch) => {
      fillChoices(ch);
      $("#status").textContent = `Ready (started in ${data.seconds.toFixed(1)} s).`;
      $("#solve").disabled = false;
      $("#solve").textContent = "Work out my plan";
    });
  } else if (data.failed) {
    $("#status").textContent = `The planner could not start: ${data.failed}`;
    $("#solve").textContent = "Unavailable";
  } else if (pending.has(data.id)) {
    const p = pending.get(data.id);
    pending.delete(data.id);
    data.ok ? p.resolve(data.value) : p.reject(new Error(data.error));
  }
};

function fillChoices(ch) {
  const sel = $("#state");
  const keep = sel.value || sel.dataset.wanted || "";
  for (const s of ch.states) sel.append(new Option(s, s));
  sel.value = keep;
}

// ---------------------------------------------------------------- reading and writing the form
const num = (text) => {
  const t = String(text).replace(/[$,\s%]/g, "");
  if (t === "") return null;
  const v = Number(t);
  return Number.isFinite(v) ? v : t;          // text that is not a number goes through, to be refused
};

function setPath(obj, path, value) {
  const keys = path.replace(/\[(\d+)\]/g, ".$1").split(".");
  let o = obj;
  keys.slice(0, -1).forEach((k, i) => {
    if (o[k] == null) o[k] = /^\d+$/.test(keys[i + 1]) ? [] : {};
    o = o[k];
  });
  o[keys.at(-1)] = value;
}

function readValue(el) {
  switch (el.dataset.kind) {
    case "bool": return el.checked;
    case "money": case "number": return num(el.value);
    default: return el.value === "" ? null : el.value;
  }
}

const hasSpouse = () => $("#has-spouse").checked;

function readForm() {
  const lite = { version: 1 };
  for (const el of $$("[data-path]")) {
    if (!hasSpouse() && (el.dataset.path.startsWith("spouse.") || el.closest(".spouse-only"))) continue;
    setPath(lite, el.dataset.path, readValue(el));
  }
  if (!hasSpouse()) {
    lite.spouse = null;
    for (const a of lite.accounts) a.owner = "staff";
    lite.spending.survivor_share = 60;
  }
  for (const who of ["staff", "spouse"]) {
    if (lite[who] && lite[who].status !== "g4") delete lite[who].green_card;
  }
  const objective = $("input[name=objective]:checked").value;
  lite.goal = objective === "max_spending"
    ? { objective, legacy: lite.goal.legacy ?? 0 }
    : { objective, spending_level: lite.goal.spending_level };
  return lite;
}

function getPath(obj, path) {
  return path.replace(/\[(\d+)\]/g, ".$1").split(".").reduce((o, k) => (o == null ? undefined : o[k]), obj);
}

const fmtMoney = (v) => (v == null || v === "" ? "" : typeof v === "number" ? v.toLocaleString("en-US") : String(v));

function writeForm(lite) {
  $("#has-spouse").checked = !!lite.spouse;
  for (const el of $$("[data-path]")) {
    const v = getPath(lite, el.dataset.path);
    if (v === undefined) continue;
    if (el.dataset.kind === "bool") el.checked = !!v;
    else if (el.dataset.kind === "money") el.value = fmtMoney(v);
    else if (el.id === "state" && !$$("option", el).some((o) => o.value === v)) el.dataset.wanted = v ?? "";
    else el.value = v ?? "";
  }
  const objective = lite.goal?.objective || "max_spending";
  $(`input[name=objective][value=${objective}]`).checked = true;
  update();
}

function update() {
  document.body.classList.toggle("no-spouse", !hasSpouse());
  for (const who of ["staff", "spouse"]) {
    const g4 = $(`[data-path="${who}.status"]`).value === "g4";
    $(`[data-path="${who}.green_card"]`).closest("label").hidden = !g4;
  }
  const objective = $("input[name=objective]:checked").value;
  $('[data-path="goal.legacy"]').disabled = objective !== "max_spending";
  $('[data-path="goal.spending_level"]').disabled = objective !== "max_legacy";
}

function save() {
  try { localStorage.setItem(STORE, JSON.stringify(readForm())); } catch { /* storage off: fine */ }
}

// ---------------------------------------------------------------- problems
const LABELS = {
  state: "State", "spending.annual": "Spending a year", "goal.spending_level": "Spending each year",
};

function labelFor(path) {
  const el = $(`[data-path="${CSS.escape(path)}"]`);
  if (LABELS[path]) return LABELS[path];
  const label = el?.closest("label");
  const text = label ? label.childNodes[0].textContent.trim() : path;
  const who = path.startsWith("spouse.") ? "Spouse: " : "";
  const acct = path.match(/^accounts\[(\d)\]/);
  return acct ? `${$$(".account h3")[acct[1]].childNodes[0].textContent.trim()}: ${text}` : who + text;
}

function showProblems(problems, errors = []) {
  for (const el of $$(".bad")) el.classList.remove("bad");
  for (const el of $$(".why")) el.remove();
  const lines = [];
  for (const [path, why] of Object.entries(problems || {})) {
    const el = $(`[data-path="${CSS.escape(path)}"]`);
    if (el) {
      el.classList.add("bad");
      el.setAttribute("aria-invalid", "true");
      const note = Object.assign(document.createElement("span"), { className: "why", textContent: why });
      el.closest("label")?.append(note);
    }
    lines.push(`${labelFor(path)}: ${why}`);
  }
  lines.push(...errors);
  const box = $("#problems");
  box.hidden = lines.length === 0;
  box.replaceChildren(document.createTextNode(lines.length ? "Please check: " : ""),
    ...lines.flatMap((l, i) => [document.createTextNode((i ? "; " : "") + l)]));
  if (lines.length) box.scrollIntoView({ behavior: "smooth", block: "center" });
}

// ---------------------------------------------------------------- results
const dollars = (v) => (v == null ? "–" : "$" + Math.round(v).toLocaleString("en-US"));

function tile(label, value, note = "") {
  const d = document.createElement("div");
  d.className = "tile";
  d.innerHTML = `<span class="tile-label"></span><span class="tile-value"></span><span class="tile-note"></span>`;
  d.children[0].textContent = label;
  d.children[1].textContent = value;
  d.children[2].textContent = note;
  return d;
}

function showResults(r, lite) {
  const s = r.summary;
  const tiles = $("#tiles");
  tiles.replaceChildren();
  if (lite.goal.objective === "max_spending") {
    tiles.append(tile("You can spend", dollars(s.spending_level), "a year in retirement"),
                 tile("Left at the end", dollars(s.legacy), "as you asked"));
  } else {
    tiles.append(tile("Left at the end", dollars(s.legacy), "in today's dollars"),
                 tile("Spending", dollars(s.spending_level), "a year in retirement, as you asked"));
  }
  tiles.append(
    tile("Bank pension", dollars(s[`${STAFF} pension per year`]), "a year, from " + (s[`${STAFF} pension start`] || "").slice(0, 4)),
    tile("Lump sum", dollars(s[`${STAFF} lump sum`]), "from the cash balance at separation"),
    tile("Roth conversions", dollars(s.roth_conversions), "in total over the plan"),
    tile("Tax", dollars(s.tax_net_of_bank ?? s.total_tax), "in total, after what the Bank pays"),
  );

  const y = r.years;
  incomeChart($("#chart-income"), y);
  savingsChart($("#chart-savings"), y);
  yearTable(y);

  const notes = r.warnings || [];            // the follow-ups are the adviser's list, not shown here
  $("#notes-wrap").hidden = notes.length === 0;
  $("#notes").replaceChildren(...notes.map((n) => Object.assign(document.createElement("li"), { textContent: n.replace(/^Staff: /, "") })));
  $("#timing").textContent = `Worked out on this computer in ${r.seconds.toFixed(1)} s (${r.iterations} rounds of the solver, HiGHS ${r.versions.highs}).`;
  $("#results").hidden = false;
  $("#results").scrollIntoView({ behavior: "smooth", block: "start" });
}

function yearTable(y) {
  const cols = [
    ["year", "Year", "year"], ["ages", "Ages", "text"], ["spending", "Spending"], ["salary", "Salary"],
    ["pension", "Pension"], ["social_security", "Social Security"],
    ["withdraw_taxable", "From taxable"], ["withdraw_ira", "From tax-deferred"], ["withdraw_roth", "From Roth"],
    ["roth_conversion", "Roth conversion"], ["tax", "Tax"], ["bank_pays", "Bank pays"],
    ["end_taxable", "Taxable at end"], ["end_ira", "Tax-deferred at end"], ["end_roth", "Roth at end"],
  ];
  const t = $("#years");
  const head = document.createElement("tr");
  for (const [, h] of cols) head.append(Object.assign(document.createElement("th"), { scope: "col", textContent: h }));
  const thead = document.createElement("thead");
  thead.append(head);
  const tbody = document.createElement("tbody");
  y.year.forEach((_, i) => {
    const tr = document.createElement("tr");
    for (const [k, , kind] of cols) {
      const v = k === "tax" ? y.federal_tax[i] + y.state_tax[i] + y.gains_and_niit[i] : y[k][i];
      const td = document.createElement(k === "year" ? "th" : "td");
      td.textContent = kind === "year" || kind === "text" ? v : Math.abs(v) < 0.5 ? "–" : Math.round(v).toLocaleString("en-US");
      tr.append(td);
    }
    tbody.append(tr);
  });
  t.replaceChildren(thead, tbody);
}

// ---------------------------------------------------------------- wiring
const EXAMPLE = {
  version: 1, state: "MD",
  staff: { date_of_birth: "1966-05-14", sex: "F", plan_to_age: 95, status: "citizen",
    hire_date: "1999-03-01", separation: "2029-05-31", net_salary: 190000, optional_pct: 6,
    statement_date: "2026-11-30",
    cash_balance: { bank: 260000, mandatory: 130000, optional: 90000, additional: 0, earnings: 870000 },
    sp500_pct: 60, annuity_share: 0, survivor: "basic", ss_pia: 1800, ss_claim_age: 67 },
  spouse: { date_of_birth: "1964-09-03", sex: "M", plan_to_age: 92, status: "citizen", ss_pia: 2600, ss_claim_age: 70 },
  accounts: [
    { type: "taxable", owner: "spouse", balance: 250000, cost_basis: 180000, stocks_pct: 60 },
    { type: "ira", owner: "spouse", balance: 380000, stocks_pct: 60 },
    { type: "roth", owner: "staff", balance: 90000, stocks_pct: 80 }],
  spending: { annual: 150000, survivor_share: 60 },
  goal: { objective: "max_spending", legacy: 300000 },
  roth_conversions: true,
};

$("#plan").addEventListener("input", () => { update(); save(); });
$("#plan").addEventListener("change", () => { update(); save(); });
for (const el of $$('[data-kind="money"]')) {
  el.addEventListener("blur", () => { const v = num(el.value); if (typeof v === "number") el.value = fmtMoney(v); });
}
$("#example").addEventListener("click", () => { writeForm(EXAMPLE); save(); showProblems({}); });
$("#clear").addEventListener("click", () => {
  try { localStorage.removeItem(STORE); } catch { /* fine */ }
  $("#plan").reset();
  $("#results").hidden = true;
  showProblems({});
  update();
});

$("#plan").addEventListener("submit", async (e) => {
  e.preventDefault();
  const lite = readForm();
  const button = $("#solve");
  button.disabled = true;
  button.textContent = "Working it out…";
  $("#status").textContent = "";
  try {
    const r = await call("solve_lite", lite);
    if (r.status === "invalid") {
      showProblems(r.problems, r.errors);
    } else if (r.status !== "solved") {
      showProblems({}, [r.status === "infeasible"
        ? "these figures cannot be funded: try spending less, leaving less at the end, or working longer"
        : `the solver did not finish (${r.status})`]);
    } else {
      showProblems({});
      showResults(r, lite);
    }
  } catch (err) {
    showProblems({}, [`something went wrong in the planner: ${err.message}`]);
  } finally {
    button.disabled = false;
    button.textContent = "Work out my plan";
  }
});

try {
  const kept = JSON.parse(localStorage.getItem(STORE) || "null");
  if (kept) writeForm(kept);
} catch { /* nothing kept */ }
update();

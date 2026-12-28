// The planner page: the form, the engine in its worker, the results.
// Nothing leaves this browser: the figures are kept in localStorage, the plan is solved in the
// worker, and the page's policy allows requests to this site only.
//
// Copyright (C) 2026 Nominigan Financial Group. GPL-3.0-or-later; see LICENSE.

import { incomeChart, savingsChart } from "./charts.js";
import { INDEX_OPTIONS, INFO, optionInfo } from "./info.js";

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const STORE = "wbowl.figures.v1";
const STAFF = "Staff";
const SPOUSE = "Spouse";
const DEFAULT_ELECTIONS = { "S&P 500": 60, "Real-3%": 40 };
// The Net Plan's Normal Retirement Age by date of joining the plan; replaced by the engine's own
// rules once it has started (choices().normal_age).
let NRA = { age: 62, later_age: 65, later_from: "2015-12-31" };
const normalAge = (entry) => (entry && entry >= NRA.later_from ? NRA.later_age : NRA.age);

// ---------------------------------------------------------------- building the form
// The Bank career and cash balance, once for the staff member and once for a spouse who is
// Bank staff too.
function buildBank(who) {
  const box = $(`#bank-${who}`);
  box.append($("#bank-template").content.cloneNode(true));
  for (const el of $$("[data-path], [data-problem], [data-who]", box)) {
    for (const a of ["path", "problem", "who"]) {
      if (el.dataset[a]) el.dataset[a] = el.dataset[a].replace(/^WHO\b/, who);
    }
  }
  for (const el of $$(".who-your", box)) el.textContent = who === "staff" ? "Your" : "Your spouse's";
  if (who === "spouse") {
    // The survivor choice is the same field; only the staff copy hides when there is no spouse.
    for (const el of $$(".spouse-only", box)) el.classList.remove("spouse-only");
  }
  const list = $(".elections", box);
  for (const [name] of INDEX_OPTIONS) {
    const label = document.createElement("label");
    label.className = "election";
    label.dataset.infoText = optionInfo(name);
    const input = Object.assign(document.createElement("input"), { inputMode: "decimal", placeholder: "0" });
    input.dataset.election = who;
    input.dataset.option = name;
    input.defaultValue = DEFAULT_ELECTIONS[name] ?? "";
    input.setAttribute("aria-label", `${name}, % of the cash balance`);
    label.append(document.createTextNode(name), input);
    list.append(label);
  }
}
buildBank("staff");
buildBank("spouse");

// The "i" beside an item: its text shows on hover or focus, and stays when clicked or tapped.
const pop = $("#info-pop");
let pinned = null;

function showInfo(btn) {
  pop.textContent = btn.dataset.text;
  pop.hidden = false;
  btn.setAttribute("aria-describedby", "info-pop");
  const r = btn.getBoundingClientRect();
  const w = pop.offsetWidth;
  const left = Math.max(8, Math.min(r.left + r.width / 2 - w / 2, document.documentElement.clientWidth - w - 8));
  const below = r.bottom + 8 + pop.offsetHeight < window.innerHeight;
  pop.style.left = `${left + window.scrollX}px`;
  pop.style.top = `${(below ? r.bottom + 8 : r.top - 8 - pop.offsetHeight) + window.scrollY}px`;
}

function hideInfo(btn) {
  if (pinned && pinned !== btn && btn) return;
  pop.hidden = true;
  pinned = null;
  for (const b of $$(".info[aria-describedby]")) b.removeAttribute("aria-describedby");
}

function addInfo(el) {
  const text = el.dataset.infoText || INFO[el.dataset.info];
  if (!text) return;
  const node = [...el.childNodes].find((n) => n.nodeType === Node.TEXT_NODE && n.textContent.trim());
  if (!node) return;
  const wrap = Object.assign(document.createElement("span"), { className: "label-text" });
  const btn = Object.assign(document.createElement("button"), { type: "button", className: "info", textContent: "i" });
  btn.dataset.text = text;
  btn.setAttribute("aria-label", `About: ${node.textContent.trim()}`);
  node.replaceWith(...(/^\s/.test(node.textContent) ? [" "] : []), wrap);   // keep "Your| cash balance" apart
  wrap.append(document.createTextNode(node.textContent.trim() + " "), btn);
  btn.addEventListener("mouseenter", () => { if (!pinned) showInfo(btn); });
  btn.addEventListener("mouseleave", () => { if (!pinned) hideInfo(); });
  btn.addEventListener("focus", () => { if (!pinned) showInfo(btn); });
  btn.addEventListener("blur", () => { if (pinned !== btn) hideInfo(); });
  btn.addEventListener("click", (e) => {
    e.preventDefault();
    if (pinned === btn) { hideInfo(); return; }
    pinned = btn;
    showInfo(btn);
  });
}
$$("[data-info], [data-info-text]").forEach(addInfo);
document.addEventListener("click", (e) => { if (pinned && !e.target.closest(".info")) hideInfo(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") hideInfo(); });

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
  if (ch.normal_age) NRA = ch.normal_age;
  update();
  const ours = INDEX_OPTIONS.map(([n]) => n).join("|");
  if (ch.index_options && ch.index_options.join("|") !== ours) console.warn("index options differ from the engine's", ch.index_options);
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
const spouseBank = () => hasSpouse() && $("#spouse-bank").checked;

function readElections(who) {
  return $$(`[data-election="${who}"]`)
    .map((el) => ({ option: el.dataset.option, percent: num(el.value) }))
    .filter((e) => e.percent !== null && e.percent !== 0);
}

function electionsTotal(who) {
  return readElections(who).reduce((t, e) => t + (typeof e.percent === "number" ? e.percent : NaN), 0);
}

function readForm() {
  const lite = { version: 1 };
  for (const el of $$("[data-path]")) {
    if (!hasSpouse() && (el.dataset.path.startsWith("spouse.") || el.closest(".spouse-only"))) continue;
    if (!spouseBank() && el.closest("#bank-spouse")) continue;
    if (el.closest(".early-only")?.hidden) continue;           // the pension start, when leaving at the normal age or later
    setPath(lite, el.dataset.path, readValue(el));
  }
  lite.staff.elections = readElections("staff");
  if (spouseBank()) lite.spouse.elections = readElections("spouse");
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

function writeElections(who, person) {
  let list = person?.elections;
  if (!list && person && "sp500_pct" in person) {     // figures kept before the elections were a list
    list = [{ option: "S&P 500", percent: person.sp500_pct }, { option: "Real-3%", percent: 100 - person.sp500_pct }];
  }
  if (!list) return;
  const by = Object.fromEntries(list.map((e) => [e.option, e.percent]));
  for (const el of $$(`[data-election="${who}"]`)) el.value = by[el.dataset.option] ?? "";
}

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
  if (lite.spouse && !lite.spouse.bank_staff) $("#spouse-bank").checked = false;
  writeElections("staff", lite.staff);
  writeElections("spouse", lite.spouse);
  const objective = lite.goal?.objective || "max_spending";
  $(`input[name=objective][value=${objective}]`).checked = true;
  update();
}

function update() {
  document.body.classList.toggle("no-spouse", !hasSpouse());
  document.body.classList.toggle("no-spouse-bank", !spouseBank());
  for (const who of ["staff", "spouse"]) {
    const total = electionsTotal(who);
    const out = $(`[data-problem="${who}.elections"] .total`);
    out.value = Number.isFinite(total) ? +total.toFixed(2) : "?";
    out.closest("p").classList.toggle("off", total !== 100);
  }
  for (const who of ["staff", "spouse"]) {
    const g4 = $(`[data-path="${who}.status"]`).value === "g4";
    $(`[data-path="${who}.green_card"]`).closest("label").hidden = !g4;
  }
  const chooseSS = $('[data-path="choose.ss_claim_age"]').checked;
  for (const el of $$('[data-path="staff.ss_claim_age"], [data-path="spouse.ss_claim_age"]')) {
    el.disabled = chooseSS;
    el.title = chooseSS ? "Chosen by the planner" : "";
  }
  for (const who of ["staff", "spouse"]) {
    const dob = $(`[data-path="${who}.date_of_birth"]`).value;
    const sep = $(`[data-path="${who}.separation"]`)?.value;
    const nra = normalAge($(`[data-path="${who}.hire_date"]`)?.value);
    const early = !!(dob && sep && sep < ageDate(dob, nra));
    const field = $(`[data-path="${who}.pension_start"]`);
    field.closest("label").hidden = !early;
    for (const el of $$(".nra", field.closest("label"))) el.textContent = nra;
    field.options[0].textContent = `At ${nra}, in full`;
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
  const elections = path.match(/^(staff|spouse)\.elections/);
  if (elections) return (elections[1] === "spouse" ? "Spouse: " : "") + "Cash balance investments";
  const label = el?.closest("label");
  const first = label?.querySelector(":scope > .label-text")?.firstChild ?? label?.childNodes[0];
  const text = first ? first.textContent.trim() : path;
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
    const box = el ? null : $(`[data-problem="${CSS.escape(path.replace(/^((staff|spouse)\.elections).*/, "$1"))}"]`);
    const note = Object.assign(document.createElement("span"), { className: "why", textContent: why });
    if (el) {
      el.classList.add("bad");
      el.setAttribute("aria-invalid", "true");
      el.closest("label")?.append(note);
    } else if (box) {
      box.classList.add("bad");
      box.append(note);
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
  const both = !!lite.spouse?.bank_staff;
  for (const [key, whose] of [[STAFF, both ? "Your " : ""], ...(both ? [[SPOUSE, "Spouse's "]] : [])]) {
    const name = (t) => whose ? whose + t.toLowerCase() : t;
    tiles.append(
      tile(name("Bank pension"), dollars(s[`${key} pension per year`]),
        "a year, from " + (s[`${key} pension start`] || "").slice(0, 4) + (person(lite, key)?.pension_start === "best" ? ", chosen by the planner" : "")),
      tile(name("Lump sum"), dollars(s[`${key} lump sum`]), "from the cash balance on leaving"));
    if (s[`${key} annuity per year`]) {
      tiles.append(tile(name("Cash balance annuity"), dollars(s[`${key} annuity per year`]), "a year, with the pension"));
    }
  }
  if (lite.choose?.ss_claim_age) {
    const ages = [[STAFF, "you", "staff"], [SPOUSE, "spouse", "spouse"]]
      .filter(([k, , who]) => s[`${k} claims Social Security at`] != null && lite[who]?.ss_pia)
      .map(([k, who]) => `age ${Math.floor(s[`${k} claims Social Security at`])} ${who}`);
    if (ages.length) {
      const t = tile("Social Security from", ages.join(", "), "the best ages, chosen by the planner");
      t.classList.add("text");
      tiles.append(t);
    }
  }
  tiles.append(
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

// ---------------------------------------------------------------- leaving earlier or later
const person = (lite, key) => (key === STAFF ? lite.staff : lite.spouse);

function lastOfMonth(y, m) {          // m from 1
  return `${y}-${String(m).padStart(2, "0")}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`;
}

function ageDate(dob, age) {          // the birthday at this age (29 February: the 28th)
  const [y, m, d] = dob.split("-").map(Number);
  const last = new Date(Date.UTC(y + age, m, 0)).getUTCDate();
  return `${y + age}-${String(m).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
}

function comparisonDates(lite, which) {
  const dob = lite.staff.date_of_birth;
  const own = lite.staff.separation;
  if (which === "near") return [-2, -1, 1, 2].map((n) => shiftYears(own, n));
  const ages = which === "60-67" ? [60, 61, 62, 63, 64, 65, 66, 67] : which.split(",").map(Number);
  if (!dob) return [];
  return ages.map((a) => {                // the last day of the month in which the staff member turns this age
    const [y, m] = ageDate(dob, a).split("-").map(Number);
    return lastOfMonth(y, m);
  });
}

function shiftYears(day, n) {
  const [y, m, d] = day.split("-").map(Number);
  const last = new Date(Date.UTC(y + n, m, 0)).getUTCDate();          // 29 February becomes the 28th
  return `${y + n}-${String(m).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
}

async function compareDates(lite, base, which) {
  const objective = lite.goal.objective;
  const value = (r) => (objective === "max_spending" ? r.summary.spending_level : r.summary.legacy);
  const today = new Date().toISOString().slice(0, 10);
  const own = lite.staff.separation;
  const days = [...new Set(comparisonDates(lite, which))]
    .filter((day) => day !== own && day > today && !(lite.staff.hire_date && day <= lite.staff.hire_date));
  const rows = [{ n: 0, day: own, r: base }];
  for (const day of days.sort()) {
    const n = day < own ? -1 : 1;
    $("#status").textContent = `Comparing: leaving on ${day}…`;
    const variant = structuredClone(lite);
    variant.staff.separation = day;
    if (lite.choose?.ss_claim_age) {
      // the claiming ages the plan chose, kept: choosing them again for each date takes several times as long
      variant.choose = { ...lite.choose, ss_claim_age: false };
      for (const [who, key] of [["staff", STAFF], ["spouse", SPOUSE]]) {
        const age = base.summary[`${key} claims Social Security at`];
        if (variant[who] && age != null) variant[who].ss_claim_age = age;
      }
    }
    let r;
    try { r = await call("solve_lite", variant); } catch { r = { status: "failed" }; }
    rows.push({ n, day, r });
  }
  rows.sort((a, b) => (a.day < b.day ? -1 : 1));
  $("#status").textContent = "";
  const head = ["Last day of service", "Age then", objective === "max_spending" ? "You can spend a year" : "Left at the end", "Change", ""];
  const hr = document.createElement("tr");
  for (const h of head) hr.append(Object.assign(document.createElement("th"), { scope: "col", textContent: h }));
  const thead = document.createElement("thead");
  thead.append(hr);
  const ok = rows.filter((x) => x.r.status === "solved");
  const top = Math.max(...ok.map((x) => value(x.r)), 1);
  const tbody = document.createElement("tbody");
  for (const { n, day, r } of rows) {
    const tr = document.createElement("tr");
    if (n === 0) tr.className = "current";
    const solved = r.status === "solved";
    const v = solved ? value(r) : null;
    const diff = solved && n !== 0 ? v - value(base) : null;
    const cells = [
      day + (n === 0 ? " (yours)" : ""),
      solved ? String(r.summary[`${STAFF} age at separation`] ?? "") : "",
      solved ? dollars(v) : r.status === "infeasible" ? "cannot be funded" : "not worked out",
      diff == null ? "" : (diff >= 0 ? "+" : "\u2212") + dollars(Math.abs(diff)),
    ];
    cells.forEach((c, i) => tr.append(Object.assign(document.createElement(i ? "td" : "th"), { textContent: c })));
    const cell = document.createElement("td");
    cell.className = "bar-cell";
    if (solved) {
      const b = document.createElement("span");
      b.className = "bar";
      b.style.width = `${Math.max(0, (v / top) * 100)}%`;
      cell.append(b);
    }
    tr.append(cell);
    tbody.append(tr);
  }
  $("#compare-table").replaceChildren(thead, tbody);
  $("#compare-who").textContent = (lite.spouse?.bank_staff ? " (yours; your spouse's stays as entered)" : "") +
    (lite.choose?.ss_claim_age ? ", and Social Security started at the ages chosen for your plan" : "") +
    (rows.some((x) => x.day < ageDate(lite.staff.date_of_birth, normalAge(lite.staff.hire_date)))
      ? `. Leaving before ${normalAge(lite.staff.hire_date)}, the pension starts ${{ best: "on the best date", at_separation: "on leaving, reduced" }[lite.staff.pension_start] ?? `at ${normalAge(lite.staff.hire_date)}, in full`}` : "");
  $("#compare-wrap").hidden = false;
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
    elections: [{ option: "S&P 500", percent: 60 }, { option: "Real-3%", percent: 40 }],
    annuity_share: 0, survivor: "basic", ss_pia: 1800, ss_claim_age: 67 },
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
$("#example").addEventListener("click", () => {
  $("#plan").reset();
  writeForm(EXAMPLE);
  save();
  showProblems({});
});
$("#clear").addEventListener("click", () => {
  try { localStorage.removeItem(STORE); } catch { /* fine */ }
  $("#plan").reset();
  $("#results").hidden = true;
  showProblems({});
  update();
});

$("#plan").addEventListener("submit", async (e) => {
  e.preventDefault();
  const { compare, ...lite } = readForm();         // the comparison is the page's, not the plan's
  const button = $("#solve");
  button.disabled = true;
  button.textContent = "Working it out…";
  const slow = [lite.choose?.ss_claim_age && "the Social Security ages",
    [lite.staff, lite.spouse].some((p) => p?.pension_start === "best") && "the pension start"].filter(Boolean);
  $("#status").textContent = slow.length
    ? `Trying the alternatives for ${slow.join(" and ")}; this can take up to half a minute…` : "";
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
      $("#compare-wrap").hidden = true;
      showResults(r, lite);
      if (compare?.ages && lite.staff.separation) {
        button.textContent = "Comparing dates…";
        await compareDates(lite, r, compare.ages);
      }
    }
  } catch (err) {
    showProblems({}, [`something went wrong in the planner: ${err.message}`]);
  } finally {
    $("#status").textContent = "";
    button.disabled = false;
    button.textContent = "Work out my plan";
  }
});

try {
  const kept = JSON.parse(localStorage.getItem(STORE) || "null");
  if (kept) writeForm(kept);
} catch { /* nothing kept */ }
update();

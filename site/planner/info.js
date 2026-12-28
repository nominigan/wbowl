// The "i" next to each item on the form: what exactly it is, and what the planner does with it.
// Keyed by the data-info attribute in index.html. The staff member and a spouse who is Bank
// staff share the texts, so they speak of "the staff member" where it matters.
//
// Copyright (C) 2026 Nominigan Financial Group. GPL-3.0-or-later; see LICENSE.

// The Net Plan's cash-balance investment options, in the engine's order (bowl spec/defaults.toml,
// [assumptions.index_options]); tests/test_native.py checks the two agree. "kind" is how the
// planner treats each one.
export const INDEX_OPTIONS = [
  ["Real-3%", "real3", "The Net Plan's own option that credits 3% a year above US inflation, whatever markets do."],
  ["S&P 500", "stocks", "Large US companies: the S&P 500 index."],
  ["US TIPS", "tips", "US Treasury inflation-protected bonds. The planner assumes 1.5% a year above inflation."],
  ["US 3M T-Bill", "cash", "Three-month US Treasury bills: cash, with no risk to the balance."],
  ["G/C Bond", "bonds", "US government and corporate bonds of investment grade (the Government/Credit index)."],
  ["Russell 2000", "stocks", "Smaller US companies: the Russell 2000 index."],
  ["EAFE", "stocks", "Shares of companies in the developed markets of Europe, Australasia and the Far East (MSCI EAFE)."],
  ["Emerging Markets", "stocks", "Shares of companies in emerging markets (MSCI Emerging Markets)."],
  ["EMBI+", "bonds", "Government bonds of emerging markets, in US dollars (J.P. Morgan EMBI+)."],
  ["US ESG Equity", "stocks", "US company shares chosen on environmental, social and governance grounds."],
  ["US ESG Fixed Income", "bonds", "US bonds chosen on environmental, social and governance grounds."],
  ["Euro LIBOR", "cash", "Short-term euro interest rates: cash in euros."],
];

const KIND = {
  real3: "The planner credits 3% a year above inflation.",
  stocks: "The planner treats it as stocks: 7% a year above inflation.",
  bonds: "The planner treats it as bonds: 2% a year above inflation.",
  cash: "The planner treats it as cash: it keeps pace with inflation.",
  tips: "",
};

export function optionInfo(name) {
  const o = INDEX_OPTIONS.find(([n]) => n === name);
  return o ? `${o[2]} ${KIND[o[1]]}`.trim() : "";
}

export const INFO = {
  // ---------------------------------------------------------------- people
  date_of_birth: "The date of birth. It sets the age in each year of the plan, and with it when the Bank " +
    "pension can start, when Social Security can be claimed, when Medicare begins, and when withdrawals " +
    "from tax-deferred savings become compulsory (at 73 or 75, by year of birth).",
  sex: "Kept with the figures for a full plan, where life expectancy matters. The planner here runs to the " +
    "age you choose under \u201cPlan to age\u201d, so this does not change the figures.",
  status: "US citizen, green card holder (US permanent resident), or G-4 visa holder. It decides how US " +
    "income tax applies: citizens and green card holders are taxed on their income worldwide; a G-4 " +
    "visa holder is not a US tax resident while on the visa.",
  green_card: "For a G-4 visa holder: the date you expect to get a green card. The planner treats you as a " +
    "US tax resident from then on. If you expect to stay on a G-4 visa, give the date you would " +
    "leave the Bank.",
  plan_to_age: "The age the plan runs to. The plan has to pay for spending every year up to this age, so a " +
    "later age is the more cautious choice; 95 is common. With a spouse, the plan runs until the " +
    "later of the two ages, and after the first death the survivor's spending applies.",
  has_spouse: "Tick to plan for two people. Untick if you are planning for yourself alone; the spouse's " +
    "figures are then left out (but kept, in case you tick it again).",
  bank_staff: "Tick if your spouse or partner is also World Bank staff in the Net Plan, with a cash balance " +
    "and a pension of their own. You will be asked for their career and their latest statement too.",

  // ---------------------------------------------------------------- Bank career
  hire_date: "The day of joining the Bank, as on the Net Plan statement. The years of service from this " +
    "date earn the defined-benefit pension: 1% of the average net salary for each year, up to 35 years.",
  separation: "The planned last day of service. Salary and contributions stop then, and the cash balance " +
    "is paid out about a month later. Leaving before the normal retirement age (62, or 65 for those " +
    "who joined the plan on or after 31 December 2015) you choose when the pension starts; leaving " +
    "after it, the pension starts on leaving. The mandatory retirement age is 67.",
  net_salary: "The net salary a year today, as on the pay slip. " +
    "It pays for spending until leaving the Bank, it sets the contributions to the cash balance (the " +
    "Bank pays 10% of it, the staff member 5% plus the optional share), and the pension, which uses " +
    "the highest three consecutive years. The planner assumes it grows 1% a year less than inflation.",
  optional_pct: "The optional contribution the staff member pays into the cash balance each month, from 0 " +
    "to 6% of net salary. The planner assumes it stays the same until leaving the Bank.",

  // ---------------------------------------------------------------- cash balance
  cash_balance: "The cash balance is the Net Plan's savings account: the Bank's and the staff member's " +
    "contributions and what they have earned. Copy the lines from the Cash Balance Component of the " +
    "latest monthly statement. The planner adds future contributions, grows the balance with the " +
    "investment options chosen below, and takes it as a lump sum on leaving, apart from any share " +
    "turned into an annuity. The lump sum is rolled over into an IRA and a Roth IRA, which the " +
    "planner then draws on with the other savings.",
  statement_date: "The date of the statement the balances come from. The planner grows them from this date. " +
    "Left empty, it takes today.",
  cb_bank: "\u201cBank Contributions\u201d on the statement: everything the Bank has paid in so far (10% of " +
    "net salary each month).",
  cb_mandatory: "\u201cMandatory Contributions\u201d on the statement: everything the staff member has paid in " +
    "as the compulsory 5% of net salary.",
  cb_optional: "\u201cOptional Contributions\u201d on the statement: the staff member's optional contributions " +
    "(up to 6% of net salary) so far.",
  cb_additional: "\u201cAdditional Contributions\u201d on the statement, if any: money the staff member has paid " +
    "in beyond the monthly contributions. 0 if none.",
  cb_earnings: "\u201cTotal Earnings\u201d on the statement: the investment returns credited to the balance " +
    "so far. It can be negative after a bad year.",
  elections: "How the cash balance is invested among the Net Plan's options, in whole percentages that add " +
    "up to 100, as chosen with the Bank. The planner keeps these shares until the balance is paid out. " +
    "It groups the options: those that follow stocks earn 7% a year above inflation, bonds 2%, cash keeps " +
    "pace with inflation, Real-3% earns 3% and US TIPS 1.5% above inflation. Each option has its own \u201ci\u201d.",
  annuity_share: "The share of the cash balance turned into a lifetime annuity instead of being paid as a " +
    "lump sum. The Bank converts it at a factor set by age when the pension starts; the annuity rises " +
    "with US inflation and is paid with the pension. Only possible when the defined benefit is taken as " +
    "a pension, as this planner assumes. 0 takes it all as a lump sum.",
  survivor: "What a surviving spouse receives from this pension. Basic: a survivor pension at no cost, a " +
    "share of the pension that depends on both ages (about half). Full: 100% of the pension, paid for by " +
    "a lifelong reduction of the staff member's own pension, about 7% at 62. Lump sum: no survivor " +
    "pension; instead a one-time payment of two to four times the annual pension, less the older " +
    "the staff member is when the pension starts.",

  // ---------------------------------------------------------------- Social Security
  ss_pia: "The monthly benefit at full retirement age (67 for anyone born in 1960 or later), in today's " +
    "dollars, as on the statement at ssa.gov. Years at the Bank do not earn US Social Security, so many " +
    "staff have little or none: enter 0 if there is none. Benefits rise with inflation.",
  ss_claim_age: "The age at which Social Security starts, from 62 to 70. Starting before full retirement age " +
    "lowers the benefit for life (by 30% at 62); each year of waiting after it, up to 70, raises it by 8%.",

  // ---------------------------------------------------------------- savings
  savings: "Savings and investments outside the Net Plan, by how they are taxed. Add up all the accounts of " +
    "each kind. Leave out the home and other property.",
  taxable: "Ordinary accounts with no tax shelter: brokerage accounts, mutual funds, savings accounts, CDs. " +
    "Interest and dividends are taxed each year, and gains when sold.",
  ira: "Tax-deferred savings: traditional IRAs, 401(k), 403(b), 457 and similar plans. Withdrawals are taxed " +
    "as income, and withdrawals become compulsory at 73 or 75. Not the Net Plan.",
  roth: "Roth IRAs and Roth 401(k) accounts. Withdrawals are free of tax, and no withdrawals are ever " +
    "compulsory for the owner.",
  balance: "What the accounts of this kind hold today, all together.",
  stocks_pct: "The share held in stocks; the rest is taken as bonds. The planner assumes stocks earn 7% a " +
    "year above inflation and bonds 2%, every year, without ups and downs.",
  owner: "Whose name the accounts are in. For a joint account, choose either one. It matters for required " +
    "withdrawals and for what passes to a survivor.",
  cost_basis: "What was paid for what the taxable accounts now hold: the balance less the gains not yet " +
    "taxed. Gains above it are taxed as capital gains when sold. Leave it empty if you do not know; the " +
    "planner then takes it to be the balance, with no gains.",

  // ---------------------------------------------------------------- spending and the goal
  state: "The state you plan to live in, for state income tax. The planner assumes you stay there.",
  spending: "What the household spends in a year now, in today's dollars, on everything except income " +
    "taxes: housing, food, insurance, health care, travel, gifts. The planner uses it for the years " +
    "until retirement; it then works out the retirement spending (or takes the one you give below). " +
    "All spending rises with inflation.",
  survivor_share: "What one survivor spends as a share of what the couple spends. 60% to 70% is common: " +
    "the home costs the same, most else less.",
  max_spending: "Find the highest spending, the same every year in today's dollars, that still leaves the " +
    "amount you give here at the end of the plan, in today's dollars. 0 leaves nothing in particular.",
  max_legacy: "Spend the amount you give here each year, in today's dollars, and find the most that can be " +
    "left at the end of the plan.",
  optimize: "Some decisions are yours to make, but the planner can weigh them for you: it tries the " +
    "alternatives within the same plan and keeps the one that does best for your main goal (the most " +
    "spending, or the most left at the end). What it chose is shown with the results.",
  choose_ss: "Try every starting age for Social Security from 62 to 70, for each of you with a benefit, " +
    "and keep the best combination; the ages you enter below are then ignored. Waiting raises the " +
    "benefit for life but means drawing more on savings meanwhile; the best age depends on taxes, the " +
    "other income and, for a couple, on the survivor keeping the larger benefit.",
  compare_dates: "Work out the plan again for other last days of service, everything else the same, and " +
    "show the results side by side with yours: at the end of the month you turn 62, 65 or 67, at each " +
    "age from 60 to 67, or a year or two either side of your date. This is a comparison, not a choice: " +
    "more years of salary and contributions nearly always allow more spending, so the planner would " +
    "always pick the latest date; what it shows is how much each year makes. Each date is one more plan " +
    "to work out, a second or two each.",
  pension_start: "The Net Plan's normal retirement age is 62 for those who joined the plan before 31 " +
    "December 2015 and 65 for those who joined on or after it; the planner takes it from the hire date. " +
    "Leaving the Bank before it, you can start the pension on leaving, reduced for life by 3% for each " +
    "year before the normal age (from 50 at the earliest); or wait and have it in full at the normal age. " +
    "Starting early pays for more years at a lower rate. \u201cWhichever is better\u201d tries starting " +
    "on leaving and on each birthday up to the normal age, and keeps the best for your goal. Leaving at " +
    "the normal age or later, the pension starts on leaving and this does not arise.",
  roth_conversions: "Let the planner move money from tax-deferred savings to Roth in years when the tax is " +
    "low, often between leaving the Bank and claiming Social Security, when that lowers the tax over the " +
    "whole plan. The conversions are shown year by year.",
};

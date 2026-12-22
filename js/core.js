'use strict';
/* ───────── helpers ───────── */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const uid = () => Math.random().toString(36).slice(2, 9);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => iso(new Date());
const parseD = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parseD(s); d.setDate(d.getDate() + n); return iso(d); };
const mkey = s => s.slice(0, 7);
const addMonths = (k, n) => { const [y, m] = k.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
const daysInMonth = k => { const [y, m] = k.split('-').map(Number); return new Date(y, m, 0).getDate(); };
const diffDays = (a, b) => Math.round((parseD(b) - parseD(a)) / 864e5);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_L = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const shortDate = s => { const d = parseD(s); return d.getDate() + ' ' + MONTHS[d.getMonth()]; };
const longDate = s => shortDate(s) + ' ' + parseD(s).getFullYear();
const monthLabel = k => MONTHS[+k.slice(5, 7) - 1] + " '" + k.slice(2, 4);
const monthLong = k => MONTHS_L[+k.slice(5, 7) - 1] + ' ' + k.slice(0, 4);

/* ───────── state ───────── */
const KEY = 'ledger.v2';
const ROLES = { savings: 'Savings', bills: 'Bills / expenses', investing: 'Investing', spending: 'Spending', other: 'Other' };
const PALETTE = ['#4ade80', '#fb923c', '#60a5fa', '#c084fc', '#f472b6', '#facc15', '#2dd4bf', '#f87171', '#a3e635', '#94a3b8'];

function defaults() {
  const acct = (id, name, color, role, goal = null) => ({ id, name, color, role, opening: 0, goal });
  const cat = (id, name, color, budget) => ({ id, name, color, budget });
  return {
    v: 1,
    settings: { cur: 'R', accent: '#7c9cff', theme: 'dark', gap: 16, autoAllowance: false, landing: 'standard' },
    accounts: [
      acct('standard', 'Standard Bank', '#c084fc', 'spending'),
      acct('capitec', 'Capitec (monthly debits)', '#fb923c', 'bills'),
      acct('short', 'Short-term savings (tax free)', '#4ade80', 'savings'),
      acct('long', 'Long-term savings (60-day notice)', '#2dd4bf', 'savings'),
      { ...acct('vlar', 'VALR crypto wallet', '#60a5fa', 'investing'), feePct: 3.9, feeFlat: 0 }, // R500 sent → R480.50 received
    ],
    rules: [
      { id: 'allowance', name: 'Monthly allowance', monthly: { on: true, amount: 6000, day: 1 }, splits: { standard: 20, capitec: 40, short: 10, long: 10, vlar: 20 } },
      { id: 'side', name: 'Side income (websites & AI agents)', monthly: { on: false, amount: 0, day: 1 }, splits: { standard: 20, capitec: 0, short: 20, long: 20, vlar: 40 } },
    ],
    categories: [
      cat('housing', 'Housing', '#60a5fa', 0), cat('groceries', 'Groceries', '#4ade80', 0),
      cat('transport', 'Transport', '#facc15', 0), cat('utilities', 'Utilities', '#2dd4bf', 0),
      cat('subs', 'Subscriptions', '#c084fc', 0), cat('eating', 'Eating out', '#fb923c', 0),
      cat('fun', 'Entertainment', '#f472b6', 0), cat('shopping', 'Shopping', '#f87171', 0),
      cat('health', 'Health', '#a3e635', 0), cat('other', 'Other', '#94a3b8', 0),
    ],
    bills: [],    // expense checklist: {id,name,cost,cat,acc,monthly,month}
    income: [],   // {id,date,amount,rule,ruleName,note,auto?,sample?,allocs:[{accId,amount,done}]}
    txns: [],     // {id,date,type:'out'|'in'|'move',acc,to,amount,cat,note,sample?}
    skipAuto: [], layouts: {}, hidden: {}, opts: {},
  };
}

let state = loadState();
function loadState() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && s.v === 1) { const d = defaults(); return Object.assign(d, s, { settings: Object.assign(d.settings, s.settings) }); }
  } catch (e) { /* fall through */ }
  return defaults();
}
(function migrate() { const a = state.accounts.find(x => x.id === 'vlar'); if (a && /VLAR/.test(a.name)) { a.name = a.name.replace('VLAR', 'VALR'); } if (a && a.feePct === undefined) { a.feePct = 3.9; a.feeFlat = 0; } })();
function save() { _L = null; _B = null; try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { } }

/* ───────── money formatting ───────── */
function money(n, dec = 2) {
  const a = Math.abs(n) < 0.005 ? 0 : Math.abs(n);
  return (n < 0 && a ? '-' : '') + state.settings.cur + a.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
}
const money0 = n => money(n, 0);
function shortMoney(n) {
  const a = Math.abs(n), s = n < 0 ? '-' : '';
  if (a >= 1e6) return s + (a / 1e6).toFixed(1).replace('.0', '') + 'M';
  if (a >= 1e3) return s + (a / 1e3).toFixed(a >= 1e4 ? 0 : 1).replace('.0', '') + 'k';
  return s + Math.round(a);
}

/* ───────── lookups ───────── */
const acc = id => state.accounts.find(a => a.id === id);
const cat = id => state.categories.find(c => c.id === id);
const rule = id => state.rules.find(r => r.id === id);

/* ───────── income splitting ───────── */
function allocate(amount, splits) {
  const ids = state.accounts.map(a => a.id).filter(id => (splits[id] || 0) > 0);
  const sum = ids.reduce((s, id) => s + splits[id], 0);
  if (!sum || !(amount > 0)) return [];
  const cents = Math.round(amount * 100);
  const out = ids.map(id => ({ accId: id, c: Math.floor(cents * splits[id] / sum) }));
  let rem = cents - out.reduce((s, o) => s + o.c, 0);
  for (let i = 0; rem > 0; i = (i + 1) % out.length, rem--) out[i].c++;
  return out.map(o => ({ accId: o.accId, amount: o.c / 100, done: false }));
}
const splitSum = r => state.accounts.reduce((s, a) => s + (+r.splits[a.id] || 0), 0);

function addIncome({ amount, ruleId, date, note, auto, sample, done }) {
  const r = rule(ruleId) || state.rules[0];
  const allocs = allocate(amount, r.splits);
  allocs.forEach(a => { const f = feeFor(a.accId, a.amount); if (f > 0) a.fee = f; }); // snapshot: later fee changes don't rewrite history
  // money lands in the landing account (Standard Bank), so its own share needs no transfer
  allocs.forEach(a => { if (done || a.accId === state.settings.landing) a.done = true; });
  const inc = { id: uid(), date, amount, rule: r.id, ruleName: r.name, note: note || '', allocs };
  if (auto) inc.auto = auto; if (sample) inc.sample = true;
  state.income.push(inc);
  return inc;
}

/* Adds this month's recurring income (e.g. the 6000 allowance) once, if enabled. */
function ensureAuto() {
  if (!state.settings.autoAllowance) return [];
  const mk = mkey(today()), added = [];
  for (const r of state.rules) {
    const m = r.monthly; if (!m || !m.on || !(m.amount > 0)) continue;
    const key = `${r.id}:${mk}`;
    if (state.skipAuto.includes(key) || state.income.some(i => i.auto === key)) continue;
    const day = Math.min(+m.day || 1, daysInMonth(mk));
    if (parseInt(today().slice(8), 10) < day) continue;
    added.push(addIncome({ amount: +m.amount, ruleId: r.id, date: `${mk}-${pad(day)}`, auto: key, note: 'Auto-added' }));
  }
  if (added.length) save();
  return added;
}

/* ───────── ledger ───────── */
let _L = null, _B = null;
function ledger() {
  if (_L) return _L;
  const L = [];
  const fee = (t, accId, amt, note) => amt > 0 && L.push({ id: t.id, date: t.date, acc: accId, delta: -amt, type: 'fee', note: note || 'Provider fee', tx: t.fromTx ? t : undefined });
  for (const inc of state.income) for (const a of inc.allocs) {
    L.push({ id: inc.id, date: inc.date, acc: a.accId, delta: a.amount, type: 'income', note: inc.ruleName || 'Income', inc });
    fee(inc, a.accId, a.fee, 'Fee on ' + money(a.amount));
  }
  for (const t of state.txns) {
    if (t.type === 'out') L.push({ id: t.id, date: t.date, acc: t.acc, delta: -t.amount, type: 'out', cat: t.cat, note: t.note, tx: t });
    else if (t.type === 'in') { L.push({ id: t.id, date: t.date, acc: t.acc, delta: t.amount, type: 'in', note: t.note, tx: t }); fee(t, t.acc, t.feeAmt, 'Fee on deposit'); }
    else if (t.type === 'val') L.push({ id: t.id, date: t.date, acc: t.acc, delta: t.amount, type: 'gain', note: t.note || ('Value set to ' + money(t.value)), tx: t });
    else if (t.type === 'move') {
      L.push({ id: t.id, date: t.date, acc: t.acc, delta: -t.amount, type: 'moveout', note: t.note || ('To ' + (acc(t.to)?.name || '?')), tx: t });
      L.push({ id: t.id, date: t.date, acc: t.to, delta: t.amount, type: 'movein', note: t.note || ('From ' + (acc(t.acc)?.name || '?')), tx: t });
      fee(t, t.to, t.feeAmt, 'Fee on transfer');
    }
  }
  return _L = L.filter(e => acc(e.acc));
}
function balances() {
  if (_B) return _B;
  const b = {}, t = today();
  state.accounts.forEach(a => b[a.id] = +a.opening || 0);
  ledger().forEach(e => { if (e.date <= t) b[e.acc] += e.delta; });
  return _B = b;
}
const balance = id => balances()[id] || 0;
const totalMoney = () => Object.values(balances()).reduce((s, v) => s + v, 0);

function pending() { // unconfirmed real-world transfers
  const out = [];
  for (const inc of state.income) {
    const items = inc.allocs.filter(a => !a.done);
    if (items.length) out.push({ inc, items });
  }
  return out.sort((a, b) => a.inc.date < b.inc.date ? 1 : -1);
}
const pendingTotal = (accId) => pending().reduce((s, p) => s + p.items.filter(a => !accId || a.accId === accId).reduce((x, a) => x + a.amount, 0), 0);

/* ───────── aggregations ───────── */
function rangeStart(days) { return days ? addDays(today(), -(days - 1)) : null; }

/* provider fee charged when money arrives in an account (e.g. VALR takes a cut) */
function feeFor(accId, amount) {
  const a = acc(accId); if (!a || !(amount > 0)) return 0;
  const f = amount * (+a.feePct || 0) / 100 + (+a.feeFlat || 0);
  return Math.min(amount, Math.round(f * 100) / 100);
}
/* balance of one account as of a date */
const balanceOn = (id, date) => (+acc(id)?.opening || 0) + ledger().filter(e => e.acc === id && e.date <= date).reduce((s, e) => s + e.delta, 0);
/* investment performance: value vs what you actually put in */
function perf(id) {
  const a = acc(id), t = today(), L = ledger().filter(e => e.acc === id && e.date <= t);
  const value = (+a.opening || 0) + L.reduce((s, e) => s + e.delta, 0);
  const market = L.filter(e => e.type === 'gain').reduce((s, e) => s + e.delta, 0);
  const fees = -L.filter(e => e.type === 'fee').reduce((s, e) => s + e.delta, 0);
  const gain = market - fees, contributed = value - gain, mk = mkey(t); // gain = total return after fees
  const gainMonth = L.filter(e => e.type === 'gain' && mkey(e.date) === mk).reduce((s, e) => s + e.delta, 0);
  const last = state.txns.filter(x => x.acc === id && x.type === 'val').sort((p, q) => p.date < q.date ? 1 : -1)[0];
  return { value, gain, market, fees, contributed, pct: contributed > 0 ? gain / contributed * 100 : null, gainMonth, last };
}

function balanceSeries(ids, days, noGain) {
  const end = today();
  const L = ledger().filter(e => ids.includes(e.acc) && e.date <= end && !(noGain && (e.type === 'gain' || e.type === 'fee')));
  let start = days ? rangeStart(days) : (L.length ? L.reduce((m, e) => e.date < m ? e.date : m, end) : end);
  if (diffDays(start, end) < 6) start = addDays(end, -6);
  let base = ids.reduce((s, id) => s + (+acc(id)?.opening || 0), 0) + L.filter(e => e.date < start).reduce((s, e) => s + e.delta, 0);
  const by = {}; L.filter(e => e.date >= start).forEach(e => by[e.date] = (by[e.date] || 0) + e.delta);
  const labels = [], vals = [];
  for (let d = start; d <= end; d = addDays(d, 1)) { base += by[d] || 0; labels.push(d); vals.push(base); }
  return { labels, vals };
}
function seriesPerAccount(days) {
  return state.accounts.map(a => ({ name: a.name, color: a.color, values: balanceSeries([a.id], days).vals }));
}

function flowSeries(ids, days) {
  const end = today();
  const L = ledger().filter(e => ids.includes(e.acc) && e.date <= end);
  const start = days ? rangeStart(days) : (L.length ? L.reduce((m, e) => e.date < m ? e.date : m, end) : addDays(end, -29));
  const span = diffDays(start, end) + 1;
  const mode = span <= 35 ? 'd' : span <= 130 ? 'w' : 'm';
  const labels = [], key = e => mode === 'm' ? mkey(e.date) : Math.floor(diffDays(start, e.date) / (mode === 'w' ? 7 : 1));
  const idx = {};
  if (mode === 'm') { for (let k = mkey(start); k <= mkey(end); k = addMonths(k, 1)) { idx[k] = labels.length; labels.push(k); } }
  else { const n = Math.ceil(span / (mode === 'w' ? 7 : 1)); for (let i = 0; i < n; i++) { idx[i] = i; labels.push(addDays(start, i * (mode === 'w' ? 7 : 1))); } }
  const ins = labels.map(() => 0), outs = labels.map(() => 0);
  L.filter(e => e.date >= start).forEach(e => { const i = idx[key(e)]; if (i == null) return; e.delta > 0 ? ins[i] += e.delta : outs[i] -= e.delta; });
  return { labels, ins, outs };
}

function catTotals(ids, from) {
  const m = {};
  ledger().filter(e => e.type === 'out' && (!ids || ids.includes(e.acc)) && (!from || e.date >= from) && e.date <= today())
    .forEach(e => { const k = e.cat && cat(e.cat) ? e.cat : '_'; m[k] = (m[k] || 0) - e.delta; });
  return Object.entries(m).map(([k, v]) => ({ id: k, label: k === '_' ? 'Uncategorised' : cat(k).name, color: k === '_' ? '#94a3b8' : cat(k).color, value: v })).sort((a, b) => b.value - a.value);
}
const monthSpendByCat = mk => { const m = {}; ledger().filter(e => e.type === 'out' && mkey(e.date) === mk).forEach(e => { const k = e.cat || '_'; m[k] = (m[k] || 0) - e.delta; }); return m; };

function monthStats(mk) {
  let income = 0, debits = 0, saved = 0;
  const savIds = state.accounts.filter(a => a.role === 'savings').map(a => a.id);
  state.income.forEach(i => { if (mkey(i.date) === mk) income += i.amount; });
  ledger().forEach(e => {
    if (mkey(e.date) !== mk) return;
    if (e.type === 'out') debits -= e.delta;
    if (savIds.includes(e.acc)) saved += e.delta;
  });
  return { income, debits, saved, net: income - debits };
}

/* Budget check for the current month: pace + projection per category */
function budgetStatus() {
  const mk = mkey(today()), day = parseInt(today().slice(8), 10), dim = daysInMonth(mk);
  const cur = monthSpendByCat(mk), prev = monthSpendByCat(addMonths(mk, -1));
  const rows = state.categories.map(c => {
    const spent = cur[c.id] || 0, budget = +c.budget || 0, last = prev[c.id] || 0;
    const projected = spent / day * dim;
    return { c, spent, budget, last, projected, ratio: budget ? spent / budget : (spent ? 9 : 0), over: budget > 0 && spent > budget, risk: budget > 0 && spent <= budget && projected > budget * 1.02 };
  });
  if (cur._) rows.push({ c: { id: '_', name: 'Uncategorised', color: '#94a3b8', budget: 0 }, spent: cur._, budget: 0, last: prev._ || 0, projected: cur._ / day * dim, ratio: 0, over: false, risk: false });
  return rows.filter(r => r.spent > 0 || r.budget > 0).sort((a, b) => b.ratio - a.ratio);
}

/* ───────── sample data ───────── */
function loadSample() {
  const mk = mkey(today()), rnd = (a, b) => Math.round((a + Math.random() * (b - a)) * 100) / 100;
  for (let m = 3; m >= 1; m--) {
    const k = addMonths(mk, -m);
    addIncome({ amount: 6000, ruleId: 'allowance', date: k + '-01', sample: true, done: true, note: 'Sample' });
    if (m !== 2) addIncome({ amount: rnd(900, 2400), ruleId: 'side', date: k + '-' + pad(8 + m * 5), sample: true, done: true, note: 'Sample website job' });
  }
  const plan = [['housing', 'capitec', 1, 1000, 1000], ['utilities', 'capitec', 2, 40, 90], ['subs', 'capitec', 3, 12, 30], ['groceries', 'capitec', 8, 40, 120], ['transport', 'standard', 6, 15, 45], ['eating', 'standard', 8, 14, 55], ['fun', 'standard', 3, 20, 60], ['shopping', 'standard', 2, 30, 120], ['health', 'capitec', 1, 40, 80]];
  const first = addDays(today(), -100);
  for (let d = first; d <= today(); d = addDays(d, 1)) {
    const dom = parseInt(d.slice(8), 10), recent = d >= mk + '-01';
    for (const [c, a, perMonth, lo, hi] of plan) {
      if (c === 'housing' ? dom !== 1 : Math.random() > perMonth / 30 * (recent && c === 'eating' ? 1.9 : 1)) continue;
      state.txns.push({ id: uid(), date: d, type: 'out', acc: a, amount: rnd(lo, hi), cat: c, note: 'Sample', sample: true });
    }
  }
  const inv = acc('vlar'); if (inv) for (let m = 3; m >= 0; m--) state.txns.push({ id: uid(), date: addMonths(mk, -m) + '-15', type: 'in', acc: 'vlar', amount: rnd(20, 90), note: 'Sample market gain', sample: true });
  save();
}
function clearSample() {
  state.income = state.income.filter(i => !i.sample); state.txns = state.txns.filter(t => !t.sample); save();
}

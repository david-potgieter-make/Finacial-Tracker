'use strict';
/* ═════════ WIDGET LIBRARY ═════════ */
const WD = {};
const tabs = (key, cur, choices, attrs) => `<div class="tabs sm" data-k="${esc(key)}"><i class="pill"></i>${choices.map(([v, l]) => `<button type="button" class="${String(cur) === String(v) ? 'on' : ''}" ${attrs(v)}>${l}</button>`).join('')}</div>`;
const optTabs = (c, f, choices) => tabs(`${c.pid}|${c.wid}|${f}`, optsOf(c)[f], choices, v => `data-act="opt" data-pid="${esc(c.pid)}" data-wid="${c.wid}" data-f="${f}" data-v="${v}"`);
const dot = col => `<i class="dot" style="background:${col}"></i>`;
const empty = m => `<div class="empty">${m}</div>`;
const sw = (checked, attrs) => `<label class="sw"><input type="checkbox" ${checked ? 'checked' : ''} ${attrs}><span class="track"><span class="thumb"></span></span></label>`;
const accOptions = (sel, skip) => state.accounts.filter(a => a.id !== skip).map(a => `<option value="${a.id}" ${a.id === sel ? 'selected' : ''}>${esc(a.name)}</option>`).join('');
const RANGES = [['30', '30d'], ['90', '90d'], ['365', '1y'], ['0', 'All']];

/* ── dashboard: total ── */
WD.total = {
  id: 'total', title: 'Total money', w: 540, h: 250, minW: 320, minH: 200,
  render(c) {
    const bal = balances(), tot = totalMoney(), pos = state.accounts.filter(a => bal[a.id] > 0), sum = pos.reduce((s, a) => s + bal[a.id], 0) || 1;
    const pend = pendingTotal();
    return `<div class="lbl">Across ${state.accounts.length} accounts</div>${odo('total', tot, 'xl')}
      <div class="stack">${pos.map(a => `<span style="flex:${bal[a.id] / sum};background:${a.color}" title="${esc(a.name)} ${money0(bal[a.id])}"></span>`).join('') || '<span style="flex:1"></span>'}</div>
      <div class="legend">${state.accounts.map(a => `<a href="#/acc/${a.id}">${dot(a.color)}${esc(a.name)} <b>${money0(bal[a.id])}</b></a>`).join('')}</div>
      ${pend > 0 ? `<div class="note warn">⏳ ${money(pend)} still to move in your real bank accounts — see the checklist.</div>` : `<div class="note good">✓ Every split is confirmed in your real accounts.</div>`}`;
  },
};

/* ── dashboard: kpis ── */
WD.kpis = {
  id: 'kpis', title: 'This month', w: 540, h: 250, minW: 300, minH: 180,
  render(c) {
    const mk = mkey(today()), m = monthStats(mk), p = monthStats(addMonths(mk, -1));
    const tile = (k, label, v, pv, goodUp) => {
      const d = pv ? (v - pv) / Math.abs(pv) * 100 : null, up = d >= 0, good = goodUp ? up : !up;
      return `<div class="tile"><span class="lbl">${label}</span>${odo(c.pid + k, v, 'lg')}${d === null || !isFinite(d) ? '<span class="delta">vs last month: n/a</span>' : `<span class="delta ${good ? 'good' : 'bad'}">${up ? '▲' : '▼'} ${Math.abs(d).toFixed(0)}% vs last month</span>`}</div>`;
    };
    return `<div class="tiles">${tile('inc', 'Income', m.income, p.income, true)}${tile('deb', 'Monthly debits', m.debits, p.debits, false)}${tile('sav', 'Saved', m.saved, p.saved, true)}${tile('net', 'Net (in − out)', m.net, p.net, true)}</div>`;
  },
};

/* ── accounts list ── */
WD.accounts = {
  id: 'accounts', title: 'Accounts', w: 380, h: 300, minW: 280, minH: 160,
  render() {
    const bal = balances(), tot = Math.max(1, ...Object.values(bal).map(Math.abs));
    return `<ul class="rows">${state.accounts.map(a => `<li><a class="arow" href="#/acc/${a.id}">${dot(a.color)}<span class="an">${esc(a.name)}<small>${ROLES[a.role] || ''}</small></span><span class="bar"><i style="width:${Math.max(0, bal[a.id]) / tot * 100}%;background:${a.color}"></i></span><b>${money(bal[a.id])}</b></a></li>`).join('')}</ul>`;
  },
};

/* ── income form (add + split preview) ── */
function incomeFormHtml(compact) {
  return `<form class="form incf" data-form="income">
    <div class="row2"><label class="f">Amount<input name="amount" type="number" step="0.01" min="0" required placeholder="1000"></label>
    <label class="f">Date<input name="date" type="date" value="${today()}"></label></div>
    <label class="f">Source<select name="rule">${state.rules.map(r => `<option value="${r.id}">${esc(r.name)}</option>`).join('')}</select></label>
    ${compact ? '' : '<label class="f">Note<input name="note" placeholder="optional"></label>'}
    <div class="preview" data-preview><span class="muted">Enter an amount to see how it splits.</span></div>
    <button class="btn primary">Add income &amp; create transfer checklist</button></form>`;
}
function previewHtml(form) {
  const amt = parseFloat(form.amount.value), r = rule(form.rule.value);
  if (!(amt > 0) || !r) return '<span class="muted">Enter an amount to see how it splits.</span>';
  const al = allocate(amt, r.splits), ok = Math.round(splitSum(r)) === 100;
  return al.map(a => `<div class="pv">${dot(acc(a.accId).color)}<span>${esc(acc(a.accId).name)}</span><b>${money(a.amount)}</b><em>${(a.amount / amt * 100).toFixed(0)}%</em></div>`).join('') + (ok ? '' : `<div class="note warn">Split adds to ${splitSum(r)}% — it is normalised to 100%.</div>`);
}
WD.addincome = {
  id: 'addincome', title: 'Add income', w: 380, h: 400, minW: 300, minH: 320,
  render() { return incomeFormHtml(true); },
};

/* ── checklist of real-world transfers ── */
WD.checklist = {
  id: 'checklist', title: 'Transfer checklist', w: 400, h: 400, minW: 300, minH: 200,
  ctrl() { const n = pending().reduce((s, p) => s + p.items.length, 0); return n ? `<span class="badge">${n} to do</span>` : ''; },
  render() {
    const P = pending();
    if (!P.length) return empty('✓ All caught up.<br>New income creates a to-do for each account split.');
    return P.map(({ inc, items }) => `<div class="grp"><div class="gh"><b>${esc(inc.ruleName)}</b><span>${shortDate(inc.date)} · ${money(inc.amount)}</span></div>
      ${inc.allocs.map(a => `<label class="chk ${a.done ? 'done' : ''}"><input type="checkbox" ${a.done ? 'checked' : ''} data-chg="tick" data-inc="${inc.id}" data-acc="${a.accId}"><span class="box"><svg viewBox="0 0 16 16"><path d="M3.5 8.5l3 3 6-7"/></svg></span><span class="ct">Move <b>${money(a.amount)}</b> → ${dot(acc(a.accId)?.color)}${esc(acc(a.accId)?.name || '?')}</span></label>`).join('')}</div>`).join('');
  },
};

/* ── overspending ── */
function insightLines(rows) {
  const out = rows.filter(r => r.over), risk = rows.filter(r => r.risk);
  const lines = [];
  if (out.length) lines.push({ k: 'bad', t: `${out.length} categor${out.length > 1 ? 'ies are' : 'y is'} over budget — ${money0(out.reduce((s, r) => s + r.spent - r.budget, 0))} over in total. Biggest: <b>${esc(out[0].c.name)}</b> (${money0(out[0].spent - out[0].budget)} over).` });
  if (risk.length) lines.push({ k: 'warn', t: `On pace to exceed: ${risk.slice(0, 3).map(r => `<b>${esc(r.c.name)}</b> (~${money0(r.projected)})`).join(', ')}.` });
  const jump = rows.filter(r => r.last > 20 && r.spent > r.last * 1.3).sort((a, b) => (b.spent - b.last) - (a.spent - a.last))[0];
  if (jump) lines.push({ k: 'warn', t: `<b>${esc(jump.c.name)}</b> is already ${money0(jump.spent - jump.last)} above all of last month.` });
  if (!lines.length) lines.push({ k: 'good', t: rows.some(r => r.spent) ? 'Every category is within budget and pacing fine.' : 'No spending logged this month yet.' });
  return lines;
}
WD.overspend = {
  id: 'overspend', title: 'Where you’re overspending', w: 520, h: 430, minW: 340, minH: 240,
  render() {
    const rows = budgetStatus();
    return insightLines(rows).map(l => `<div class="note ${l.k}">${l.t}</div>`).join('') +
      `<ul class="budg">${rows.map(r => { const pct = r.budget ? Math.min(100, r.spent / r.budget * 100) : (r.spent ? 100 : 0);
        return `<li class="${r.over ? 'over' : r.risk ? 'risk' : ''}"><div class="bt">${dot(r.c.color)}<span>${esc(r.c.name)}</span><b>${money0(r.spent)}</b><em>/ ${r.budget ? money0(r.budget) : 'no budget'}</em></div><div class="meter"><i style="width:${pct}%;background:${r.over ? 'var(--bad)' : r.risk ? 'var(--warn)' : r.c.color}"></i></div></li>`; }).join('')}</ul>`;
  },
};

/* ── investment valuation: enter what the account is worth now, gain/loss is measured ── */
WD.valuation = {
  id: 'valuation', title: 'Current value & performance', w: 520, h: 600, minW: 340, minH: 420,
  render(c) {
    const a = acc(c.acc), p = perf(a.id), up = p.gain >= 0;
    const days = 180, v = balanceSeries([a.id], days), k = balanceSeries([a.id], days, true);
    const hist = state.txns.filter(t => t.acc === a.id && t.type === 'val').sort((x, y) => x.date < y.date ? 1 : -1).slice(0, 6);
    return `<form class="form" data-form="val"><input type="hidden" name="acc" value="${a.id}">
      <div class="row2"><label class="f">What is it worth right now? (${esc(state.settings.cur)})<input name="value" type="number" step="0.01" min="0" required placeholder="${p.value.toFixed(2)}"></label><label class="f">Date<input name="date" type="date" value="${today()}"></label></div>
      <button class="btn primary">Update value &amp; measure gain / loss</button></form>
      <div class="perf"><div><span class="lbl">Value</span>${odo(c.pid + 'pv', p.value, 'lg')}</div>
      <div><span class="lbl">Put in</span>${odo(c.pid + 'pc', p.contributed, 'lg')}</div>
      <div><span class="lbl">${up ? 'Gained' : 'Lost'}</span><span class="${up ? 'pos' : 'neg'}">${odo(c.pid + 'pg', p.gain, 'lg')}</span><small class="${up ? 'pos' : 'neg'}">${p.pct === null ? 'no deposits yet' : (up ? '▲ +' : '▼ ') + p.pct.toFixed(2) + '%'}</small></div></div>
      <div class="muted sm">${a.feePct || a.feeFlat ? `Fee on money in: <b>${a.feePct || 0}%${a.feeFlat ? ' + ' + money(a.feeFlat) : ''}</b> · paid so far <b class="neg">${money(p.fees)}</b> · market ${p.market >= 0 ? '+' : ''}${money(p.market)}<br>` : ''}This month: <b class="${p.gainMonth >= 0 ? 'pos' : 'neg'}">${p.gainMonth >= 0 ? '+' : ''}${money(p.gainMonth)}</b> · ${p.last ? `last updated ${longDate(p.last.date)}` : 'no value entered yet'}</div>
      <form class="form calib" data-form="calib"><input type="hidden" name="acc" value="${a.id}"><div class="sub" style="margin:12px 0 2px">Work out the fee from a real transfer</div>
      <div class="row2"><label class="f">I sent<input name="sent" type="number" step="0.01" min="0" placeholder="500"></label><label class="f">${esc(a.name.split(' ')[0])} credited<input name="got" type="number" step="0.01" min="0" placeholder="480.50"></label></div>
      <button class="btn sm">Set fee from this transfer</button></form>
      ${chart({ pid: c.pid, wid: 'valchart', w: c.w, h: 170 }, { type: 'line', labels: v.labels, series: [{ name: 'Value', color: a.color, values: v.vals }, { name: 'Put in', color: '#94a3b8', values: k.vals }] })}
      ${hist.length ? `<div class="sub">Recent updates</div><table class="tbl"><tbody>${hist.map(t => `<tr><td class="num">${shortDate(t.date)}</td><td>Worth ${money(t.value)}</td><td class="num ${t.amount < 0 ? 'neg' : 'pos'}">${t.amount < 0 ? '−' : '+'}${money(Math.abs(t.amount))}</td><td class="act"><button class="ib" data-act="del-tx" data-id="${t.id}" title="Delete" aria-label="Delete">🗑</button></td></tr>`).join('')}</tbody></table>` : ''}`;
  },
};

/* ── expense checklist: tick = paid → logged as an expense and taken off Capitec ── */
const billsAcc = () => (state.accounts.find(a => a.role === 'bills') || state.accounts[0])?.id;
const billKey = b => `${b.id}:${mkey(today())}`;
const billTx = b => state.txns.find(t => t.bill === billKey(b));
const visibleBills = () => { const mk = mkey(today()); return state.bills.filter(b => b.monthly ? b.month <= mk : b.month === mk); };
function toggleBill(id) {
  const b = state.bills.find(x => x.id === id); if (!b) return;
  const tx = billTx(b);
  if (tx) state.txns = state.txns.filter(t => t !== tx);
  else {
    if (balance(b.acc) < b.cost) toast(`${acc(b.acc)?.name} only has ${money(balance(b.acc))} — it will go negative`, 'bad');
    state.txns.push({ id: uid(), date: today(), type: 'out', acc: b.acc, amount: b.cost, cat: b.cat || '', note: b.name, bill: billKey(b) });
  }
  save(); refresh();
}
WD.bills = {
  id: 'bills', title: 'Expense checklist', w: 500, h: 600, minW: 340, minH: 340,
  render(c) {
    const L = visibleBills(), paid = L.filter(b => billTx(b)), sumP = paid.reduce((s, b) => s + b.cost, 0), sumA = L.reduce((s, b) => s + b.cost, 0);
    const capId = billsAcc(), left = sumA - sumP;
    return `<div class="perf" style="grid-template-columns:1fr 1fr"><div><span class="lbl">Paid this month</span>${odo(c.pid + 'bp', sumP, 'lg')}</div><div><span class="lbl">Still to pay</span>${odo(c.pid + 'bl', left, 'lg')}</div></div>
      <div class="muted sm" style="margin-bottom:10px">${capId ? `${esc(acc(capId).name)} balance: <b>${money(balance(capId))}</b>${balance(capId) < left ? ' — <span class="neg">short for what is left</span>' : ' — enough for what is left'}` : ''}</div>
      <form class="form billf" data-form="bill"><div class="row2"><label class="f">Expense<input name="name" required placeholder="e.g. Rent"></label><label class="f">Cost (${esc(state.settings.cur)})<input name="cost" type="number" step="0.01" min="0" required placeholder="0.00"></label></div>
      <div class="row2"><label class="f">Category<select name="cat">${state.categories.map(k => `<option value="${k.id}">${esc(k.name)}</option>`).join('')}<option value="">Uncategorised</option></select></label><label class="f">Paid from<select name="acc">${accOptions(capId)}</select></label></div>
      <div class="f row">Repeats every month <label class="sw"><input type="checkbox" name="monthly" checked><span class="track"><span class="thumb"></span></span></label></div>
      <button class="btn primary">Add to checklist</button></form>
      <div class="sub">${monthLong(mkey(today()))}</div>` +
      (L.length ? L.map(b => { const done = !!billTx(b); return `<div class="billrow ${done ? 'paid' : ''}"><label class="chk ${done ? 'done' : ''}"><input type="checkbox" ${done ? 'checked' : ''} data-chg="billtick" data-id="${b.id}"><span class="box"><svg viewBox="0 0 16 16"><path d="M3.5 8.5l3 3 6-7"/></svg></span><span class="ct">${esc(b.name)}<small>&nbsp;${esc(cat(b.cat)?.name || '')}</small></span></label>
        <span class="mtog" title="Repeats every month">${sw(b.monthly, `data-ent="bills" data-id="${b.id}" data-f="monthly" data-t="bool"`)}<small>monthly</small></span>
        <input class="cost" type="number" min="0" step="0.01" data-ent="bills" data-id="${b.id}" data-f="cost" data-t="num" value="${b.cost}" aria-label="Cost"><button class="ib" data-act="del-bill" data-id="${b.id}" title="Remove" aria-label="Remove">🗑</button></div>`; }).join('') : '<div class="muted sm">Nothing added yet — add your rent, subscriptions, insurance…</div>');
  },
};

/* ── Capitec cover: is there enough in the debit account for the month? ── */
WD.cover = {
  id: 'cover', title: 'Monthly debits cover', w: 420, h: 300, minW: 300, minH: 220,
  render() {
    const bills = state.accounts.filter(a => a.role === 'bills');
    if (!bills.length) return empty('Set an account’s role to “Bills / expenses” in Settings to track debit cover.');
    const mk = mkey(today()), cur = monthSpendByCat(mk);
    const budget = state.categories.reduce((s, k) => s + (+k.budget || 0), 0);
    const spent = Object.values(cur).reduce((s, v) => s + v, 0);
    const left = Math.max(0, budget - spent), bal = bills.reduce((s, a) => s + balance(a.id), 0), gap = bal - left;
    const row = (l, v, cls = '') => `<div class="pv"><span>${l}</span><b class="${cls}">${money(v)}</b></div>`;
    return `<div class="lbl">${bills.map(a => esc(a.name)).join(', ')}</div>${odo('cover' + curPid, bal, 'lg')}
      <div class="preview" style="margin-top:12px">${row('Total monthly budget (start-of-month top-up)', budget)}${row('Debits so far this month', spent)}${row('Still expected to go off', left)}</div>
      <div class="note ${!budget ? '' : gap >= 0 ? 'good' : 'bad'}">${!budget ? 'Set category budgets in Settings so I know how much the month’s debits need.' : gap >= 0 ? `✓ Covered — ${money(gap)} spare after the remaining debits.` : `Short by ${money(-gap)} — top up before the remaining debits go off.`}</div>`;
  },
};

/* ── goals ── */
function goalHtml(a) {
  const g = a.goal; if (!g || !(g.target > 0)) return null;
  const bal = balance(a.id), pct = Math.max(0, Math.min(1, bal / g.target)), need = Math.max(0, g.target - bal);
  const monthsLeft = Math.max(.1, (parseD(g.date || today()) - new Date()) / (30.44 * 864e5));
  const perMonth = need / monthsLeft;
  const since = addDays(today(), -90), avg = ledger().filter(e => e.acc === a.id && e.date >= since && e.date <= today()).reduce((s, e) => s + e.delta, 0) / 3;
  let status, k;
  if (!need) { status = 'Goal reached 🎉'; k = 'good'; }
  else if (avg >= perMonth) { status = `On track — ${money0(avg)}/mo vs ${money0(perMonth)}/mo needed`; k = 'good'; }
  else { status = `Behind — need ${money0(perMonth)}/mo, averaging ${money0(Math.max(0, avg))}/mo`; k = 'bad'; }
  const eta = need && avg > 0 ? `At this pace: ${longDate(addDays(today(), Math.round(need / avg * 30.44)))}` : need ? 'Add savings to project a finish date.' : '';
  const C = 2 * Math.PI * 42;
  return `<div class="goal"><svg viewBox="0 0 100 100" width="104" height="104"><circle class="dtrack" cx="50" cy="50" r="42"/><circle class="gring" cx="50" cy="50" r="42" stroke="${a.color}" stroke-dasharray="${pct * C} ${C}" transform="rotate(-90 50 50)"/><text x="50" y="55" text-anchor="middle" class="dv">${(pct * 100).toFixed(0)}%</text></svg>
    <div><div class="gt">${dot(a.color)}<b>${esc(a.name)}</b>&nbsp;goal</div><div class="gn">${money0(bal)} <small>of ${money0(g.target)}${g.date ? ' by ' + longDate(g.date) : ''}</small></div><div class="note ${k}">${status}</div><div class="muted sm">${eta}</div></div></div>`;
}
WD.goals = {
  id: 'goals', title: 'Savings goals', w: 420, h: 300, minW: 320, minH: 170,
  render() {
    const gs = state.accounts.map(goalHtml).filter(Boolean);
    return gs.length ? gs.join('<hr>') : empty('No goals yet. Set a target on any account in <a href="#/settings">Settings</a>.');
  },
};
WD.goal = { ...WD.goals, id: 'goal', title: 'Goal', w: 420, h: 230, render(c) { return goalHtml(acc(c.acc)) || empty('No goal set for this account.<br>Add a target amount &amp; date in <a href="#/settings">Settings → Accounts</a>.'); } };

/* ── trend ── */
WD.trend = {
  id: 'trend', title: 'Trend', w: 660, h: 350, minW: 320, minH: 220, noscroll: true,
  opts: c => ({ type: c.acc ? 'area' : 'line', range: '90' }),
  ctrl(c) { return optTabs(c, 'type', [['area', 'Area'], ['line', 'Line'], ['bar', 'In/Out']]) + optTabs(c, 'range', RANGES); },
  render(c) {
    const o = optsOf(c), days = +o.range, ids = c.acc ? [c.acc] : state.accounts.map(a => a.id);
    if (o.type === 'bar') { const f = flowSeries(ids, days); return chart(c, { type: 'bar', labels: f.labels, series: [{ name: 'Money in', color: '#4ade80', values: f.ins }, { name: 'Money out', color: '#f87171', values: f.outs }] }); }
    if (!c.acc && o.type === 'line') { const s = seriesPerAccount(days); return chart(c, { type: 'line', labels: balanceSeries([state.accounts[0]?.id], days).labels, series: s }); }
    const b = balanceSeries(ids, days);
    return chart(c, { type: o.type, labels: b.labels, series: [{ name: c.acc ? acc(c.acc).name : 'Total', color: c.acc ? acc(c.acc).color : state.settings.accent, values: b.vals }] });
  },
};

/* ── category breakdown ── */
WD.cats = {
  id: 'cats', title: 'Spending by category', w: 440, h: 350, minW: 280, minH: 200,
  opts: { range: 'month' },
  ctrl(c) { return optTabs(c, 'range', [['month', 'Month'], ['30', '30d'], ['90', '90d'], ['365', '1y']]); },
  render(c) {
    const r = optsOf(c).range, from = r === 'month' ? mkey(today()) + '-01' : rangeStart(+r);
    return donut(c, catTotals(c.acc ? [c.acc] : null, from), 'spent');
  },
};

/* ── income vs debits by month ── */
WD.months = {
  id: 'months', title: 'Income vs debits', w: 560, h: 320, minW: 320, minH: 200, noscroll: true,
  opts: { n: '6' },
  ctrl(c) { return optTabs(c, 'n', [['6', '6 mo'], ['12', '12 mo']]); },
  render(c) {
    const n = +optsOf(c).n, ks = []; for (let i = n - 1; i >= 0; i--) ks.push(addMonths(mkey(today()), -i));
    const st = ks.map(monthStats);
    return chart(c, { type: 'bar', labels: ks, series: [{ name: 'Income', color: '#4ade80', values: st.map(s => s.income) }, { name: 'Debits', color: '#f87171', values: st.map(s => s.debits) }, { name: 'Saved', color: '#60a5fa', values: st.map(s => Math.max(0, s.saved)) }] });
  },
};

/* ── ledger rows ── */
const TYPE_LABEL = { fee: 'Provider fee', gain: 'Value update', income: 'Income split', out: 'Expense', in: 'Deposit', moveout: 'Transfer out', movein: 'Transfer in' };
function entryRow(e, showAcc, del = true) {
  const cname = e.type === 'out' ? (cat(e.cat)?.name || 'Uncategorised') : TYPE_LABEL[e.type];
  const a = acc(e.acc);
  return `<tr><td class="num">${shortDate(e.date)}</td><td>${showAcc ? dot(a.color) + esc(a.name) + ' · ' : ''}${esc(cname)}${e.note && e.note !== cname ? `<small> ${esc(e.note)}</small>` : ''}</td><td class="num ${e.delta < 0 ? 'neg' : 'pos'}">${e.delta < 0 ? '−' : '+'}${money(Math.abs(e.delta))}</td><td class="act">${e.type === 'gain' || e.type === 'fee' ? '' : `<button class="ib" data-act="${e.tx ? 'edit-tx' : 'edit-inc'}" data-id="${e.id}" title="Edit" aria-label="Edit">✎</button>`}${del && e.tx ? `<button class="ib" data-act="del-tx" data-id="${e.id}" title="Delete" aria-label="Delete">🗑</button>` : ''}</td></tr>`;
}
WD.recent = {
  id: 'recent', title: 'Recent activity', w: 560, h: 360, minW: 320, minH: 180,
  render() {
    const L = ledger().filter(e => e.date <= today()).sort((a, b) => a.date < b.date ? 1 : -1).slice(0, 25);
    return L.length ? `<table class="tbl"><tbody>${L.map(e => entryRow(e, true, false)).join('')}</tbody></table>` : empty('Nothing logged yet.');
  },
};

/* ── account page widgets ── */
WD.balance = {
  id: 'balance', title: 'Balance', w: 380, h: 270, minW: 280, minH: 190,
  render(c) {
    const a = acc(c.acc), mk = mkey(today());
    const L = ledger().filter(e => e.acc === a.id && mkey(e.date) === mk);
    const inn = L.filter(e => e.delta > 0).reduce((s, e) => s + e.delta, 0), out = -L.filter(e => e.delta < 0).reduce((s, e) => s + e.delta, 0);
    const pend = pending().flatMap(p => p.items.filter(i => i.accId === a.id).map(i => ({ ...i, inc: p.inc })));
    return `<div class="lbl">${dot(a.color)}${esc(a.name)} · ${ROLES[a.role] || ''}</div>${odo(c.pid + 'bal', balance(a.id), 'xl')}
      <div class="split2"><div><span class="lbl">In this month</span><b class="pos">+${money(inn)}</b></div><div><span class="lbl">Out this month</span><b class="neg">−${money(out)}</b></div></div>
      ${pend.length ? `<div class="note warn">⏳ ${pend.length} transfer${pend.length > 1 ? 's' : ''} to confirm: ${pend.map(p => `<label class="mini"><input type="checkbox" data-chg="tick" data-inc="${p.inc.id}" data-acc="${a.id}"> ${money(p.amount)}</label>`).join(' ')}</div>` : ''}`;
  },
};

function logFormHtml(accId) {
  const other = state.accounts.find(a => a.id !== accId)?.id;
  return `<form class="form logf" data-form="log" data-type="out">
    <div class="tabs" data-k="logtype"><i class="pill"></i><button type="button" class="on" data-act="logtype" data-v="out">Expense</button><button type="button" data-act="logtype" data-v="in">Deposit</button><button type="button" data-act="logtype" data-v="move">Transfer</button></div>
    <input type="hidden" name="type" value="out">
    <div class="row2"><label class="f">Amount<input name="amount" type="number" step="0.01" min="0" required placeholder="0.00"></label><label class="f">Date<input name="date" type="date" value="${today()}"></label></div>
    <div class="row2"><label class="f"><span data-lbl>Account</span><select name="acc">${accOptions(accId)}</select></label>
    <label class="f" data-show="move">To<select name="to">${accOptions(other)}</select></label>
    <label class="f" data-show="out">Category<select name="cat">${state.categories.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}<option value="">Uncategorised</option></select></label></div>
    <label class="f" data-show="move">Amount actually received (optional — leave blank to use the account’s fee)<input name="received" type="number" step="0.01" min="0" placeholder="e.g. 480.50"></label>
    <label class="f">Note<input name="note" placeholder="what was it?"></label>
    <button class="btn primary">Add to log</button></form>`;
}
WD.log = {
  id: 'log', title: 'Log today', w: 400, h: 520, minW: 300, minH: 330,
  render(c) {
    const t = today(), L = ledger().filter(e => e.acc === c.acc && e.date === t);
    return logFormHtml(c.acc) + `<div class="sub">Today so far</div>` + (L.length ? `<table class="tbl"><tbody>${L.map(e => entryRow(e, false)).join('')}</tbody></table>` : '<div class="muted sm">Nothing logged today.</div>');
  },
};
WD.table = {
  id: 'table', title: 'Log history', w: 720, h: 400, minW: 360, minH: 200,
  opts: { range: '90' },
  ctrl(c) { return optTabs(c, 'range', RANGES); },
  render(c) {
    const r = +optsOf(c).range, from = rangeStart(r);
    const L = ledger().filter(e => e.acc === c.acc && e.date <= today() && (!from || e.date >= from)).sort((a, b) => a.date < b.date ? 1 : -1);
    if (!L.length) return empty('No entries in this range.');
    const inn = L.filter(e => e.delta > 0).reduce((s, e) => s + e.delta, 0), out = L.filter(e => e.delta < 0).reduce((s, e) => s - e.delta, 0);
    return `<div class="sumline"><span>${L.length} entries</span><span class="pos">+${money(inn)}</span><span class="neg">−${money(out)}</span></div><table class="tbl"><tbody>${L.map(e => entryRow(e, false)).join('')}</tbody></table>`;
  },
};

/* ── income page ── */
WD.history = {
  id: 'history', title: 'Income history', w: 720, h: 400, minW: 360, minH: 200,
  render() {
    const I = [...state.income].sort((a, b) => a.date < b.date ? 1 : -1);
    if (!I.length) return empty('No income logged yet.');
    return `<table class="tbl"><tbody>${I.map(i => `<tr><td class="num">${shortDate(i.date)}</td><td>${esc(i.ruleName)}${i.note ? `<small> ${esc(i.note)}</small>` : ''}<div class="chips">${i.allocs.map(a => `<button class="chip ${a.done ? 'done' : ''}" data-act="tick" data-inc="${i.id}" data-acc="${a.accId}" title="${a.done ? 'Confirmed' : 'Click when moved'}">${dot(acc(a.accId)?.color)}${esc(acc(a.accId)?.name || '?')} ${money0(a.amount)} ${a.done ? '✓' : '○'}</button>`).join('')}</div></td><td class="num pos">+${money(i.amount)}</td><td class="act"><button class="ib" data-act="edit-inc" data-id="${i.id}" title="Edit amounts" aria-label="Edit">✎</button><button class="ib" data-act="del-inc" data-id="${i.id}" title="Delete" aria-label="Delete">🗑</button></td></tr>`).join('')}</tbody></table>`;
  },
};

WD.rules = {
  id: 'rules', title: 'Income split rules', w: 620, h: 520, minW: 360, minH: 240,
  ctrl() { return `<button class="btn sm" data-act="add-rule">+ Rule</button>`; },
  render() {
    return state.rules.map(r => {
      const s = splitSum(r), ok = Math.round(s) === 100, m = r.monthly || {};
      return `<div class="rule"><div class="rh"><input class="seamless" data-ent="rules" data-id="${r.id}" data-f="name" value="${esc(r.name)}"><span class="badge ${ok ? 'good' : 'warn'}">${s}%</span>${state.rules.length > 1 ? `<button class="ib" data-act="del-rule" data-id="${r.id}" title="Delete rule">🗑</button>` : ''}</div>
        <div class="splits">${state.accounts.map(a => `<label class="sp">${dot(a.color)}<span>${esc(a.name)}</span><input type="number" min="0" max="100" step="any" data-ent="rules" data-id="${r.id}" data-f="splits.${a.id}" data-t="num" value="${r.splits[a.id] ?? 0}"><em>%</em></label>`).join('')}</div>
        <div class="stack sm">${state.accounts.map(a => `<span style="flex:${r.splits[a.id] || 0};background:${a.color}"></span>`).join('')}</div>
        <div class="rm">${sw(m.on, `data-ent="rules" data-id="${r.id}" data-f="monthly.on" data-t="bool"`)}<span>Recurring monthly</span><input type="number" min="0" step="any" data-ent="rules" data-id="${r.id}" data-f="monthly.amount" data-t="num" value="${m.amount || 0}"><span>on day</span><input class="narrow" type="number" min="1" max="28" data-ent="rules" data-id="${r.id}" data-f="monthly.day" data-t="num" value="${m.day || 1}"></div></div>`;
    }).join('');
  },
};

/* ── settings widgets ── */
WD.general = {
  id: 'general', title: 'General', w: 400, h: 400, minW: 300, minH: 280,
  render() {
    const s = state.settings;
    return `<div class="form"><label class="f row">Currency symbol<input class="narrow" data-ent="settings" data-f="cur" value="${esc(s.cur)}" maxlength="3"></label>
      <label class="f row">Income lands in<select style="width:160px" data-ent="settings" data-f="landing">${accOptions(s.landing)}</select></label>
      <label class="f row">Accent colour<input type="color" data-ent="settings" data-f="accent" value="${s.accent}"></label>
      <div class="f row">Light theme ${sw(s.theme === 'light', 'data-ent="settings" data-f="theme" data-t="theme"')}</div>
      <div class="f row">Auto-add monthly income ${sw(s.autoAllowance, 'data-ent="settings" data-f="autoAllowance" data-t="bool"')}</div>
      <label class="f">Minimum spacing between widgets <b>${s.gap}px</b><input type="range" min="0" max="48" step="2" data-ent="settings" data-f="gap" data-t="num" value="${s.gap}"></label>
      <button class="btn" data-act="arrange">Auto-arrange this page</button></div>`;
  },
};
WD.accountsCfg = {
  id: 'accountsCfg', title: 'Accounts & goals', w: 760, h: 440, minW: 400, minH: 220,
  ctrl() { return `<button class="btn sm" data-act="add-account">+ Account</button>`; },
  render() {
    return `<div class="hint">Drag the grip to reorder — the sidebar follows.</div><div data-sort="accounts">${state.accounts.map(a => `<div class="srow" data-id="${a.id}"><span class="grip" title="Drag to reorder">⋮⋮</span>
      <input type="color" data-ent="accounts" data-id="${a.id}" data-f="color" value="${a.color}">
      <input class="grow" data-ent="accounts" data-id="${a.id}" data-f="name" value="${esc(a.name)}" aria-label="Name">
      <select data-ent="accounts" data-id="${a.id}" data-f="role" aria-label="Role">${Object.entries(ROLES).map(([k, v]) => `<option value="${k}" ${a.role === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
      <label class="mini2">Starting balance<input type="number" step="any" data-ent="accounts" data-id="${a.id}" data-f="opening" data-t="num" value="${a.opening || 0}"></label>
      <label class="mini2">Fee % in<input type="number" min="0" step="any" data-ent="accounts" data-id="${a.id}" data-f="feePct" data-t="num" value="${a.feePct || 0}"></label>
      <label class="mini2">Flat fee in<input type="number" min="0" step="any" data-ent="accounts" data-id="${a.id}" data-f="feeFlat" data-t="num" value="${a.feeFlat || 0}"></label>
      <label class="mini2">Goal<input type="number" step="any" min="0" data-ent="accounts" data-id="${a.id}" data-f="goal.target" data-t="num" value="${a.goal?.target || ''}" placeholder="none"></label>
      <label class="mini2">By<input type="date" data-ent="accounts" data-id="${a.id}" data-f="goal.date" value="${a.goal?.date || ''}"></label>
      <button class="ib" data-act="del-account" data-id="${a.id}" title="Delete account" aria-label="Delete">🗑</button></div>`).join('')}</div>`;
  },
};
WD.categoriesCfg = {
  id: 'categoriesCfg', title: 'Expense categories & budgets', w: 560, h: 560, minW: 340, minH: 240,
  ctrl() { return `<button class="btn sm" data-act="add-cat">+ Category</button>`; },
  render() {
    return `<div class="hint">Monthly budget powers the overspending alerts. Set 0 for no budget.</div><div data-sort="categories">${state.categories.map(k => `<div class="srow" data-id="${k.id}"><span class="grip" title="Drag to reorder">⋮⋮</span>
      <input type="color" data-ent="categories" data-id="${k.id}" data-f="color" value="${k.color}">
      <input class="grow" data-ent="categories" data-id="${k.id}" data-f="name" value="${esc(k.name)}" aria-label="Name">
      <label class="mini2">Budget / mo<input type="number" min="0" step="any" data-ent="categories" data-id="${k.id}" data-f="budget" data-t="num" value="${k.budget || 0}"></label>
      <button class="ib" data-act="del-cat" data-id="${k.id}" title="Delete" aria-label="Delete">🗑</button></div>`).join('')}</div>`;
  },
};
WD.data = {
  id: 'data', title: 'Data', w: 400, h: 330, minW: 300, minH: 240,
  render() {
    return `<div class="form"><p class="muted sm">Everything is stored in this browser. Export a backup now and then.</p>
      <button class="btn" data-act="export">Export backup (.json)</button>
      <label class="btn filebtn">Import backup<input type="file" accept=".json,application/json" data-chg="import" hidden></label>
      <button class="btn" data-act="sample">Load sample data (to preview charts)</button>
      <button class="btn" data-act="clear-sample">Remove sample data</button>
      <button class="btn danger" data-act="reset">Reset everything…</button></div>`;
  },
};

/* ═════════ PAGES ═════════ */
function pageDef(pid) {
  if (pid === 'dashboard') return { title: 'Dashboard', sub: longDateFull(), widgets: ['total', 'kpis', 'checklist', 'addincome', 'bills', 'cover', 'accounts', 'trend', 'overspend', 'cats', 'goals', 'months', 'recent'].map(i => WD[i]) };
  if (pid === 'income') return { title: 'Income & splits', sub: 'Every deposit is divided by your rules, then ticked off here', widgets: ['addincome', 'checklist', 'rules', 'history', 'months'].map(i => WD[i]) };
  if (pid === 'settings') return { title: 'Settings', sub: 'Almost everything here is adjustable', widgets: ['general', 'accountsCfg', 'categoriesCfg', 'data'].map(i => WD[i]) };
  if (pid.startsWith('acc:')) { const a = acc(pid.slice(4)); if (!a) return null; return { title: a.name, sub: ROLES[a.role], color: a.color, widgets: ['balance', ...(a.role === 'investing' ? ['valuation'] : []), 'log', ...(a.role === 'bills' ? ['bills', 'cover'] : []), 'trend', 'cats', 'goal', 'table'].map(i => WD[i]) }; }
  return null;
}
const longDateFull = () => { const d = new Date(); return ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS_L[d.getMonth()] + ' ' + d.getFullYear(); };

/* ═════════ ACTIONS ═════════ */
const acts = {
  remount() { route(false); },
  hide(el) { const pid = cur.pid; (state.hidden[pid] ||= {})[el.dataset.wid] = true; save(); route(false); toast('Widget hidden — bring it back from “Widgets”'); },
  arrange() { arrange(); },
  opt(el) { const k = el.dataset.pid + '|' + el.dataset.wid; (state.opts[k] ||= {})[el.dataset.f] = el.dataset.v; save(); renderWidget($(`.w[data-wid="${el.dataset.wid}"]`)); },
  logtype(el) {
    const f = el.closest('form'), t = el.dataset.v; f.dataset.type = t; f.type.value = t;
    $$('.tabs button', f).forEach(b => b.classList.toggle('on', b === el)); glide($('.tabs', f));
    $('[data-lbl]', f).textContent = t === 'move' ? 'From' : 'Account';
  },
  tick(el) { tickAlloc(el.dataset.inc, el.dataset.acc); },
  'del-tx'(el) { confirmModal('Delete this entry?', () => { state.txns = state.txns.filter(t => t.id !== el.dataset.id); save(); refresh(); }, el); },
  'del-inc'(el) { confirmModal('Delete this income entry and its split? Balances will update.', () => { const i = state.income.find(x => x.id === el.dataset.id); if (i?.auto) state.skipAuto.push(i.auto); state.income = state.income.filter(x => x.id !== el.dataset.id); save(); refresh(); }, el); },
  'add-rule'() { state.rules.push({ id: uid(), name: 'New income source', monthly: { on: false, amount: 0, day: 1 }, splits: Object.fromEntries(state.accounts.map(a => [a.id, 0])) }); save(); refresh(); },
  'del-rule'(el) { confirmModal('Delete this split rule? Past income keeps its recorded split.', () => { state.rules = state.rules.filter(r => r.id !== el.dataset.id); save(); refresh(); }, el); },
  'add-account'(el) { state.accounts.push({ id: uid(), name: 'New account', color: PALETTE[state.accounts.length % PALETTE.length], role: 'other', opening: 0, goal: null }); save(); refreshAll(); },
  'del-account'(el) { const a = acc(el.dataset.id); confirmModal(`Delete “${esc(a.name)}” and every entry in it?`, () => { state.accounts = state.accounts.filter(x => x.id !== a.id); state.txns = state.txns.filter(t => t.acc !== a.id && t.to !== a.id); state.income.forEach(i => i.allocs = i.allocs.filter(x => x.accId !== a.id)); save(); refreshAll(); }, el); },
  'del-bill'(el) { state.bills = state.bills.filter(b => b.id !== el.dataset.id); save(); refresh(); },
  'add-cat'() { state.categories.push({ id: uid(), name: 'New category', color: PALETTE[state.categories.length % PALETTE.length], budget: 0 }); save(); refresh(); },
  'del-cat'(el) { state.categories = state.categories.filter(k => k.id !== el.dataset.id); state.txns.forEach(t => { if (t.cat === el.dataset.id) t.cat = ''; }); save(); refresh(); },
  sort(kind, ids) { const m = Object.fromEntries(state[kind].map(x => [x.id, x])); state[kind] = ids.map(i => m[i]); save(); kind === 'accounts' ? refreshAll() : refresh(); },
  export() { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(state, null, 1)], { type: 'application/json' })); a.download = `ledger-backup-${today()}.json`; a.click(); },
  sample() { loadSample(); refreshAll(); toast('Sample data loaded'); },
  'clear-sample'() { clearSample(); refreshAll(); toast('Sample data removed'); },
  reset(el) { confirmModal('Erase ALL data and settings in this browser? This cannot be undone.', () => { localStorage.removeItem(KEY); location.hash = '#/dashboard'; location.reload(); }, el); },
  widgets(el) {
    const d = pageDef(cur.pid); if (!d) return; const hid = state.hidden[cur.pid] || {};
    openPop(`<div class="ph">Widgets on this page</div>${d.widgets.map(w => `<label class="prow">${esc(w.title)}${sw(!hid[w.id], `data-chg="togglew" data-wid="${w.id}"`)}</label>`).join('')}<button class="btn sm wide" data-act="arrange">Auto-arrange</button>`, el);
  },
  log(el) {
    const a = cur.pid.startsWith('acc:') ? cur.pid.slice(4) : (state.accounts.find(x => x.role === 'spending') || state.accounts[0])?.id;
    openModal(`<h3>Log an entry</h3>${logFormHtml(a)}`, el);
  },
};
/* edit existing entries: every amount can be corrected after the fact */
acts['edit-tx'] = el => {
  const t = state.txns.find(x => x.id === el.dataset.id); if (!t) return;
  openModal(`<h3>Edit entry</h3><form class="form" data-form="edit-tx"><input type="hidden" name="id" value="${t.id}">
    <div class="row2"><label class="f">Amount<input name="amount" type="number" step="0.01" min="0" required value="${t.amount}"></label><label class="f">Date<input name="date" type="date" value="${t.date}"></label></div>
    <label class="f">${t.type === 'move' ? 'From' : 'Account'}<select name="acc">${accOptions(t.acc)}</select></label>
    ${t.type === 'move' ? `<label class="f">To<select name="to">${accOptions(t.to)}</select></label>` : ''}
    ${t.type === 'move' ? `<label class="f">Amount actually received<input name="received" type="number" step="0.01" min="0" value="${(t.amount - (t.feeAmt || 0)).toFixed(2)}"></label>` : ''}
    ${t.type === 'out' ? `<label class="f">Category<select name="cat">${state.categories.map(c => `<option value="${c.id}" ${c.id === t.cat ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}<option value="" ${t.cat ? '' : 'selected'}>Uncategorised</option></select></label>` : ''}
    <label class="f">Note<input name="note" value="${esc(t.note || '')}"></label>
    <div class="btns"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Save</button></div></form>`, el);
};
acts['edit-inc'] = el => {
  const i = state.income.find(x => x.id === el.dataset.id); if (!i) return;
  openModal(`<h3>Edit income</h3><form class="form" data-form="edit-inc"><input type="hidden" name="id" value="${i.id}">
    <div class="row2"><label class="f">Date<input name="date" type="date" value="${i.date}"></label><label class="f">Note<input name="note" value="${esc(i.note || '')}"></label></div>
    <div class="sub" style="margin:4px 0 0">Amount sent to each account (total = income)</div>
    ${i.allocs.map(a => `<label class="f row">${dot(acc(a.accId)?.color)}<span style="flex:1">${esc(acc(a.accId)?.name || '?')}</span><input style="width:130px" name="al_${a.accId}" type="number" step="0.01" min="0" value="${a.amount}"></label>`).join('')}
    <div class="btns"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Save</button></div></form>`, el);
};
function submitEdit(f) {
  const v = Object.fromEntries(new FormData(f));
  if (f.dataset.form === 'edit-tx') {
    const t = state.txns.find(x => x.id === v.id), amount = Math.round(parseFloat(v.amount) * 100) / 100;
    if (!(amount > 0)) return toast('Enter an amount above 0', 'bad');
    Object.assign(t, { amount, date: v.date || t.date, acc: v.acc, note: (v.note || '').trim() });
    if (t.type === 'move') t.to = v.to; if (t.type === 'out') t.cat = v.cat;
    if (t.type !== 'out') {
      const got = parseFloat(v.received), dest = t.type === 'move' ? t.to : t.acc;
      const fee = t.type === 'move' && got >= 0 && got <= amount ? Math.round((amount - got) * 100) / 100 : (t.feeAmt !== undefined ? feeFor(dest, amount) : 0);
      if (fee > 0) t.feeAmt = fee; else delete t.feeAmt;
    }
  } else {
    const i = state.income.find(x => x.id === v.id);
    i.allocs.forEach(a => { a.amount = Math.round((parseFloat(v['al_' + a.accId]) || 0) * 100) / 100; if (a.fee !== undefined) { const f = feeFor(a.accId, a.amount); if (f > 0) a.fee = f; else delete a.fee; } });
    i.amount = Math.round(i.allocs.reduce((s, a) => s + a.amount, 0) * 100) / 100; i.date = v.date || i.date; i.note = v.note || '';
  }
  save(); f.closest('.modal-wrap').close(); refresh(); toast('Saved ✓', 'good');
}
function tickAlloc(incId, accId) {
  const inc = state.income.find(i => i.id === incId), a = inc?.allocs.find(x => x.accId === accId); if (!a) return;
  a.done = !a.done; save(); refresh();
  if (a.done && inc.allocs.every(x => x.done)) toast('All transfers for this income confirmed ✓', 'good');
}
function confirmModal(msg, yes, from) {
  const m = openModal(`<h3>Are you sure?</h3><p>${msg}</p><div class="btns"><button class="btn" data-close>Cancel</button><button class="btn danger" data-yes>Confirm</button></div>`, from);
  $('[data-yes]', m).addEventListener('click', () => { yes(); m.close(); });
}

/* ═════════ EVENT WIRING ═════════ */
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const f = acts[el.dataset.act]; if (f) { if (el.tagName === 'A') e.preventDefault(); f(el, e); }
  if (el.dataset.act === 'arrange') closePop();
});
document.addEventListener('input', e => {
  const f = e.target.closest('form[data-form="income"]'); if (f) $('[data-preview]', f).innerHTML = previewHtml(f);
});
document.addEventListener('submit', e => {
  const f = e.target.closest('form[data-form]'); if (!f) return; e.preventDefault();
  if (f.dataset.form === 'edit-tx' || f.dataset.form === 'edit-inc') return submitEdit(f);
  if (f.dataset.form === 'bill') {
    const d = Object.fromEntries(new FormData(f)), cost = Math.round(parseFloat(d.cost) * 100) / 100;
    if (!(cost > 0) || !d.name.trim()) return toast('Add a name and a cost above 0', 'bad');
    state.bills.push({ id: uid(), name: d.name.trim(), cost, cat: d.cat, acc: d.acc, monthly: !!d.monthly, month: mkey(today()) });
    save(); refresh(); return toast('Added — tick it when it has been paid', 'good');
  }
  if (f.dataset.form === 'calib') {
    const a = acc(f.acc.value), sent = parseFloat(f.sent.value), got = parseFloat(f.got.value);
    if (!(sent > 0) || !(got >= 0) || got > sent) return toast('Enter what you sent and what arrived', 'bad');
    a.feePct = Math.round((sent - got) / sent * 10000) / 100; a.feeFlat = 0;
    save(); refresh(); return toast(`Fee set to ${a.feePct}% — applied to all future money into ${a.name}`, 'good');
  }
  if (f.dataset.form === 'val') {
    const id = f.acc.value, val = Math.round(parseFloat(f.value.value) * 100) / 100, date = f.date.value || today();
    if (!(val >= 0)) return toast('Enter the current value', 'bad');
    const delta = Math.round((val - balanceOn(id, date)) * 100) / 100;
    if (!delta) return toast('That matches the current balance — no change to record');
    state.txns.push({ id: uid(), date, type: 'val', acc: id, value: val, amount: delta, note: '' });
    save(); f.value.value = ''; refresh();
    return toast(`${delta > 0 ? 'Gained' : 'Lost'} ${money(Math.abs(delta))} since the last balance`, delta > 0 ? 'good' : 'bad');
  }
  const v = Object.fromEntries(new FormData(f)), amount = Math.round(parseFloat(v.amount) * 100) / 100;
  if (!(amount > 0)) return toast('Enter an amount above 0', 'bad');
  const modal = f.closest('.modal-wrap');
  if (f.dataset.form === 'income') {
    addIncome({ amount, ruleId: v.rule, date: v.date || today(), note: v.note });
    toast(`${money(amount)} split across ${allocate(amount, rule(v.rule).splits).length} accounts — now tick the transfers off`, 'good');
  } else {
    if (v.type === 'move' && v.acc === v.to) return toast('Pick two different accounts', 'bad');
    const t = { id: uid(), date: v.date || today(), type: v.type, acc: v.acc, to: v.type === 'move' ? v.to : undefined, amount, cat: v.type === 'out' ? v.cat : undefined, note: (v.note || '').trim() };
    if (v.type !== 'out') { // fee charged by the receiving account (e.g. VALR), snapshotted on this entry
      const dest = v.type === 'move' ? v.to : v.acc, got = parseFloat(v.received);
      const fee = v.type === 'move' && got >= 0 && got <= amount ? Math.round((amount - got) * 100) / 100 : feeFor(dest, amount);
      if (fee > 0) t.feeAmt = fee;
    }
    state.txns.push(t);
    toast(t.feeAmt ? `Logged ✓ — ${money(t.feeAmt)} fee taken, ${money(amount - t.feeAmt)} received` : 'Logged ✓', 'good');
  }
  save(); f.amount.value = ''; if (f.note) f.note.value = ''; const pv = $('[data-preview]', f); if (pv) pv.innerHTML = previewHtml(f);
  if (modal) modal.close(); refresh();
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.chg === 'billtick') return toggleBill(t.dataset.id);
  if (t.dataset.chg === 'tick') return tickAlloc(t.dataset.inc, t.dataset.acc);
  if (t.dataset.chg === 'togglew') { const h = (state.hidden[cur.pid] ||= {}); t.checked ? delete h[t.dataset.wid] : h[t.dataset.wid] = true; save(); return route(false); }
  if (t.dataset.chg === 'import') {
    const file = t.files[0]; if (!file) return;
    file.text().then(txt => { try { const s = JSON.parse(txt); if (s.v !== 1) throw 0; localStorage.setItem(KEY, txt); location.reload(); } catch (_) { toast('That file is not a valid backup', 'bad'); } }); return;
  }
  if (t.dataset.ent) setField(t);
});
function setField(t) {
  const ent = t.dataset.ent, f = t.dataset.f.split('.');
  const obj = ent === 'settings' ? state.settings : state[ent].find(x => x.id === t.dataset.id); if (!obj) return;
  let v = t.value; const ty = t.dataset.t;
  if (ty === 'num') v = parseFloat(v) || 0; else if (ty === 'bool') v = t.checked; else if (ty === 'theme') v = t.checked ? 'light' : 'dark';
  if (f[0] === 'goal' && !obj.goal) obj.goal = { target: 0, date: addDays(today(), 365) };
  let o = obj; f.slice(0, -1).forEach(p => o = o[p] ??= {}); o[f.at(-1)] = v;
  if (f[0] === 'goal' && f[1] === 'target' && !(v > 0)) obj.goal = null;
  if (ent === 'bills') { const tx = billTx(obj); if (tx) tx.amount = obj.cost; } // keep an already-paid expense in step with its cost
  save(); applySettings();
  setTimeout(() => { // after focus has moved on, so tabbing between fields keeps working
    (ent === 'accounts' || ent === 'categories' || (ent === 'rules' && f[0] === 'name')) ? refreshAll() : refresh();
    if (ent === 'settings' && f[0] === 'gap') relayout();
  }, 0);
}

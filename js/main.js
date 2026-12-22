'use strict';
let curPid = 'dashboard';

function applySettings() {
  const s = state.settings, r = document.documentElement;
  r.dataset.theme = s.theme; r.style.setProperty('--accent', s.accent);
}

function buildTop(def, pid) {
  $('#top').innerHTML = `<div class="tt"><h1>${def.color ? `<i class="dot lg" style="background:${def.color}"></i>` : ''}${esc(def.title)}</h1><span>${esc(def.sub || '')}</span></div><div class="grow"></div>
    <button class="btn" data-act="widgets" data-pop>▦ Widgets</button><button class="btn" data-act="arrange">⌗ Auto-arrange</button><button class="btn primary" data-act="log">+ Log entry</button>`;
}

function buildNav(pid) {
  const link = (id, label, icon) => `<a class="nav-i ${pid === id ? 'on' : ''}" href="#/${id}"><span class="ic">${icon}</span>${label}</a>`;
  const nav = $('#nav');
  nav.dataset.k = 'nav';
  nav.innerHTML = `<i class="pill"></i>${link('dashboard', 'Dashboard', '◧')}${link('income', 'Income &amp; splits', '⇅')}<div class="nav-label">Accounts <small>drag to sort</small></div>
    <div class="nav-sort" data-sort="accounts">${state.accounts.map(a => `<a class="nav-i srow ${pid === 'acc:' + a.id ? 'on' : ''}" data-id="${a.id}" href="#/acc/${a.id}"><span class="grip" title="Drag to reorder">⋮⋮</span><i class="dot" style="background:${a.color}"></i><span class="nn">${esc(a.name)}</span><small>${money0(balance(a.id))}</small></a>`).join('')}</div>
    <div class="nav-label">App</div>${link('settings', 'Settings', '⚙')}`;
  hydrate(nav);
}

function route(first) {
  const h = location.hash.replace(/^#\//, '') || 'dashboard';
  const pid = h.startsWith('acc/') ? 'acc:' + h.slice(4) : h;
  const def = pageDef(pid);
  if (!def) { location.hash = '#/dashboard'; return; }
  const isNew = first !== false;
  if (isNew) { odoPrev.clear(); $('#main').scrollTop = 0; closePop(); }
  const fk = focusKey();
  curPid = pid; buildTop(def, pid); buildNav(pid); mount(pid, def.widgets, isNew);
  restoreFocus(fk);
}

function focusKey() {
  const a = document.activeElement; if (!a || !a.dataset || !a.dataset.ent) return null;
  return `[data-ent="${a.dataset.ent}"][data-id="${a.dataset.id || ''}"][data-f="${a.dataset.f}"]`.replace('[data-id=""]', ':not([data-id])');
}
function restoreFocus(k) { if (k) { const el = $(k, boardEl()); if (el && el.type !== 'checkbox' && el.type !== 'color') el.focus({ preventScroll: true }); } }

function refresh() {
  const fk = focusKey();
  buildNav(curPid); refreshWidgets(); restoreFocus(fk);
}
function refreshAll() { route(false); }

/* keep the nav's grip from triggering navigation after a drag */
document.addEventListener('click', e => { if (e.target.closest('.grip')) e.preventDefault(); }, true);

let rz = 0;
addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(relayout, 160); });
addEventListener('hashchange', () => route(true));

applySettings();
const added = ensureAuto();
route(true);
if (added.length) setTimeout(() => toast(`Added ${added.map(i => i.ruleName).join(', ')} for this month — tick off the transfers when you’ve moved the money`), 1400);

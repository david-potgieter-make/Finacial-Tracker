'use strict';
/* ═════════ PIN BOARD ═════════
   Every widget is absolutely positioned, can be dragged / resized anywhere,
   and the layout is persisted per page. A minimum gap (settings.gap) is kept
   between widgets: dropping onto another one snaps to the nearest free spot. */
let cur = { pid: null, all: [], defs: [], rects: {} };
const boardEl = () => $('#board');
const isFlow = () => innerWidth < 900 || boardEl().clientWidth < 760; // phones/small screens: widgets stay put in a scrolling column
const GAP = () => Math.max(0, +state.settings.gap || 0);

const overlaps = (a, b, g) => a.x < b.x + b.w + g && a.x + a.w + g > b.x && a.y < b.y + b.h + g && a.y + a.h + g > b.y;

function resolve(r, others, g, W, cost) {
  r = { ...r }; r.w = Math.min(r.w, W); r.x = Math.round(Math.max(0, Math.min(r.x, W - r.w))); r.y = Math.round(Math.max(0, r.y));
  if (!others.some(o => overlaps(r, o, g))) return r;
  const xs = new Set([r.x, 0]), ys = new Set([r.y, 0]);
  for (const o of others) { xs.add(o.x + o.w + g); xs.add(o.x - r.w - g); ys.add(o.y + o.h + g); ys.add(o.y - r.h - g); }
  let best = null, bc = Infinity;
  for (const x of xs) {
    if (x < 0 || x + r.w > W) continue;
    for (const y of ys) {
      if (y < 0) continue;
      const c = { x, y, w: r.w, h: r.h };
      if (others.some(o => overlaps(c, o, g))) continue;
      const k = cost(c); if (k < bc) { bc = k; best = c; }
    }
  }
  return best || { ...r, y: Math.max(0, ...others.map(o => o.y + o.h + g)) };
}

function computeLayout(pid, defs) {
  const W = boardEl().clientWidth, g = GAP(), saved = state.layouts[pid] || (state.layouts[pid] = {}), out = {}, placed = [];
  defs.filter(d => saved[d.id]).sort((a, b) => saved[a.id].y - saved[b.id].y || saved[a.id].x - saved[b.id].x).forEach(d => {
    const s = saved[d.id];
    out[d.id] = resolve(s, placed, g, W, c => (c.x - s.x) ** 2 + (c.y - s.y) ** 2); placed.push(out[d.id]);
  });
  let dirty = false;
  defs.filter(d => !saved[d.id]).forEach(d => {
    out[d.id] = resolve({ x: 0, y: 0, w: d.w, h: d.h }, placed, g, W, c => c.y * 10000 + c.x); placed.push(out[d.id]);
    saved[d.id] = { ...out[d.id] }; dirty = true;
  });
  if (dirty) save();
  return out;
}

function place(el, r) { el.style.left = r.x + 'px'; el.style.top = r.y + 'px'; el.style.width = r.w + 'px'; el.style.height = r.h + 'px'; }
function fitBoard(extra) {
  const b = boardEl(); if (isFlow()) { b.style.height = ''; return; }
  const rs = Object.values(cur.rects).concat(extra ? [extra] : []);
  b.style.height = (Math.max(300, ...rs.map(r => r.y + r.h)) + 80) + 'px';
}

/* ───────── widget frames ───────── */
function frame(d, r, loading, i) {
  const el = document.createElement('article');
  el.className = 'w glass' + (loading ? ' loading first' : ''); el.dataset.wid = d.id; el._def = d;
  el.innerHTML = `<header class="wh"><span class="wt">${esc(d.title)}</span><span class="wc"></span><button class="wx" data-act="hide" data-wid="${d.id}" title="Hide widget" aria-label="Hide widget">×</button></header>
    <div class="wb${d.noscroll ? ' nos' : ''}"></div>${loading ? '<div class="skel"><i style="width:46%"></i><i style="width:82%"></i><i style="width:64%"></i><i style="width:90%"></i><i style="width:38%"></i></div>' : ''}<i class="rz" title="Resize"></i>`;
  if (r) place(el, r);
  return el;
}
function ctxOf(el) {
  const body = $('.wb', el), d = el._def, flow = isFlow();
  return { pid: cur.pid, wid: d.id, def: d, acc: cur.pid.startsWith('acc:') ? cur.pid.slice(4) : null, w: body.clientWidth - 32, h: flow ? d.h - 60 : body.clientHeight - 16, flow };
}
function optsOf(c) {
  const dv = typeof c.def.opts === 'function' ? c.def.opts(c) : (c.def.opts || {});
  return Object.assign({}, dv, state.opts[c.pid + '|' + c.wid]);
}
function renderWidget(el, odoDelay = 0) {
  const c = ctxOf(el), d = el._def;
  try {
    $('.wc', el).innerHTML = d.ctrl ? d.ctrl(c) : '';
    $('.wb', el).innerHTML = d.render(c);
  } catch (err) { console.error('Widget failed:', d.id, err); $('.wb', el).innerHTML = `<div class="empty">This widget hit an error: ${esc(err.message)}</div>`; }
  hydrate(el, odoDelay);
}
function hydrate(root, odoDelay = 0) {
  hydrateOdo(root, odoDelay); glideAll(root); bindCharts(root);
  $$('[data-sort]', root).forEach(c => {
    if (c._sorted) return; c._sorted = true;
    sortable(c, { item: '.srow', handle: '.grip', onSort: ids => acts.sort(c.dataset.sort, ids) });
  });
}

function mount(pid, all, first) {
  const board = boardEl(), flow = isFlow(), hid = state.hidden[pid] || {};
  board.innerHTML = ''; board.classList.toggle('flow', flow);
  const defs = all.filter(d => !hid[d.id]);
  cur = { pid, all, defs, rects: {} };
  const lay = flow ? {} : computeLayout(pid, defs);
  const els = defs.map((d, i) => { const el = frame(d, lay[d.id], first, i); board.append(el); if (lay[d.id]) cur.rects[d.id] = lay[d.id]; return el; });
  fitBoard();
  els.forEach((el, i) => renderWidget(el, first ? 480 + i * 85 : 0));
  if (first) els.forEach((el, i) => {
    setTimeout(() => el.classList.remove('loading'), 320 + i * 85);
    setTimeout(() => { $('.skel', el)?.remove(); }, 1100 + i * 85);
    setTimeout(() => el.classList.remove('first'), 2200 + i * 85);
  });
  if (first) { // origin-aware reveal from where the user clicked
    const b = board.getBoundingClientRect();
    board.animate([{ clipPath: `circle(0px at ${lastPt.x - b.left}px ${lastPt.y - b.top}px)` }, { clipPath: `circle(2600px at ${lastPt.x - b.left}px ${lastPt.y - b.top}px)` }], { duration: 650, easing: 'cubic-bezier(.2,.7,.2,1)' });
  }
}
function refreshWidgets() { $$('.w', boardEl()).forEach(el => { if (!el.classList.contains('lifted')) renderWidget(el); }); }

function arrange() {
  state.layouts[cur.pid] = {}; save();
  const lay = computeLayout(cur.pid, cur.defs);
  $$('.w', boardEl()).forEach(el => { el.classList.add('settle'); place(el, lay[el.dataset.wid]); cur.rects[el.dataset.wid] = lay[el.dataset.wid]; setTimeout(() => { el.classList.remove('settle'); renderWidget(el); }, 420); });
  fitBoard();
}
function relayout() { // window resize: re-resolve against new width (non-destructive)
  if (!cur.pid) return;
  if (isFlow() !== boardEl().classList.contains('flow')) return acts.remount();
  if (isFlow()) return;
  const lay = computeLayout(cur.pid, cur.defs);
  $$('.w', boardEl()).forEach(el => { el.classList.add('settle'); place(el, lay[el.dataset.wid]); cur.rects[el.dataset.wid] = lay[el.dataset.wid]; setTimeout(() => el.classList.remove('settle'), 400); });
  fitBoard();
}

/* ───────── drag & resize ───────── */
(function bindDrag() {
  const board = boardEl();
  let scrollRaf = 0, lastY = 0;
  board.addEventListener('pointerdown', e => {
    if (isFlow() || e.button) return;
    const el = e.target.closest('.w'); if (!el) return;
    const sizing = !!e.target.closest('.rz');
    if (!sizing && !(e.target.closest('.wh') && !e.target.closest('button,input,select,.tabs,a'))) return;
    e.preventDefault();
    const id = el.dataset.wid, orig = { ...cur.rects[id] }, br = board.getBoundingClientRect();
    const gx = e.clientX - br.left - orig.x, gy = e.clientY - br.top - orig.y, sx = e.clientX, sy = e.clientY;
    const others = () => Object.entries(cur.rects).filter(([k]) => k !== id).map(([, r]) => r);
    const d = el._def, g = GAP(), W = board.clientWidth;
    let began = false, target = orig, ghost = null, lastValid = { ...orig };
    const main = $('#main');

    const autoscroll = () => {
      if (!began) return;
      const edge = 70, v = lastY > innerHeight - edge ? 14 : lastY < edge + 60 ? -14 : 0;
      if (v) { main.scrollTop += v; move({ clientX: lastX, clientY: lastY }); }
      scrollRaf = requestAnimationFrame(autoscroll);
    };
    let lastX = sx;
    const move = ev => {
      lastX = ev.clientX; lastY = ev.clientY;
      if (!began) {
        if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 4) return;
        began = true; el.classList.add('lifted'); document.body.classList.add('dragging');
        ghost = document.createElement('div'); ghost.className = 'ghost'; place(ghost, orig); board.insertBefore(ghost, board.firstChild);
        scrollRaf = requestAnimationFrame(autoscroll);
      }
      const b = board.getBoundingClientRect();
      if (!sizing) {
        const want = { x: ev.clientX - b.left - gx, y: ev.clientY - b.top - gy, w: orig.w, h: orig.h };
        const free = { x: Math.max(0, Math.min(W - orig.w, want.x)), y: Math.max(0, want.y) };
        el.style.left = free.x + 'px'; el.style.top = free.y + 'px';
        target = resolve(want, others(), g, W, c => (c.x - want.x) ** 2 + (c.y - want.y) ** 2);
        place(ghost, target); fitBoard({ ...orig, ...free });
      } else {
        const nw = Math.max(d.minW || 240, Math.min(W - orig.x, orig.w + (ev.clientX - sx))), nh = Math.max(d.minH || 150, orig.h + (ev.clientY - sy) + (0));
        const ok = (w, h) => !others().some(o => overlaps({ x: orig.x, y: orig.y, w, h }, o, g));
        const tryS = [[nw, nh], [nw, lastValid.h], [lastValid.w, nh]].find(([w, h]) => ok(w, h));
        if (tryS) lastValid = { ...orig, w: tryS[0], h: tryS[1] };
        place(el, lastValid); target = lastValid; place(ghost, lastValid); fitBoard(lastValid);
      }
    };
    const up = () => {
      removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
      cancelAnimationFrame(scrollRaf);
      if (!began) return;
      el.classList.add('settle'); el.classList.remove('lifted'); place(el, target); ghost.remove();
      cur.rects[id] = { ...target }; (state.layouts[cur.pid] ||= {})[id] = { ...target }; save(); fitBoard();
      document.body.classList.remove('dragging');
      setTimeout(() => { el.classList.remove('settle'); if (sizing) renderWidget(el); }, 360);
    };
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  });
})();

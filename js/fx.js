'use strict';
/* ───────── ODOMETER ───────── */
const odoPrev = new Map();
const odo = (key, val, cls = '') => `<span class="odo ${cls}" data-odo="${esc(key)}" data-v="${val}"></span>`;
function hydrateOdo(root, delay = 0) {
  $$('.odo', root).forEach(el => {
    const key = el.dataset.odo, v = +el.dataset.v;
    const prev = odoPrev.has(key) ? odoPrev.get(key) : 0;
    odoPrev.set(key, v);
    const t = money(v), p = money(prev);
    const pd = p.split('').reverse(); // from the right
    const cols = [];
    t.split('').reverse().forEach((ch, i) => {
      if (/\d/.test(ch)) {
        const from = /\d/.test(pd[i] || '') ? +pd[i] : 0;
        cols.push(`<span class="od"><span class="strip" data-to="${ch}" data-i="${i}" style="transform:translateY(${-from * 1.15}em)">${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => `<i>${d}</i>`).join('')}</span></span>`);
      } else cols.push(`<span class="oc">${esc(ch)}</span>`);
    });
    el.innerHTML = cols.reverse().join('');
    el.setAttribute('aria-label', t);
    const go = () => $$('.strip', el).forEach(s => {
      s.style.transitionDelay = (+s.dataset.i * 55) + 'ms';
      s.style.transform = `translateY(${-s.dataset.to * 1.15}em)`;
    });
    if (delay) setTimeout(go, delay); else requestAnimationFrame(() => requestAnimationFrame(go));
  });
}

/* ───────── PILL GLIDE (tabs, nav) ───────── */
const pillPos = {};
function glide(c) {
  const pill = $(':scope > .pill', c), on = $('.on', c);
  if (!pill) return;
  const k = c.dataset.k || '_', prev = pillPos[k];
  const t = on ? { x: on.offsetLeft, y: on.offsetTop, w: on.offsetWidth, h: on.offsetHeight, o: 1 } : { x: 0, y: 0, w: 0, h: 0, o: 0 };
  const set = p => { pill.style.transform = `translate(${p.x}px,${p.y}px)`; pill.style.width = p.w + 'px'; pill.style.height = p.h + 'px'; pill.style.opacity = p.o; };
  pill.style.transition = 'none';
  set(prev || t);
  void pill.offsetWidth;
  pill.style.transition = '';
  if (prev) set(t); // animates from last position
  pillPos[k] = t;
}
const glideAll = root => { if (root.matches && root.matches('.tabs,.nav')) glide(root); $$('.tabs, .nav', root).forEach(glide); };

/* ───────── TOAST ───────── */
function toast(msg, kind = '') {
  const t = document.createElement('div'); t.className = 'toast ' + kind; t.textContent = msg;
  $('#toasts').append(t);
  requestAnimationFrame(() => t.classList.add('in'));
  setTimeout(() => { t.classList.remove('in'); setTimeout(() => t.remove(), 400); }, 3200);
}

/* ───────── ORIGIN-AWARE MODAL / POPOVER ───────── */
let lastPt = { x: innerWidth / 2, y: innerHeight / 2 };
addEventListener('pointerdown', e => lastPt = { x: e.clientX, y: e.clientY }, true);

function originOf(from, box, wrap) {
  let cx = lastPt.x, cy = lastPt.y;
  if (from && from.getBoundingClientRect) { const r = from.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; }
  const wr = wrap.getBoundingClientRect();
  return `${cx - wr.left - box.offsetLeft}px ${cy - wr.top - box.offsetTop}px`;
}
function openModal(html, from, onOpen) {
  const wrap = document.createElement('div'); wrap.className = 'modal-wrap';
  wrap.innerHTML = `<div class="scrim"></div><div class="modal glass">${html}</div>`;
  $('#layer').append(wrap);
  const box = $('.modal', wrap);
  box.style.transformOrigin = originOf(from, box, wrap);
  const close = () => { wrap.classList.remove('in'); setTimeout(() => wrap.remove(), 320); };
  wrap.close = close;
  $('.scrim', wrap).addEventListener('click', close);
  wrap.addEventListener('click', e => { if (e.target.closest('[data-close]')) close(); });
  requestAnimationFrame(() => { wrap.classList.add('in'); hydrate(wrap); const f = $('input:not([type=hidden]):not([type=checkbox]),select', wrap); if (f) f.focus({ preventScroll: true }); });
  if (onOpen) onOpen(wrap);
  return wrap;
}
const closeModals = () => $$('.modal-wrap').forEach(m => m.close && m.close());

let popEl = null;
function closePop() { if (!popEl) return; const p = popEl; popEl = null; p.classList.remove('in'); setTimeout(() => p.remove(), 220); }
function openPop(html, anchor) {
  closePop();
  const p = document.createElement('div'); p.className = 'pop glass'; p.innerHTML = html;
  $('#layer').append(p); popEl = p;
  const r = anchor.getBoundingClientRect(), pw = p.offsetWidth;
  const left = Math.max(10, Math.min(innerWidth - pw - 10, r.right - pw)), top = r.bottom + 8;
  p.style.left = left + 'px'; p.style.top = top + 'px';
  p.style.transformOrigin = `${r.left + r.width / 2 - left}px -8px`;
  requestAnimationFrame(() => { p.classList.add('in'); hydrate(p); });
  return p;
}
addEventListener('pointerdown', e => { if (popEl && !popEl.contains(e.target) && !e.target.closest('[data-pop]')) closePop(); });
addEventListener('keydown', e => { if (e.key === 'Escape') { closePop(); closeModals(); } });

/* ───────── CHART TOOLTIP ───────── */
const tip = {
  show(html, x, y) { const t = $('#tip'); t.innerHTML = html; t.classList.add('on'); const w = t.offsetWidth; t.style.left = Math.min(innerWidth - w - 8, x + 14) + 'px'; t.style.top = Math.max(8, y - t.offsetHeight - 10) + 'px'; },
  hide() { $('#tip').classList.remove('on'); },
};

/* ───────── DRAGLIFT SORTABLE ───────── */
function sortable(container, { item, handle, onSort }) {
  container.addEventListener('pointerdown', e => {
    const h = e.target.closest(handle); if (!h || e.button) return;
    const it = h.closest(item); if (!it || it.parentElement !== container) return;
    const items = [...container.children].filter(c => c.matches(item));
    if (items.length < 2) return;
    e.preventDefault();
    const rects = items.map(i => i.getBoundingClientRect());
    const from = items.indexOf(it), startY = e.clientY, gap = Math.max(0, rects[1].top - rects[0].bottom);
    const centers = rects.map(r => r.top + r.height / 2);
    let order = items.map((_, i) => i), dy = 0, to = from, began = false;
    const shifts = ord => { const s = []; let y = rects[0].top; ord.forEach(i => { s[i] = y - rects[i].top; y += rects[i].height + gap; }); return s; };
    const begin = () => {
      began = true; it.classList.add('lifted'); document.body.classList.add('dragging');
      items.forEach(i => { if (i !== it) i.style.transition = 'transform .24s cubic-bezier(.2,.8,.2,1)'; });
    };
    const move = ev => {
      dy = ev.clientY - startY;
      if (!began) { if (Math.abs(dy) < 4) return; begin(); }
      const mid = centers[from] + dy;
      to = items.reduce((n, _, j) => n + (j !== from && centers[j] < mid ? 1 : 0), 0);
      order = items.map((_, i) => i).filter(i => i !== from); order.splice(to, 0, from);
      const s = shifts(order);
      items.forEach((i, idx) => { if (idx !== from) i.style.transform = `translateY(${s[idx]}px)`; });
      it.style.transform = `translateY(${dy}px) scale(1.035)`;
    };
    const up = () => {
      removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
      if (!began) return;
      const s = shifts(order);
      it.style.transition = 'transform .26s cubic-bezier(.2,.9,.3,1.2), box-shadow .26s';
      it.style.transform = `translateY(${s[from]}px) scale(1)`; it.classList.remove('lifted');
      setTimeout(() => {
        document.body.classList.remove('dragging');
        items.forEach(i => { i.style.transition = i.style.transform = ''; });
        if (to !== from) onSort(order.map(i => items[i].dataset.id));
      }, 270);
    };
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  });
}

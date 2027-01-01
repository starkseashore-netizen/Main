// The reading screen. One "camera" per page places it on screen; page view points it
// at the whole page, panel view points it at one panel after another.
import * as db from './db.js';
import { detect, isCover, order } from './panels.js';
import { shrink, loadImage } from './import.js';
import { edit } from './editor.js';

const $ = id => document.getElementById(id), root = $('reader'), stage = $('stage');
const GAP = 28;
let issue, settings, hooks, mode, n, p, W, H, free, slots = new Map(), lock, session = 0;
// n: page on screen (issue.count = the end card). p: 'first', 'last', or a position in steps().

export async function open(it, s, h) {
  session++; issue = it; settings = s; hooks = h; slots = new Map(); stage.replaceChildren();
  mode = it.mode || (s.panel ? 'panel' : 'page');
  n = it.finished ? 0 : Math.min(it.page || 0, it.count - 1); p = it.finished ? 'first' : it.panel || 'first'; free = false;
  $('name').textContent = h.label(it);
  $('prev').setAttribute('aria-label', it.rtl ? 'Next' : 'Previous'); $('next').setAttribute('aria-label', it.rtl ? 'Previous' : 'Next');
  root.hidden = false; root.classList.remove('quiet');
  if (!s.hinted) { $('hint').hidden = false; s.hinted = true; h.saveSettings(); }
  buildStrip(); measure(); show(false); keepAwake();
}

export async function close() {
  if (root.hidden) return;
  session++;
  await save();
  for (const x of slots.values()) drop(x);
  slots.clear(); clearStrip(); root.hidden = true; lock?.release().catch(() => {}); lock = null;
}

// ---- pages on the stage -------------------------------------------------

function measure() { W = stage.clientWidth; H = stage.clientHeight; }

function slot(i) {
  if (slots.has(i)) return slots.get(i);
  const s = { i, el: document.createElement('div') }; s.el.className = 'slot';
  if (i === issue.count) s.el.append(hooks.endCard(issue));
  else load(s);
  slots.set(i, s); stage.append(s.el);
  return s;
}

async function load(s) {
  const mine = session, fail = () => { s.broken = true; s.panels = []; const m = document.createElement('div'); m.className = 'msg'; m.textContent = `Page ${s.i + 1} can't be shown.`; s.el.replaceChildren(m); };
  try {
    const blob = await db.get('pages', [issue.id, s.i]);
    if (mine !== session || s.gone) return;
    if (!blob) return fail();
    s.url = URL.createObjectURL(blob);
    const sheet = s.sheet = document.createElement('div'), back = s.back = new Image(), img = s.img = new Image();
    sheet.className = 'sheet'; back.src = img.src = s.url; back.alt = ''; img.alt = `Page ${s.i + 1}`;
    await Promise.all([img.decode(), back.decode()]);
    if (mine !== session || s.gone) return;
    s.w = img.naturalWidth; s.h = img.naturalHeight;
    sheet.style.width = s.w + 'px'; sheet.style.height = s.h + 'px';
    sheet.append(back, img); s.el.append(sheet);
    home(s);
    await findPanels(s);
  } catch (e) { if (mine === session && !s.gone) { console.error(e); fail(); } }
}

async function findPanels(s) {
  const key = [issue.id, s.i], mine = session;
  let rec = await db.get('panels', key);
  if (!rec) { rec = { list: await detect(s.img), edited: false }; if (s.i === 0 && isCover(rec.list)) rec.list = []; if (mine !== session) return; db.put('panels', rec, key).catch(() => {}); }
  if (mine !== session || s.gone) return;
  s.panels = rec.edited ? rec.list : order(rec.list, issue.rtl);
  if (s.i === n && !free && !drag) { settle(true); label(); } else if (s.i !== n) home(s);
}

const drop = s => { s.gone = true; s.el.remove(); if (s.url) URL.revokeObjectURL(s.url); };

// What panel view stops at on this page. null means the whole page.
function steps(s) {
  if (!s?.panels?.length) return [null];
  return settings.whole && s.panels.length > 1 ? [null, ...s.panels] : s.panels;
}
function target(s) {
  if (mode === 'page') return null;
  const all = steps(s), at = s.i < n ? 'last' : s.i > n ? 'first' : p;
  return all[at === 'first' ? 0 : at === 'last' ? all.length - 1 : Math.min(at, all.length - 1)];
}

// ---- camera -------------------------------------------------------------

const whole = s => Math.min(W / s.w, H / s.h);
function aim(s, r, pad = 0) {
  const q = r ? { x: r.x * s.w, y: r.y * s.h, w: r.w * s.w, h: r.h * s.h } : { x: 0, y: 0, w: s.w, h: s.h };
  const k = Math.min((W - pad * 2) / q.w, (H - pad * 2) / q.h, r ? whole(s) * 4.5 : Infinity);
  return { k, x: W / 2 - (q.x + q.w / 2) * k, y: H / 2 - (q.y + q.h / 2) * k };
}
function place(s, c) { s.cam = c; s.sheet.style.transform = `translate(${c.x}px,${c.y}px) scale(${c.k})`; }
function spotlight(s, r) {
  s.img.style.clipPath = r ? `inset(${r.y * 100}% ${(1 - r.x - r.w) * 100}% ${(1 - r.y - r.h) * 100}% ${r.x * 100}%)` : 'inset(0% 0% 0% 0%)';
  s.back.style.opacity = r ? (settings.hide ? 0 : .22) : 1;
}
function home(s) { if (!s.w) return; const r = target(s); place(s, aim(s, r, r ? 8 : 0)); spotlight(s, r); }

function arrange(dx = 0) { const d = issue.rtl ? -1 : 1; for (const s of slots.values()) s.el.style.transform = `translateX(${(s.i - n) * d * (W + GAP) + dx}px)`; }
function settle(animate) { stage.classList.toggle('anim', animate); free = false; for (const s of slots.values()) home(s); arrange(); }

function show(animate) {
  const fresh = !slots.has(n);
  for (const i of [n, n + 1, n - 1]) if (i >= 0 && i <= issue.count) slot(i);
  settle(animate && !fresh);
  for (const [i, s] of slots) if (Math.abs(i - n) > 1) { slots.delete(i); drop(s); }
  label();
}

function label() {
  const s = slots.get(n), all = steps(s), end = n === issue.count;
  if (mode === 'panel' && s?.panels) p = p === 'first' ? 0 : p === 'last' ? all.length - 1 : Math.min(p, all.length - 1);
  const on = mode === 'panel' && all.length > 1 && typeof p === 'number', sub = on && (all[p] ? `Panel ${p + (all[0] ? 1 : 0)} of ${s.panels.length}` : 'Whole page');
  $('where').replaceChildren(end ? 'The end' : `${n + 1} of ${issue.count}`, ...(sub ? [Object.assign(document.createElement('small'), { textContent: sub })] : []));
  map(s, on ? all[p] : null); markStrip();
  $('by-page').setAttribute('aria-pressed', mode === 'page'); $('by-panel').setAttribute('aria-pressed', mode === 'panel');
  $('fix').disabled = end || !s?.w;
}

// The two view buttons are small maps of this very page, with the panel on screen filled in.
function map(s, on) {
  const draw = (id, list) => { const g = $(id).querySelector('svg'); g.replaceChildren(...list.map(([r, hot]) => { const e = document.createElementNS('http://www.w3.org/2000/svg', 'rect'); for (const [k, v] of Object.entries({ x: r.x * 40, y: r.y * 60, width: r.w * 40, height: r.h * 60 })) e.setAttribute(k, v); if (hot) e.setAttribute('class', 'on'); return e; })); };
  const full = { x: 0, y: 0, w: 1, h: 1 }, panels = s?.panels?.length ? s.panels : [full];
  draw('by-page', [[full, mode === 'page']]); draw('by-panel', panels.map(r => [r, mode === 'panel' && (r === on || panels.length === 1)]));
}

// ---- the strip of pages -------------------------------------------------

let thumbs = [], watch, urls = [], queue = Promise.resolve(), marked = -1;
function buildStrip() {
  clearStrip(); const mine = session, strip = $('strip'), id = issue.id; strip.dir = issue.rtl ? 'rtl' : 'ltr';
  watch = new IntersectionObserver(list => { for (const e of list) if (e.isIntersecting) { watch.unobserve(e.target); const b = e.target; queue = queue.then(() => mine === session && !root.classList.contains('quiet') ? thumb(id, b) : mine === session && watch.observe(b)).catch(console.error); } }, { root: strip, rootMargin: '0px 160px' });
  thumbs = Array.from({ length: issue.count }, (_, i) => { const b = document.createElement('button'); b.textContent = i + 1; b.dataset.i = i; b.setAttribute('aria-label', `Page ${i + 1}`); b.onclick = () => { $('hint').hidden = true; go(i); }; return b; });
  strip.replaceChildren(...thumbs); marked = -1; thumbs.forEach(b => watch.observe(b));
}
// Made once per page and kept, so the strip is instant the next time.
async function thumb(id, b) {
  const i = Number(b.dataset.i), key = [id, 't' + i]; let t = await db.get('art', key);
  if (!t) { const page = await db.get('pages', [id, i]), img = page && await loadImage(page).catch(() => null); if (!img) return; t = await shrink(img, { x: 0, y: 0, w: img.naturalWidth, h: img.naturalHeight }, 130); await db.put('art', t, key); }
  const img = new Image(), u = URL.createObjectURL(t); urls.push(u); img.alt = ''; img.src = u; b.append(img);
}
function clearStrip() { watch?.disconnect(); urls.forEach(u => URL.revokeObjectURL(u)); urls = []; thumbs = []; $('strip').replaceChildren(); }
function markStrip() {
  const i = Math.min(n, issue.count - 1), b = thumbs[i]; if (!b || b.hasAttribute('aria-current')) return;
  thumbs[marked]?.removeAttribute('aria-current'); b.setAttribute('aria-current', 'page'); marked = i;
  const strip = $('strip'); strip.scrollTo({ left: b.offsetLeft + 26 - strip.clientWidth / 2, behavior: root.classList.contains('quiet') || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

// ---- moving -------------------------------------------------------------

export function step(d) {
  $('hint').hidden = true;
  if (mode === 'panel' && n < issue.count) {
    const last = steps(slots.get(n)).length - 1, at = p === 'first' ? 0 : p === 'last' ? last : p;
    if (at + d >= 0 && at + d <= last) { p = at + d; settle(true); label(); return save(); }
  }
  go(n + d, d > 0 ? 'first' : 'last');
}
function go(to, at = 'first') {
  if (to < 0 || to > issue.count) return settle(true);
  n = to; p = at; show(true); save();
  if (n === issue.count) quiet(true);   // the end card has its own buttons
}
let saving = Promise.resolve();
function save() {
  const s = slots.get(n), onLast = n === issue.count - 1 && (mode === 'page' || (s?.panels && p === steps(s).length - 1));
  const f = { page: Math.min(n, issue.count - 1), panel: typeof p === 'number' && n < issue.count ? p : 0, mode, lastRead: Date.now(), finished: n === issue.count || onLast };
  Object.assign(issue, f);
  const id = issue.id;
  return saving = saving.then(() => db.patchIssue(id, f)).catch(console.error);
}
function setMode(m) {
  if (m === mode) return;
  // Panel view starts at the page's first panel.
  mode = m; p = 'first'; settle(true); label(); save();
}
const quiet = on => { root.classList.toggle('quiet', on); if (!on) for (const b of thumbs) if (!b.firstElementChild) { watch.unobserve(b); watch.observe(b); } };

// ---- touch --------------------------------------------------------------

const fingers = new Map(); let drag = null, pinch = null, lastTap = null, tapTimer;
const spot = e => ({ x: e.clientX, y: e.clientY, t: performance.now() });

stage.addEventListener('pointerdown', e => {
  if (e.target.closest('button') || e.button > 0) return;
  try { stage.setPointerCapture(e.pointerId); } catch { /* the finger already left */ }
  fingers.set(e.pointerId, spot(e));
  const s = slots.get(n); stage.classList.remove('anim');
  if (fingers.size === 1) drag = { from: spot(e), last: spot(e), vx: 0, cam: s?.cam && { ...s.cam }, moved: false };
  else if (fingers.size === 2 && s?.cam) {
    const [a, b] = [...fingers.values()]; arrange();
    pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, cam: { ...s.cam } };
    drag = null; free = true; spotlight(s, null);
  }
});

stage.addEventListener('pointermove', e => {
  if (!fingers.has(e.pointerId)) return;
  fingers.set(e.pointerId, spot(e));
  const s = slots.get(n);
  if (pinch && fingers.size >= 2) {
    const [a, b] = [...fingers.values()], c = pinch.cam, mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    const k = Math.max(whole(s) * .8, Math.min(whole(s) * 8, c.k * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d)), q = k / c.k;
    place(s, { k, x: mx - (pinch.x - c.x) * q, y: my - (pinch.y - c.y) * q });
  } else if (drag) {
    const now = spot(e), dx = now.x - drag.from.x, dy = now.y - drag.from.y;
    if (!drag.moved && Math.hypot(dx, dy) < 9) return;
    drag.moved = true;
    drag.vx = .6 * drag.vx + .4 * (now.x - drag.last.x) / Math.max(1, now.t - drag.last.t); drag.last = now;
    if (free) place(s, clamp(s, { k: drag.cam.k, x: drag.cam.x + dx, y: drag.cam.y + dy }));
    else if (mode === 'page') { const edge = (n === 0 && dx * (issue.rtl ? -1 : 1) > 0) || n === issue.count && dx * (issue.rtl ? -1 : 1) < 0; arrange(edge ? dx * .25 : dx); }
    else arrange(dx * .3);
  }
});

function lift(e) {
  if (!fingers.delete(e.pointerId)) return;
  const s = slots.get(n);
  if (pinch) {
    if (fingers.size >= 2) return;
    pinch = null;
    if (s.cam.k <= whole(s) * 1.03) settle(true);
    else { stage.classList.add('anim'); place(s, clamp(s, s.cam)); }
    // The finger still down carries on as a drag.
    const [f] = fingers.values(); drag = f && free ? { from: f, last: f, vx: 0, cam: { ...s.cam }, moved: true } : null;
    return;
  }
  if (!drag) return;
  const d = drag, dx = e.clientX - d.from.x, dy = e.clientY - d.from.y; drag = null;
  if (e.type === 'pointercancel') { if (!free) settle(true); return; }
  if (!d.moved) return performance.now() - d.from.t < 500 ? tap(e.clientX, e.clientY) : undefined;
  if (free) return;
  const fast = Math.abs(d.vx) > .35 && Math.sign(d.vx) === Math.sign(dx), far = Math.abs(dx) > W * (mode === 'page' ? .22 : .14);
  if ((fast || far) && Math.abs(dx) > Math.abs(dy) * .8) step((dx < 0 ? 1 : -1) * (issue.rtl ? -1 : 1)); else settle(true);
}
stage.addEventListener('pointerup', lift); stage.addEventListener('pointercancel', lift);

function clamp(s, c) {
  const fit = (v, size, view) => size <= view ? (view - size) / 2 : Math.min(0, Math.max(view - size, v));
  return { k: c.k, x: fit(c.x, s.w * c.k, W), y: fit(c.y, s.h * c.k, H) };
}

function tap(x, y) {
  $('hint').hidden = true;
  const side = x < W * .28 ? -1 : x > W * .72 ? 1 : 0, now = performance.now();
  if (side && !free) { quiet(true); return step(side * (issue.rtl ? -1 : 1)); }
  if (lastTap && now - lastTap.t < 300 && Math.hypot(x - lastTap.x, y - lastTap.y) < 40) { clearTimeout(tapTimer); lastTap = null; return zoom(x, y); }
  lastTap = { t: now, x, y }; tapTimer = setTimeout(() => quiet(!root.classList.contains('quiet')), 300);
}

// Double tap: in on the panel under the finger, or back out.
function zoom(x, y) {
  const s = slots.get(n);
  if (!s?.cam) return;
  if (free) return settle(true);
  const c = s.cam, px = (x - c.x) / c.k / s.w, py = (y - c.y) / c.k / s.h;
  const hit = mode === 'page' && s.panels?.find(r => px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h);
  const near = hit && aim(s, hit, 8);
  stage.classList.add('anim'); free = true; spotlight(s, null);
  if (near && near.k > c.k * 1.25) return place(s, near);
  const q = mode === 'page' ? 2.3 : 1.8;
  place(s, clamp(s, { k: c.k * q, x: x - (x - c.x) * q, y: y - (y - c.y) * q }));
}

stage.addEventListener('wheel', e => {
  const s = slots.get(n); if (!s?.cam) return; e.preventDefault();
  if (e.ctrlKey) {
    const c = s.cam, k = Math.max(whole(s), Math.min(whole(s) * 8, c.k * Math.exp(-e.deltaY * .01))), q = k / c.k;
    stage.classList.remove('anim'); if (!free) spotlight(s, null); free = true;
    place(s, clamp(s, { k, x: e.clientX - (e.clientX - c.x) * q, y: e.clientY - (e.clientY - c.y) * q }));
  } else if (free) { stage.classList.remove('anim'); place(s, clamp(s, { k: s.cam.k, x: s.cam.x - e.deltaX, y: s.cam.y - e.deltaY })); }
}, { passive: false });

// ---- buttons and keys ---------------------------------------------------

const turn = d => () => step(d * (issue.rtl ? -1 : 1));
$('prev').onclick = turn(-1); $('next').onclick = turn(1);
$('by-page').onclick = () => setMode('page'); $('by-panel').onclick = () => setMode('panel');
$('fix').onclick = async () => {
  const s = slots.get(n); if (!s?.w) return;
  const mine = session, list = await edit(s.url, s.w / s.h, s.panels || [], async () => order(await detect(s.img), issue.rtl));
  if (!list || mine !== session) return;
  await db.put('panels', { list, edited: true }, [issue.id, s.i]);
  s.panels = list; p = 'first'; settle(true); label();
};
addEventListener('keydown', e => {
  if (root.hidden || !$('editor').hidden || e.altKey || e.ctrlKey || e.metaKey) return;
  const d = issue.rtl ? -1 : 1, act = { ArrowRight: () => step(d), ArrowLeft: () => step(-d), ArrowDown: () => step(1), ArrowUp: () => step(-1), PageDown: () => step(1), PageUp: () => step(-1), Escape: () => free ? settle(true) : hooks.exit(), p: () => setMode(mode === 'page' ? 'panel' : 'page') }[e.key]
    || (e.key === ' ' && e.target.tagName !== 'BUTTON' && (() => step(e.shiftKey ? -1 : 1)));
  if (act) { e.preventDefault(); act(); }
});
new ResizeObserver(() => { if (root.hidden) return; measure(); settle(false); }).observe(stage);

async function keepAwake() { try { lock = await navigator.wakeLock?.request('screen'); } catch { /* not allowed right now */ } }
document.addEventListener('visibilitychange', () => { if (!root.hidden && document.visibilityState === 'visible') keepAwake(); });

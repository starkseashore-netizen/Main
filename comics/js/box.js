// The long box: covers standing one behind another. Pull one toward you to see the next.
import { css } from './tint.js';
const $ = id => document.getElementById(id), stack = $('stack'), spines = $('spines');
const BEHIND = 7, still = matchMedia('(prefers-reduced-motion: reduce)');

let list = [], pos = 0, aim = 0, speed = 0, frame = 0, front = -1, made = new Map(), hooks = {}, newest = null;

export function setup(h) { hooks = h; }
export const current = () => list[Math.round(pos)];

// items: [{ id, group, tint, ribbon, stamp, label }], group being the divider it stands behind
export function fill(items, id, dropped) {
  for (const e of made.values()) e.el.remove();
  made.clear(); list = items; newest = dropped; front = -1; speed = 0;
  const at = list.findIndex(i => i.id === id);
  pos = aim = at < 0 ? Math.max(0, Math.min(Math.round(pos), list.length - 1)) : at;
  size(); draw();
}
export function go(i, soft = true) {
  aim = Math.max(0, Math.min(list.length - 1, i));
  if (!soft || still.matches) { pos = aim; draw(); } else run();
}
// Opening flourish: start a few comics deep and riffle to the front one.
export function riffle() { if (still.matches || list.length < 3) return; const to = aim; pos = to + Math.min(5, list.length - 1 - to) || to - Math.min(3, to); aim = to; run(); }

function size() {
  const w = stack.clientWidth, h = stack.clientHeight;
  if (w) stack.style.setProperty('--cw', Math.round(Math.min(w * .78, (h - (h > 300 ? 112 : 46)) / 1.5 + 20, 460)) + 'px');
}

function make(i) {
  const it = list[i], first = !i || list[i - 1].group !== it.group, el = document.createElement('div'); el.className = 'comic';
  if (first) {   // a divider card stands in front of each series, its tab showing above
    const c = document.createElement('div'), t = document.createElement('span'), n = [...new Set(list.slice(0, i + 1).map(x => x.group))].length - 1, l = [4, 24, 44][n % 3];
    c.className = 'card'; c.style.setProperty('--tl', l + '%'); c.style.setProperty('--tr', l + 50 + '%'); t.textContent = it.group; c.append(t); el.append(c);
  }
  const b = document.createElement('button'), box = document.createElement('div'), img = new Image(), shade = document.createElement('div');
  box.className = 'in'; img.alt = ''; hooks.cover(it.id).then(u => { img.src = u; }); shade.className = 'shade'; box.append(img);
  if (it.ribbon) { const r = document.createElement('i'); r.className = 'ribbon'; box.append(r); }
  if (it.stamp) { const s = document.createElement('span'); s.className = 'stamp'; s.textContent = 'Read'; box.append(s); }
  b.append(box, shade); b.onclick = e => { if (e.detail && moved) return; Math.round(pos) === i ? hooks.open(it.id) : go(i); };
  el.append(b); stack.append(el);
  if (it.id === newest) { b.classList.add('dropin'); newest = null; }
  return { el, b, shade };
}

function draw() {
  const now = Math.round(pos), lo = Math.max(0, Math.floor(pos - .99)), hi = Math.min(list.length - 1, Math.ceil(pos) + BEHIND);
  for (const [i, e] of made) if (i < lo || i > hi) { e.el.remove(); made.delete(i); }
  const h = stack.clientHeight, lift = Math.min(23, h * .045) + (stack.firstElementChild?.offsetHeight || h * .8) * .04;
  for (let i = lo; i <= hi; i++) {
    let e = made.get(i); if (!e) made.set(i, e = make(i));
    const d = i - pos, s = e.el.style;
    s.zIndex = 500 - i;
    if (d >= 0) { // standing behind: higher, smaller, darker
      s.transform = `translateY(${-lift * d * (1 - d * .03)}px) scale(${1 - d * .04})`; e.shade.style.opacity = Math.min(.55, d * .13); s.opacity = d > BEHIND - 1 ? Math.max(0, BEHIND - d) : 1;
    } else {      // tipping toward you and down into the front of the box
      const t = -d; s.transform = `translateY(${t * t * 90}px) rotateX(${-84 * t}deg)`; e.shade.style.opacity = t * .3; s.opacity = 1;
    }
    const top = i === now; e.b.tabIndex = top ? 0 : -1; top ? e.b.removeAttribute('aria-hidden') : e.b.setAttribute('aria-hidden', 'true'); if (top) e.b.setAttribute('aria-label', `Read ${list[i].label}`);
  }
  if (now !== front && list[now]) { front = now; hooks.change(list[now].id); spines.setAttribute('aria-valuemin', 1); spines.setAttribute('aria-valuemax', list.length); spines.setAttribute('aria-valuenow', now + 1); spines.setAttribute('aria-valuetext', list[now].label); }
  top();
}

// Critically damped spring, so a hard flick runs through several and settles without wobble.
function run() {
  if (frame) return; let last = performance.now();
  const tick = now => {
    const dt = Math.min(.032, (now - last) / 1000); last = now; const k = 130;
    speed += (k * (aim - pos) - 2 * Math.sqrt(k) * speed) * dt; pos += speed * dt;
    if (Math.abs(aim - pos) < .002 && Math.abs(speed) < .02) { pos = aim; speed = 0; frame = 0; draw(); return; }
    pos = Math.max(-.12, Math.min(list.length - .88, pos)); draw(); frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
}

// The box from above: one sliver per comic in its cover's colour, dividers standing taller.
function top() {
  const w = spines.clientWidth, h = spines.clientHeight, r = Math.min(3, devicePixelRatio || 1); if (!w || !list.length) return;
  if (spines.width !== Math.round(w * r)) { spines.width = Math.round(w * r); spines.height = Math.round(h * r); }
  const x = spines.getContext('2d'); x.setTransform(r, 0, 0, r, 0, 0); x.clearRect(0, 0, w, h);
  const { step, x0 } = lane(w), thick = Math.max(1, Math.min(16, step * .62));
  for (let i = 0; i < list.length; i++) {
    const near = Math.max(0, 1 - Math.abs(i - pos) / Math.max(1.2, 26 / step)), up = h * (.5 + .46 * near * near), cx = x0 + i * step;
    if (i && list[i - 1].group !== list[i].group) { x.fillStyle = '#14121c'; x.fillRect(cx - step / 2 - .75, h * .22, 1.5, h * .78); }
    x.fillStyle = css(list[i].tint, .78); x.fillRect(cx - thick / 2, h - up, thick, up);
    if (thick > 4) { x.strokeStyle = '#14121c'; x.lineWidth = 1.5; x.strokeRect(cx - thick / 2, h - up, thick, up + 2); }
  }
}
function lane(w) { const step = Math.min(27, (w - 12) / Math.max(1, list.length)); return { step, x0: 6 + step / 2 }; }

// ---- hands ----
let grip = null, moved = false;
const box = $('box'), per = () => Math.max(80, stack.clientHeight * .42);
box.addEventListener('pointerdown', e => {
  if (e.button > 0 || !list.length || !e.target.closest('#stack')) return;
  cancelAnimationFrame(frame); frame = 0; speed = 0; moved = false;
  grip = { id: e.pointerId, x: e.clientX, y: e.clientY, pos, v: 0, last: 0, t: performance.now() };
});
addEventListener('pointermove', e => {
  if (grip?.id !== e.pointerId) return;
  const dx = e.clientX - grip.x, dy = e.clientY - grip.y, d = Math.abs(dy) > Math.abs(dx) ? dy : -dx, now = performance.now();
  if (!moved && Math.hypot(dx, dy) < 8) return;
  if (!moved) { moved = true; try { box.setPointerCapture(e.pointerId); } catch { /* finger already up */ } }
  const at = d / per(); grip.v = .55 * grip.v + .45 * (at - grip.last) / Math.max(.004, (now - grip.t) / 1000); grip.last = at; grip.t = now;
  const want = grip.pos + at, end = list.length - 1; pos = want < 0 ? Math.max(-.12, want * .2) : want > end ? end + Math.min(.12, (want - end) * .2) : want; aim = pos; draw();
});
const release = e => {
  if (grip?.id !== e.pointerId) return;
  const g = grip; grip = null; if (!moved) { if (aim !== Math.round(aim)) go(Math.round(pos)); return; }
  const v = performance.now() - g.t > 90 ? 0 : g.v; let to = Math.round(pos + v * .08);
  if (to === Math.round(g.pos) && Math.abs(g.last) > .22) to += Math.sign(g.last);
  speed = v; go(to); setTimeout(() => moved = false, 50);
};
addEventListener('pointerup', release); addEventListener('pointercancel', release);

const scrub = e => { const { step, x0 } = lane(spines.clientWidth); go(Math.round((e.clientX - spines.getBoundingClientRect().left - x0) / step)); };
spines.onpointerdown = e => { spines.setPointerCapture(e.pointerId); scrub(e); };
spines.onpointermove = e => { if (spines.hasPointerCapture(e.pointerId)) scrub(e); };

let wheel = 0;
box.addEventListener('wheel', e => { e.preventDefault(); wheel += e.deltaY || e.deltaX; if (Math.abs(wheel) > 50) { go(Math.round(aim) + Math.sign(wheel)); wheel = 0; } }, { passive: false });
addEventListener('keydown', e => {
  if (box.hidden || !list.length || !$('reader').hidden || document.querySelector('dialog[open]') || /INPUT|SELECT/.test(e.target.tagName)) return;
  const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1, PageDown: 5, PageUp: -5, Home: -1e9, End: 1e9 }[e.key]; if (d) { e.preventDefault(); go(Math.round(aim) + d); }
});
new ResizeObserver(() => { if (!stack.clientHeight) return; size(); if (list.length) draw(); }).observe(stack);

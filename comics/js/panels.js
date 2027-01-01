// Finds the panels on a comic page, and puts them in reading order.
// Panels are {x, y, w, h} as fractions of the page.

// The search runs in a worker so that turning pages stays smooth.
let worker, calls = 0; const waiting = new Map();
function ask(data, W, H) {
  if (worker === undefined) try {
    worker = new Worker(new URL('./panels-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = e => { waiting.get(e.data.id)?.ok(e.data.list); waiting.delete(e.data.id); };
    worker.onerror = () => { worker = null; for (const w of waiting.values()) w.no(); waiting.clear(); };
  } catch { worker = null; }
  if (!worker) return Promise.reject();
  return new Promise((ok, no) => { waiting.set(++calls, { ok, no }); worker.postMessage({ id: calls, data, W, H }); });
}

// A cover is art with lettering on it, not panels, unless it is really laid out as a page.
export const isCover = list => list.length < 3 || list.some(r => (r.x < .01) + (r.y < .01) + (r.x + r.w > .99) + (r.y + r.h > .99) > 2);

export async function detect(img) {
  const k = Math.min(1, 900 / Math.max(img.naturalWidth, img.naturalHeight));
  const W = Math.round(img.naturalWidth * k), H = Math.round(img.naturalHeight * k);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.imageSmoothingQuality = 'high'; x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.drawImage(img, 0, 0, W, H);
  const { data } = x.getImageData(0, 0, W, H);
  return ask(data, W, H).catch(() => find(data, W, H));
}

// Tries each likely gutter colour, strict to loose (a dark gutter next to dark art needs
// strict, a yellowed scan needs loose) and narrowest gap (thin gutters against leaks along ink
// lines), and keeps the cleanest division of the page.
export function find(px, W, H) {
  const { edge, others } = gutterColors(px, W, H);
  let best = null;
  for (const color of edge ? [edge, ...others] : others) {
    const dark = color[0] + color[1] + color[2] < 200, careful = dark ? 2 : 1;
    for (const [tol, reach] of dark ? [[16, 2], [30, 2], [46, 2], [16, 1], [30, 1], [16, 0]] : [[16, 1], [30, 1], [46, 1], [16, 0], [30, 0]]) {
      const got = attempt(px, W, H, color, tol, reach);
      // Without a matching page margin, overlapping "panels" are just shapes in a full-page drawing.
      if (got.rects.length < 2 || (color !== edge && got.overlap > .02)) continue;
      if (!best || got.score > best.score + (dark && reach < careful ? .04 : .002)) best = got;   // on dark pages the loose passes must clearly win
    }
    if (best) break;
  }
  return best ? best.rects.map(r => ({ x: r.x0 / W, y: r.y0 / H, w: (r.x1 - r.x0) / W, h: (r.y1 - r.y0) / H })) : [];
}

// Likely gutter colours: whatever fills the page's outer edge, then white, then black.
function gutterColors(px, W, H) {
  const bins = new Map(), m = Math.max(2, Math.round(W * .012)); let total = 0;
  const add = (x, y) => { const i = (y * W + x) * 4, key = (px[i] >> 5) << 6 | (px[i + 1] >> 5) << 3 | px[i + 2] >> 5, b = bins.get(key) || [0, 0, 0, 0];
    b[0]++; b[1] += px[i]; b[2] += px[i + 1]; b[3] += px[i + 2]; bins.set(key, b); total++; };
  for (let y = 0; y < H; y += 2) for (let d = 0; d < m; d += 2) { add(d, y); add(W - 1 - d, y); }
  for (let x = 0; x < W; x += 2) for (let d = 0; d < m; d += 2) { add(x, d); add(x, H - 1 - d); }
  const top = [...bins.values()].sort((a, b) => b[0] - a[0])[0];
  return { edge: top[0] > total * .3 && [top[1] / top[0], top[2] / top[0], top[3] / top[0]], others: [[250, 250, 248], [10, 10, 12]] };
}

function attempt(px, W, H, [r, g, b], tol, reach) {
  const N = W * H, near = new Uint8Array(N);
  for (let i = 0, p = 0; i < N; i++, p += 4) near[i] = Math.abs(px[p] - r) < tol && Math.abs(px[p + 1] - g) < tol && Math.abs(px[p + 2] - b) < tol ? 1 : 0;

  // Gutter = gutter-coloured pixels that connect to the page's edge, so white skies inside panels
  // don't count. It only flows through gaps wider than twice the reach.
  const wide = thin(near, W, H, reach);
  const gutter = new Uint8Array(N), stack = new Int32Array(N); let sp = 0;
  const seed = i => { if (wide[i] && !gutter[i]) { gutter[i] = 1; stack[sp++] = i; } };
  for (let x = 0; x < W; x++) { seed(x); seed(N - W + x); }
  for (let y = 0; y < H; y++) { seed(y * W); seed(y * W + W - 1); }
  while (sp) { const i = stack[--sp], x = i % W; if (x) seed(i - 1); if (x < W - 1) seed(i + 1); if (i >= W) seed(i - W); if (i < N - W) seed(i + W); }
  const grown = thin(gutter.map(v => 1 - v), W, H, reach);
  for (let i = 0; i < N; i++) gutter[i] = near[i] && !grown[i] ? 1 : 0;

  // Everything else falls into connected blobs.
  const label = new Int32Array(N); let blobs = [];
  for (let s = 0; s < N; s++) {
    if (gutter[s] || label[s]) continue;
    const id = blobs.length + 1, q = { x0: W, y0: H, x1: 0, y1: 0, n: 0, id };
    label[s] = id; stack[sp++] = s;
    while (sp) {
      const i = stack[--sp], x = i % W, y = (i - x) / W; q.n++;
      if (x < q.x0) q.x0 = x; if (x + 1 > q.x1) q.x1 = x + 1; if (y < q.y0) q.y0 = y; if (y + 1 > q.y1) q.y1 = y + 1;
      for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) { const a = x + dx, c = y + dy; if (a < 0 || c < 0 || a >= W || c >= H) continue; const j = c * W + a; if (!gutter[j] && !label[j]) { label[j] = id; stack[sp++] = j; } }
    }
    blobs.push(q);
  }
  const big = q => (q.x1 - q.x0) * (q.y1 - q.y0) > N * .022 && q.x1 - q.x0 > W * .09 && q.y1 - q.y0 > H * .055;

  // A speech balloon across a gutter joins two panels: cut along gutters that are mostly clear.
  let rects = [], small = [];
  for (const q of blobs) big(q) ? rects.push(...cut(q, label, W, H)) : q.n > 6 && small.push(q);

  // Lettering and loose drawings outside a border: group what sits together...
  const gap = W * .02, close = (a, b, g) => a.x0 - g < b.x1 && b.x0 - g < a.x1 && a.y0 - g < b.y1 && b.y0 - g < a.y1;
  if (small.length > 1500) small = [];
  const joined = join(small, (a, b) => close(a, b, gap));
  // ...then give it to the panel it touches, or let it stand alone when it is panel sized.
  for (const s of joined) {
    const host = rects.find(q => close(q, s, W * .006));
    if (host) { if (s.n > N * .0008) grow(host, s); } else if (big(s) && (s.x1 - s.x0) * (s.y1 - s.y0) > N * .03) rects.push(s);
  }
  rects = join(rects, (a, b) => {
    const w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), h = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
    return w > 0 && h > 0 && w * h > .6 * Math.min((a.x1 - a.x0) * (a.y1 - a.y0), (b.x1 - b.x0) * (b.y1 - b.y0));
  }).filter(big);
  const area = q => (q.x1 - q.x0) * (q.y1 - q.y0), covered = rects.reduce((t, q) => t + area(q), 0);
  if (rects.length > 24 || covered < N * .3) return { rects: [] };
  let overlap = 0;
  rects.forEach((a, i) => rects.slice(0, i).forEach(b => { overlap += Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0)) / N; }));
  // Good: panels that are solid inside, and little overlap. Each extra clean panel counts a bit.
  const solid = rects.reduce((t, q) => t + Math.min(q.n, area(q)), 0) / N;
  return { rects, overlap, score: solid - overlap * 2 + rects.length * .012 };
}

// Keeps only pixels whose whole neighbourhood (r in each direction) is set. Off the page counts as set.
function thin(src, W, H, r) {
  const a = new Uint8Array(src.length), out = new Uint8Array(src.length);
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) { let v = 1; for (let d = -r; d <= r && v; d++) if (x + d >= 0 && x + d < W) v = src[i + d]; a[i] = v; }
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) { let v = 1; for (let d = -r; d <= r && v; d++) if (y + d >= 0 && y + d < H) v = a[i + d * W]; out[i] = v; }
  return out;
}

const grow = (a, b) => { a.x0 = Math.min(a.x0, b.x0); a.y0 = Math.min(a.y0, b.y0); a.x1 = Math.max(a.x1, b.x1); a.y1 = Math.max(a.y1, b.y1); a.n += b.n; };
function join(list, test) {
  const out = list.map(q => ({ ...q }));
  for (let again = true; again;) {
    again = false;
    for (let i = 0; i < out.length; i++) for (let j = out.length - 1; j > i; j--) if (test(out[i], out[j])) { grow(out[i], out[j]); out.splice(j, 1); again = true; }
  }
  return out;
}

function cut(q, label, W, H) {
  for (const across of [true, false]) {
    const size = across ? H : W, len = across ? q.y1 - q.y0 : q.x1 - q.x0, span = across ? q.x1 - q.x0 : q.y1 - q.y0;
    const edge = Math.round(size * .08), look = Math.round(size * .035), fill = new Int32Array(len);
    for (let i = 0; i < len; i++) for (let j = 0; j < span; j++) if (label[across ? (q.y0 + i) * W + q.x0 + j : (q.y0 + j) * W + q.x0 + i] === q.id) fill[i]++;
    // A gutter is a thin dip: much emptier than what lies just before and just after it.
    const most = (a, b) => { let m = 0; for (let i = Math.max(0, a); i < Math.min(len, b); i++) if (fill[i] > m) m = fill[i]; return m; };
    let from = -1, pick = null;
    for (let i = edge; i <= len - edge; i++) {
      const dip = i < len - edge && fill[i] < .62 * Math.min(most(i - look, i), most(i + 1, i + look + 1));
      if (dip && from < 0) from = i;
      if (!dip && from >= 0) { if (i - from >= 2 && (!pick || i - from > pick[1] - pick[0])) pick = [from, i]; from = -1; }
    }
    if (!pick) continue;
    const a = { ...q }, b = { ...q };
    if (across) { a.y1 = q.y0 + pick[0]; b.y0 = q.y0 + pick[1]; } else { a.x1 = q.x0 + pick[0]; b.x0 = q.x0 + pick[1]; }
    return [a, b].flatMap(s => { const t = tighten(s, label, W); return t ? cut(t, label, W, H) : []; });
  }
  return [q];
}
// Shrinks a cut piece to what is really in it, ignoring rows and columns with only a sliver.
function tighten(q, label, W) {
  const rows = new Int32Array(q.y1 - q.y0), cols = new Int32Array(q.x1 - q.x0); let n = 0;
  for (let y = q.y0; y < q.y1; y++) for (let x = q.x0; x < q.x1; x++) if (label[y * W + x] === q.id) { rows[y - q.y0]++; cols[x - q.x0]++; n++; }
  if (!n) return null;
  const ends = (a, min) => [a.findIndex(v => v > min), a.length - [...a].reverse().findIndex(v => v > min)];
  const [t, b] = ends(rows, cols.length * .1), [l, r] = ends(cols, rows.length * .1);
  return t < 0 || l < 0 ? null : { ...q, n, y0: q.y0 + t, y1: q.y0 + b, x0: q.x0 + l, x1: q.x0 + r };
}

// Reading order: split the page into rows where it divides cleanly, then columns, and so on inward.
export function order(list, rtl = false) {
  if (list.length < 2) return list;
  for (const [p, d, flip] of [['y', 'h', false], ['x', 'w', rtl]]) {
    const s = [...list].sort((a, b) => a[p] - b[p]); let end = s[0][p] + s[0][d];
    for (let i = 1; i < s.length; i++) {
      // Slanted panels overlap a little, so allow some.
      const slack = Math.min(s[i][d], ...s.slice(0, i).map(q => q[d])) * .25;
      if (s[i][p] >= end - slack) { const a = order(s.slice(0, i), rtl), b = order(s.slice(i), rtl); return flip ? [...b, ...a] : [...a, ...b]; }
      end = Math.max(end, s[i][p] + s[i][d]);
    }
  }
  return [...list].sort((a, b) => a.y - b.y || (rtl ? b.x - a.x : a.x - b.x));
}

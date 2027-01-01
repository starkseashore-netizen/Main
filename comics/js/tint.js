// Picks the colour a cover is remembered by, so the app can wear it.
function toLch(r, g, b) {
  const f = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; r = f(r); g = f(g); b = f(b);
  const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459945 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
  const A = 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, B = .0259040371 * l + .7827717662 * m - .808675766 * s;
  return [.2104542553 * l + .793617785 * m - .0040720468 * s, Math.hypot(A, B), (Math.atan2(B, A) * 180 / Math.PI + 360) % 360];
}
export function tintOf(img) {
  const c = document.createElement('canvas'); c.width = 32; c.height = 48;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, 32, 48);
  const d = x.getImageData(0, 0, 32, 48).data, bins = Array.from({ length: 24 }, () => [0, 0, 0, 0]); let all = 0;
  for (let i = 0; i < d.length; i += 4) {
    const [L, C, h] = toLch(d[i], d[i + 1], d[i + 2]);
    if (C < .035 || L < .15 || L > .97) continue;
    const w = C * (i / 4 < 1024 ? 1.3 : 1), b = bins[Math.floor(h / 15) % 24]; all += w;   // the upper part says more than the ground
    b[0] += w; b[1] += w * Math.cos(h * Math.PI / 180); b[2] += w * Math.sin(h * Math.PI / 180); b[3] += w * C;
  }
  if (all < 3) return { h: 250, c: .012 };   // black and white art gets a cool newsprint grey
  const near = i => bins[i][0] + .6 * (bins[(i + 1) % 24][0] + bins[(i + 23) % 24][0]), top = bins.map((_, i) => i).sort((a, b) => near(b) - near(a))[0], b = bins[top];
  return { h: Math.round((Math.atan2(b[2], b[1]) * 180 / Math.PI + 360) % 360), c: +Math.max(.07, Math.min(.17, b[3] / b[0] * 1.05)).toFixed(3) };
}
export function wear(t) {
  const s = document.documentElement.style; s.setProperty('--l', (.8 + lift(t)).toFixed(3)); s.setProperty('--h', t?.h ?? 95); s.setProperty('--c', t?.c ?? .16);
  requestAnimationFrame(() => { const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = css(t); });
}
// Yellow only looks yellow when it is light; anywhere darker it turns olive.
const lift = t => .09 * Math.max(0, Math.cos(((t?.h ?? 95) - 98) * Math.PI / 180)) ** 4;
export const css = (t, l = .8) => `oklch(${(l + lift(t)).toFixed(3)} ${t?.c ?? .16} ${t?.h ?? 95})`;

// Halftone: rows of ink dots that swell toward the bottom, used as a mask over the darker tone.
export function halftone(el) {
  const step = 15;
  const print = () => {
    const rows = Math.ceil(el.clientHeight / step * 2) + 1; let s = ''; if (rows < 3) return;
    for (let r = 0; r < rows; r++) { const q = Math.sqrt(Math.max(0, r / rows - .04)) * step * .52; for (const x of r % 2 ? [step / 2] : [0, step]) s += `<circle cx="${x}" cy="${r * step / 2}" r="${q.toFixed(2)}"/>`; }
    const u = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${step}" height="${rows * step / 2}">${s}</svg>`)}")`;
    for (const p of ['mask', 'webkitMask']) { el.style[p + 'Image'] = u; el.style[p + 'Repeat'] = 'repeat-x'; el.style[p + 'Size'] = `${step}px ${rows * step / 2}px`; }
  };
  new ResizeObserver(print).observe(el);
}

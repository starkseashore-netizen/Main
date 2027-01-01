// Draws the sample issue ("Moonkeeper" #1) and the app icons, and renders them with Playwright.
// Run from the comics folder:  node tools/make-sample.mjs
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const W = 1100, H = 1650;
const INK = '#14121c', RED = '#e5402f', DRED = '#a92a26', CREAM = '#fff3c9', STEEL = '#cfe3ea';
let uid = 0;
const rnd = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

const stars = (w, h, n, seed = 7, c = '#dfeaff') => {
  const r = rnd(seed); let s = '';
  for (let i = 0; i < n; i++) { const k = 1.5 + r() * 4; s += `<circle cx="${r() * w}" cy="${r() * h}" r="${k}" fill="${c}" opacity="${.4 + r() * .6}"/>`; }
  return s;
};
const sky = (w, h, a = '#132a5e', b = '#4a6fb5') => { const id = 'g' + ++uid;
  return `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient><rect width="${w}" height="${h}" fill="url(#${id})"/>`; };
const cloud = (x, y, s, c) => `<path transform="translate(${x} ${y}) scale(${s})" fill="${c}" d="M0 60C-4 34 24 22 42 32 50 2 98-6 114 22 136 6 172 18 170 44 196 42 208 60 204 74L2 74Z"/>`;
// Moon: lit or dark, with craters and a hatch
const moon = (x, y, r, lit = true) => { const id = 'm' + ++uid, [a, b, c] = lit ? [CREAM, '#ffd873', '#eebb55'] : ['#5b6c94', '#3a4a75', '#2c3a61'];
  return `<g transform="translate(${x} ${y}) scale(${r / 100})">${lit ? '<circle r="150" fill="#fff3c9" opacity=".14"/><circle r="124" fill="#fff3c9" opacity=".22"/>' : ''}
  <clipPath id="${id}"><circle r="100"/></clipPath><g clip-path="url(#${id})"><circle r="100" fill="${b}"/><circle cx="-22" cy="-22" r="100" fill="${a}"/>
  ${[[-38, -30, 20], [26, -52, 12], [30, 22, 26], [-30, 44, 14], [-70, 8, 9], [62, -14, 9]].map(([p, q, k]) => `<circle cx="${p}" cy="${q}" r="${k}" fill="${c}"/><circle cx="${p + k * .18}" cy="${q + k * .2}" r="${k * .8}" fill="${b}"/>`).join('')}</g>
  <circle r="100" fill="none" stroke="${INK}" stroke-width="${500 / r}"/></g>`; };
const city = (w, y, h, seed, c, win, k = 1) => { const r = rnd(seed); let x = -20, s = '';
  while (x < w) { const bw = (60 + r() * 90) * k, bh = h * (.35 + r() * .65), top = y - bh;
    s += `<rect x="${x}" y="${top}" width="${bw + 1}" height="${bh + 400}" fill="${c}"/>`;
    if (r() > .6) s += `<path d="M${x} ${top}l${bw / 2} ${-34 * k}l${bw / 2} ${34 * k}z" fill="${c}"/>`; else if (r() > .5) s += `<path d="M${x + bw / 2} ${top}v${-46 * k}" stroke="${c}" stroke-width="${5 * k}"/>`;
    if (win) for (let a = x + 14 * k; a < x + bw - 18 * k; a += 24 * k) for (let b = top + 18 * k; b < y; b += 32 * k) if (r() > .55) s += `<rect x="${a}" y="${b}" width="${11 * k}" height="${16 * k}" fill="${win}" opacity="${.6 + r() * .4}"/>`;
    x += bw; } return s; };
// The keeper: a small round robot in a red coat. Origin at the feet, about 300 tall.
const bot = (x, y, s, o = {}) => { const { look = [0, 0], armL = 20, armR = -20, mood = 'open', lean = 0, held = '', scarf = 1, tint = '' } = o;
  const st = `stroke="${INK}" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"`;
  const arm = (ax, deg, h = '') => `<g transform="translate(${ax} -138) rotate(${deg})"><path d="M0 0V64" stroke="${INK}" stroke-width="34" stroke-linecap="round"/><path d="M0 0V62" stroke="${RED}" stroke-width="21" stroke-linecap="round"/><circle cy="78" r="17" fill="${STEEL}" ${st}/><g transform="translate(0 84)">${h}</g></g>`;
  const eye = mood === 'happy' ? d => `<path d="M${d - 15} -226q15 -22 30 0" fill="none" stroke="#9ff3ff" stroke-width="9" stroke-linecap="round"/>`
    : mood === 'flat' ? d => `<path d="M${d - 14} -228h28" stroke="#9ff3ff" stroke-width="9" stroke-linecap="round"/>`
    : d => `<ellipse cx="${d + look[0]}" cy="${-230 + look[1]}" rx="12" ry="16" fill="#9ff3ff"/>`;
  return `<g transform="translate(${x} ${y}) scale(${s}) rotate(${lean})">
  <path d="M-26 -46V-10M26 -46V-10" stroke="${INK}" stroke-width="30"/><path d="M-26 -46V-12M26 -46V-12" stroke="${STEEL}" stroke-width="17"/>
  <path d="M-54 0q0 -28 28 -28t28 28zM-2 0q0 -28 28 -28t28 28z" fill="#3b3550" ${st}/>
  ${arm(-50, armL)}<path d="M-52 -160Q-64 -90 -74 -44H74Q64 -90 52 -160Z" fill="${RED}" ${st}/><path d="M22 -158Q36 -90 42 -47H71Q62 -92 50 -157Z" fill="${DRED}"/>
  <path d="M0 -156V-46" ${st}/><circle cx="-16" cy="-112" r="6" fill="${CREAM}"/><circle cx="-18" cy="-80" r="6" fill="${CREAM}"/>
  ${scarf ? `<path d="M-50 -166Q0 -142 50 -166L54 -148Q0 -122 -54 -148Z" fill="${CREAM}" ${st}/><path d="M44 -152Q82 -150 104 -174L112 -148Q84 -122 48 -132Z" fill="${CREAM}" ${st}/>` : ''}
  <path d="M0 -292V-322" ${st}/><circle cy="-330" r="11" fill="${tint || RED}" ${st}/>
  <rect x="-74" y="-294" width="148" height="124" rx="54" fill="${STEEL}" ${st}/><path d="M38 -290Q71 -282 70 -238V-222Q70 -180 30 -174Q50 -190 50 -236Q50 -276 38 -290Z" fill="#94b4c4"/>
  <rect x="-56" y="-268" width="112" height="74" rx="34" fill="#1c2440" ${st}/><path d="M-36 -250q10 -10 28 -10" stroke="#fff" stroke-width="5" opacity=".5" fill="none" stroke-linecap="round"/>${eye(-22)}${eye(22)}
  ${arm(50, armR, held)}</g>`; };
const bulb = (s = 1, lit = false) => `<g transform="scale(${s})">${lit ? '<circle cy="52" r="86" fill="#fff3c9" opacity=".35"/>' : ''}<path d="M-16 0H16V22H-16Z" fill="#8a8fa6" stroke="${INK}" stroke-width="6"/><path d="M-16 22Q-40 44 -36 70A36 36 0 0 0 36 70Q40 44 16 22Z" fill="${lit ? CREAM : '#e9f4f8'}" stroke="${INK}" stroke-width="6"/><path d="M-10 62l6 -18 8 18 6 -18" fill="none" stroke="${lit ? '#f0a92e' : '#58617d'}" stroke-width="4"/></g>`;
const ladder = (x, y1, y2, w = 70, c = '#e9c46a') => { let s = ''; for (let y = y1 + 26; y < y2; y += 52) s += `<path d="M${x} ${y}h${w}" stroke="${INK}" stroke-width="17"/><path d="M${x} ${y}h${w}" stroke="${c}" stroke-width="8"/>`;
  for (const a of [x, x + w]) s += `<path d="M${a} ${y1}V${y2}" stroke="${INK}" stroke-width="20"/><path d="M${a} ${y1}V${y2}" stroke="${c}" stroke-width="10"/>`; return s; };
const text = (t, x, y, size, o = '') => t.split('\n').map((l, i) => `<text x="${x}" y="${y + i * size * 1.06}" font-size="${size}" ${o}>${l}</text>`).join('');
const cap = (t, x, y, w, size = 34) => { const n = t.split('\n').length; return `<rect x="${x}" y="${y}" width="${w}" height="${n * size * 1.06 + 26}" fill="#fff" stroke="${INK}" stroke-width="5"/>` + text(t, x + 18, y + size + 6, size, `class="c"`); };
const say = (t, cx, cy, rx, ry, tx, ty, size = 36) => { const n = t.split('\n').length, a = Math.atan2(ty - cy, tx - cx), px = -Math.sin(a) * 22, py = Math.cos(a) * 22, bx = cx + Math.cos(a) * rx * .7, by = cy + Math.sin(a) * ry * .7;
  return `<path d="M${bx + px} ${by + py}L${tx} ${ty}L${bx - px} ${by - py}Z" fill="#fff" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/><ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="#fff" stroke="${INK}" stroke-width="6"/><path d="M${bx + px * .8} ${by + py * .8}L${(bx + tx) / 2} ${(by + ty) / 2}L${bx - px * .8} ${by - py * .8}Z" fill="#fff"/>` + text(t, cx, cy - (n - 1) * size * .53 + size * .34, size, 'class="c" text-anchor="middle"'); };
const sfx = (t, x, y, size, rot, fill = RED) => `<text class="x" transform="translate(${x} ${y}) rotate(${rot})" font-size="${size}" fill="${fill}" stroke="${INK}" stroke-width="${size * .13}" paint-order="stroke" stroke-linejoin="round" text-anchor="middle">${t}</text>`;
// A panel: polygon corners in page space; the scene is drawn in the panel's own box.
const panel = (pts, scene, over = '') => { const id = 'p' + ++uid, xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), x = Math.min(...xs), y = Math.min(...ys), w = Math.max(...xs) - x, h = Math.max(...ys) - y, d = 'M' + pts.map(p => p.join(' ')).join('L') + 'Z';
  return `<clipPath id="${id}"><path d="${d}"/></clipPath><g clip-path="url(#${id})"><g transform="translate(${x} ${y})">${scene(w, h)}</g></g><path d="${d}" fill="none" stroke="${INK}" stroke-width="7" stroke-linejoin="miter"/>${over}`; };
const box = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const rays = (x, y, r, n, c, o) => { let d = ''; for (let i = 0; i < n; i++) { const a = i / n * 6.2832, b = a + 3.1416 / n; d += `M${x} ${y}L${x + Math.cos(a) * r} ${y + Math.sin(a) * r}L${x + Math.cos(b) * r} ${y + Math.sin(b) * r}Z`; } return `<path d="${d}" fill="${c}" opacity="${o}"/>`; };

const pages = [
  // Cover
  `${sky(W, H, '#0f8fb8', '#8fdcec')}${rays(550, 860, 1500, 22, '#fff', .13)}${cloud(-60, 1120, 2.2, '#e8f9fd')}${cloud(720, 1060, 2.5, '#e8f9fd')}
   ${moon(550, 1180, 430)}${bot(550, 838, 1.45, { armR: -150, armL: 32, look: [4, -5], held: bulb(1.25, true) })}
   ${city(W, 1620, 250, 31, '#123a63', '#ffd873', 1.2)}
   <text class="x" x="550" y="292" font-size="236" text-anchor="middle" textLength="990" lengthAdjust="spacingAndGlyphs" fill="${RED}" stroke="#fff" stroke-width="26" paint-order="stroke" stroke-linejoin="round">MOONKEEPER</text>
   <rect x="52" y="346" width="150" height="176" fill="#fff" stroke="${INK}" stroke-width="6"/><text class="c" x="127" y="386" font-size="34" text-anchor="middle">ISSUE</text><text class="x" x="122" y="498" font-size="120" text-anchor="middle" fill="${INK}">1</text>
   ${text('Somebody has to\nchange the bulb.', 52, 592, 48, 'class="x" fill="#fff" stroke="#123a63" stroke-width="10" paint-order="stroke" stroke-linejoin="round"')}`,

  // Page 1: three tiers, white gutters
  panel(box(50, 50, 1000, 470), (w, h) => sky(w, h, '#0e1f4a', '#3a5a9c') + stars(w, h * .6, 60) + moon(760, 150, 100, false) + city(w, h, 260, 5, '#1b2f5e', '', 1) + city(w, h + 30, 210, 12, '#0c1836', '#ffd873', 1.1),
    cap('The moon went out on a Tuesday.', 74, 74, 500)) +
  panel(box(50, 548, 470, 500), (w, h) => `<rect width="${w}" height="${h}" fill="#d98a4a"/><rect y="${h * .76}" width="${w}" height="300" fill="#8d4b32"/><rect x="40" y="52" width="128" height="160" fill="#16305f" stroke="${INK}" stroke-width="8"/><path d="M104 52V212M40 132H168" stroke="${INK}" stroke-width="7"/><rect x="330" y="${h * .5}" width="190" height="150" fill="#5f8f8c" stroke="${INK}" stroke-width="8"/><circle cx="398" cy="${h * .5 + 74}" r="40" fill="#35566a" stroke="${INK}" stroke-width="7"/>` + bot(222, h - 34, 1.08, { look: [-8, -8], armL: 32, armR: -38 }),
    say('Huh.', 400, 640, 82, 54, 340, 738, 42)) +
  panel(box(548, 548, 502, 500), (w, h) => `<rect width="${w}" height="${h}" fill="#f2c14e"/>${rays(w / 2, h * .6, 700, 16, '#fff', .28)}` + bot(w / 2 + 6, h + 300, 2.15, { mood: 'flat', armL: 10, armR: -10 }),
    say("That's\nmy job.", 916, 640, 106, 76, 866, 790, 40)) +
  panel(box(50, 1076, 1000, 524), (w, h) => sky(w, h, '#15306b', '#6f8fd0') + stars(w, h * .6, 46, 91) + moon(850, 96, 120, false) + cloud(20, 330, 1.7, '#2b4a8c') + cloud(560, 360, 1.9, '#2b4a8c') + `<rect y="${h - 74}" width="${w}" height="90" fill="#0c1836"/>` + ladder(600, -20, h - 64, 84) + bot(300, h - 66, .98, { look: [10, -8], armL: 24, armR: -66, held: `<g transform="rotate(66)">${bulb(.9)}</g>` }) + `<path d="M0 ${h - 74}H${w}" stroke="${INK}" stroke-width="7"/>`,
    cap('So the keeper packed one bulb\nand one very long ladder.', 74, 1100, 458)),

  // Page 2: slanted panels on black
  `<rect width="${W}" height="${H}" fill="${INK}"/>` +
  panel([[46, 46], [610, 46], [500, 640], [46, 640]], (w, h) => sky(w, h, '#3c2f7a', '#e0709a') + cloud(-40, 420, 2, '#f6a9b8') + city(w, h + 30, 120, 44, '#3c2458', '#ffd873', .6) + ladder(214, -20, h + 20, 66) + bot(246, 470, .86, { look: [0, -9], armL: 150, armR: -160 }), sfx('CLANK', 190, 150, 86, -9, '#ffd873')) +
  panel([[640, 46], [1054, 46], [1054, 640], [530, 640]], (w, h) => sky(w, h, '#2a2468', '#a64f97') + stars(w, h, 40, 17) + cloud(190, 400, 1.9, '#c978ac') + `<g transform="rotate(8 300 300)">${ladder(286, -60, h + 90, 58)}${bot(316, 430, .72, { look: [0, -9], armL: 160, armR: -148 })}</g>`, sfx('CLANK', 890, 190, 78, 8, '#ffd873')) +
  panel([[46, 672], [1054, 672], [1054, 1090], [46, 1010]], (w, h) => sky(w, h, '#151c52', '#4b4aa0') + stars(w, h, 80, 23) + `<g transform="translate(560 300)"><path d="M-150 -30Q-60 -110 40 -60Q120 -96 190 -40Q110 -46 60 0Q20 40 -60 12Z" fill="#f4f0ea" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/><path d="M-150 -30l-64 14 62 22z" fill="#f0a92e" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/><circle cx="-112" cy="-40" r="8" fill="${INK}"/></g>` + `<g transform="translate(-60 0)">${ladder(930, -20, 520, 62)}${bot(960, 390, .8, { look: [-10, 2], armL: 150, armR: -170 })}</g>`, say('You lost?', 250, 800, 136, 62, 372, 912, 40)) +
  panel([[46, 1044], [1054, 1124], [1054, 1604], [46, 1604]], (w, h) => sky(w, h, '#0b0f33', '#27307c') + stars(w, h, 110, 61) + moon(w * .66, h + 190, 470, false) + ladder(300, 190, h + 20, 66) + bot(w * .6, 290, .8, { look: [-4, 8], armL: 30, armR: -40, held: bulb(.8) }), cap('Two hundred and thirty-eight\nthousand miles of rungs.', 80, 1086, 424)),

  // Page 3: splash with an inset
  `${sky(W, H, '#1fa4c4', '#c5f1ee')}${rays(560, 800, 1700, 26, '#fff', .3)}${moon(560, 860, 520)}${cloud(-90, 1290, 2.6, '#fff')}${cloud(640, 1330, 2.9, '#fff')}
   ${bot(560, 660, 1.3, { mood: 'happy', armL: 140, armR: -140, tint: '#ffd873' })}${city(W, 1690, 190, 77, '#14507a', '#fff3c9', 1)}
   ${sfx('CLICK!', 800, 250, 210, -8)}` +
  panel(box(50, 1180, 430, 420), (w, h) => `<rect width="${w}" height="${h}" fill="#2c3a61"/>${rays(w / 2, 180, 600, 18, CREAM, .22)}<g transform="translate(${w / 2} 64)">${bulb(2.1, true)}</g><path d="M${w / 2 - 30} -10h60v78h-60z" fill="#58617d" stroke="${INK}" stroke-width="8"/><path d="M-10 ${h + 10}Q40 300 128 262Q176 250 172 292Q150 300 148 330Q150 400 90 ${h + 10}Z" fill="${RED}" stroke="${INK}" stroke-width="8"/><circle cx="150" cy="272" r="38" fill="${STEEL}" stroke="${INK}" stroke-width="8"/>`, `<rect x="40" y="1170" width="450" height="440" fill="none" stroke="#fff" stroke-width="14"/>`),

  // Page 4: the quiet ending
  panel(box(50, 50, 1000, 430), (w, h) => sky(w, h, '#1b3b86', '#8fb6ea') + stars(w, h * .5, 30, 3) + moon(500, 170, 120) + city(w, h + 20, 200, 88, '#14306a', '#ffd873', 1) ) +
  panel(box(50, 508, 320, 520), (w, h) => `<rect width="${w}" height="${h}" fill="#2f6f8f"/><rect x="36" y="36" width="248" height="330" fill="#1b3b86" stroke="${INK}" stroke-width="8"/>${moon(205, 120, 46)}<rect y="366" width="${w}" height="26" fill="#f4f0ea" stroke="${INK}" stroke-width="7"/><path d="M92 368Q84 260 132 236L126 190L152 212H176L202 190L198 240Q236 280 226 368Q262 362 262 320" fill="${INK}" stroke="${INK}" stroke-width="10" stroke-linejoin="round" stroke-linecap="round"/>`) +
  panel(box(398, 508, 652, 520), (w, h) => `<rect width="${w}" height="${h}" fill="#16264f"/><path d="M0 ${h}V330H${w}V${h}" fill="#7b3f58"/><path d="M0 330H${w}" stroke="${INK}" stroke-width="8"/><g stroke="${INK}" stroke-width="7" stroke-linejoin="round"><path d="M110 ${h}Q100 350 190 340T290 ${h}Z" fill="#f2c14e"/><circle cx="196" cy="270" r="72" fill="#a8673f"/><path d="M122 262Q126 180 204 184Q282 190 268 262Q232 232 196 236T122 262Z" fill="#2a1a2a"/><path d="M372 ${h}Q366 400 440 392T530 ${h}Z" fill="#62b6a4"/><circle cx="446" cy="330" r="58" fill="#e8b48c"/><path d="M384 322Q380 258 446 258T508 322Q480 292 446 300T384 322Z" fill="${RED}"/></g><g fill="${INK}"><circle cx="212" cy="264" r="7"/><circle cx="244" cy="262" r="7"/><circle cx="428" cy="324" r="6"/><circle cx="400" cy="326" r="6"/></g><path d="M214 296q16 12 32 -2M402 350q14 10 28 0" stroke="${INK}" stroke-width="6" fill="none" stroke-linecap="round"/>`,
    say("Told you\nit'd come back.", 894, 604, 142, 76, 690, 718, 38)) +
  panel(box(50, 1056, 1000, 544), (w, h) => sky(w, h, '#0b0f33', '#2a3b8e') + stars(w, h, 120, 29) + moon(w / 2, h + 250, 460) + bot(430, 290, .82, { mood: 'happy', armL: 14, armR: -58, held: `<g transform="rotate(58)"><path d="M-26 -6H26V34Q26 46 14 46H-14Q-26 46 -26 34Z" fill="#fff" stroke="${INK}" stroke-width="7"/><path d="M26 4q22 2 20 16t-20 12" fill="none" stroke="${INK}" stroke-width="7"/></g>` }),
    cap('Nobody noticed.', 74, 1080, 252) + cap('That meant it was working.', 606, 1538 - 20, 420) ),
];

const font = f => `url(data:font/woff2;base64,${readFileSync(`fonts/${f}`).toString('base64')})`;
const css = `<style>@font-face{font-family:BC;font-weight:900;src:${font('barlow-condensed-latin-900-italic.woff2')}}@font-face{font-family:BC;font-weight:700;src:${font('barlow-condensed-latin-700-normal.woff2')}}body{margin:0}svg{display:block}.c{font:700 1px BC;fill:${INK}}.x{font:900 1px BC}</style>`;
const fix = s => s.replace(/<text([^>]*?)font-size="([\d.]+)"/g, '<text$1style="font-size:$2px"');
const icon = pad => `<svg width="512" height="512" viewBox="0 0 512 512"><rect width="512" height="512" fill="#a3dbea"/><g transform="translate(256 256) scale(${pad}) translate(-256 -256)"><g stroke="${INK}" stroke-width="16" stroke-linejoin="miter"><path d="M70 70H262L222 250H70Z" fill="#fff"/><path d="M296 70H442V250H256Z" fill="${RED}"/><path d="M70 284H442V442H70Z" fill="${INK}"/></g><g transform="translate(256 486) scale(.62)">${bot(0, 0, 1, { look: [6, -5] })}</g></g></svg>`;

const b = await chromium.launch(), p = await b.newPage();
const shot = async (svg, w, h, opts) => { await p.setViewportSize({ width: w, height: h }); await p.setContent(css + svg); await p.evaluate(() => document.fonts.ready); await p.screenshot(opts); };
for (let i = 0; i < pages.length; i++) await shot(`<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="#fff"/>${fix(pages[i])}</svg>`, W, H, { path: `sample/${i + 1}.jpg`, type: 'jpeg', quality: 86 });
for (const [n, size, pad] of [['icon-180', 180, 1], ['icon-192', 192, 1], ['icon-512', 512, 1], ['maskable-512', 512, .74]])
  await shot(icon(pad).replace('width="512" height="512" viewBox', `width="${size}" height="${size}" viewBox`), size, size, { path: `icons/${n}.png` });
await b.close();

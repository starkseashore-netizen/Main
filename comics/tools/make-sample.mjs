// Draws the sample issues and the app icons, and renders them with Playwright.
// Run from the comics folder:  node tools/make-sample.mjs
import { createRequire } from 'node:module';
import { readFileSync, mkdirSync, rmSync } from 'node:fs';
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


// ---- more covers, each with one page ------------------------------------
const st7 = `stroke="${INK}" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"`;
const logo = (t, y, size, font, fill, edge, o = '') => `<g ${o}><text x="550" y="${y}" font-size="${size}" text-anchor="middle" font-family="${font}" textLength="980" lengthAdjust="spacingAndGlyphs" fill="${INK}" stroke="${INK}" stroke-width="34" stroke-linejoin="round" transform="translate(9 12)">${t}</text><text x="550" y="${y}" font-size="${size}" text-anchor="middle" font-family="${font}" textLength="980" lengthAdjust="spacingAndGlyphs" fill="${fill}" stroke="${edge}" stroke-width="20" paint-order="stroke" stroke-linejoin="round">${t}</text></g>`;
const num = (n, x, y, c) => `<circle cx="${x}" cy="${y}" r="74" fill="${c}" stroke="${INK}" stroke-width="7"/><text class="x" x="${x - 4}" y="${y + 38}" font-size="108" text-anchor="middle" fill="${INK}">${n}</text>`;
const wave = (w, y, h, a, c) => { let d = `M-20 ${y}`; for (let x = -20; x < w; x += 120) d += `q30 ${-a} 60 0t60 0`; return `<path d="${d}V${y + h}H-20Z" fill="${c}"/>`; };
const palm = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-14 0Q10 -150 -30 -300L4 -306Q50 -150 30 0Z" fill="#a4623a" ${st7}/>${[-160, -115, -62, -18, 24].map(r => `<path transform="translate(-14 -300) rotate(${r})" d="M0 0Q90 -60 190 10Q100 0 0 0Z" fill="#2f9c6a" ${st7}/>`).join('')}</g>`;
// A cheerful ghost who cooks. Origin at the hem, about 330 tall.
const ghost = (x, y, s, { happy = true, held = '', lean = 0 } = {}) => `<g transform="translate(${x} ${y}) scale(${s}) rotate(${lean})"><path d="M-110 0Q-130 -330 0 -330T110 0Q92 -36 72 0Q50 34 34 0Q16 -34 0 0Q-18 34 -36 0Q-54 -34 -72 0Q-92 32 -110 0Z" fill="#fff" ${st7}/><path d="M52 -312Q112 -250 106 -22Q96 -32 82 -14Q92 -220 52 -312Z" fill="#cdbcf0"/>
  <path d="M-96 -236Q0 -270 96 -236L102 -204Q0 -238 -102 -204Z" fill="${RED}" ${st7}/><path d="M98 -224l52 -26 -8 34 22 26 -60 -8z" fill="${RED}" ${st7}/><circle cy="-234" r="13" fill="#fff"/>
  ${happy ? '<path d="M-50 -160q17 -26 34 0M16 -160q17 -26 34 0" fill="none" stroke="#14121c" stroke-width="10" stroke-linecap="round"/>' : '<ellipse cx="-32" cy="-164" rx="13" ry="20" fill="#14121c"/><ellipse cx="32" cy="-164" rx="13" ry="20" fill="#14121c"/>'}<path d="M-20 -128Q0 -98 20 -128Z" fill="#14121c"/><ellipse cx="-66" cy="-130" rx="17" ry="10" fill="#ff9fb0"/><ellipse cx="64" cy="-130" rx="17" ry="10" fill="#ff9fb0"/>
  <path d="M-92 -96Q-60 -50 -24 -62M92 -96Q60 -50 24 -62" fill="none" stroke="${INK}" stroke-width="44" stroke-linecap="round"/><path d="M-92 -96Q-60 -50 -24 -62M92 -96Q60 -50 24 -62" fill="none" stroke="#fff" stroke-width="30" stroke-linecap="round"/><g transform="translate(0 -62)">${held}</g></g>`;
const bowl = (s, c = '#f0a92e') => `<g transform="scale(${s})"><path d="M-62 -34q16 -38 40 -8t40 -6 46 10" fill="#ffe29a" ${st7}/><path d="M-36 -40q-20 -50 0 -90M0 -46q-20 -46 2 -96M34 -40q-16 -46 4 -84" fill="none" stroke="#fff" stroke-width="10" stroke-linecap="round" opacity=".8"/><path d="M20 -40L96 -130M34 -36L112 -118" ${st7}/><circle cx="-20" cy="-38" r="15" fill="#fff" ${st7}/><circle cx="-20" cy="-38" r="6" fill="#ffb52e"/><path d="M-82 -32H82Q76 44 30 48H-30Q-76 44 -82 -32Z" fill="${c}" ${st7}/><path d="M-76 -8H76" stroke="#fff" stroke-width="9"/></g>`;
const lantern = (x, y, s, c = RED) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 -300V-70" ${st7}/><ellipse rx="72" ry="64" fill="${c}" ${st7}/><path d="M-30 -58Q-52 0 -30 58M30 -58Q52 0 30 58M0 -64V64" fill="none" stroke="#ffd873" stroke-width="6"/><path d="M-30 -74H30V-54H-30ZM-30 54H30V74H-30Z" fill="#14121c"/><path d="M0 74v44" stroke="#ffd873" stroke-width="8"/></g>`;
// A cat with a ship. Origin at the chin.
const cat = (x, y, s, { mouth = 'grin' } = {}) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-130 260Q-150 40 -60 0H60Q150 40 130 260Z" fill="#2b3a67" ${st7}/><path d="M-50 4L0 130 50 4Z" fill="#fff" ${st7}/><path d="M-34 48H34M-22 80H22" stroke="${RED}" stroke-width="13"/><path d="M-104 90l56 -22M104 90l-56 -22" stroke="#ffd873" stroke-width="12"/>
  <path d="M-122 -110L-136 -236 -52 -190ZM122 -110L136 -236 52 -190Z" fill="#f08a34" ${st7}/><path d="M0 24C-90 24 -140 -30 -136 -96S-70 -200 0 -200 132 -160 136 -96 90 24 0 24Z" fill="#f08a34" ${st7}/><path d="M0 18C-50 18 -72 -8 -66 -36S-20 -66 0 -52 60 -64 66 -36 50 18 0 18Z" fill="#fff3e0"/><path d="M-128 -60l42 8M-126 -30l44 -4M128 -60l-42 8M126 -30l-44 -4" stroke="#b9551b" stroke-width="12" stroke-linecap="round"/>
  <path d="M-16 -62H16L0 -42Z" fill="#14121c"/>${mouth === 'grin' ? `<path d="M-44 -30Q0 2 44 -30Q30 12 0 12T-44 -30Z" fill="#8f1f2c" ${st7}/><path d="M-30 -22l10 15 9 -10z" fill="#fff"/>` : `<path d="M-24 -18Q-10 -32 0 -42Q10 -32 24 -18" fill="none" ${st7}/>`}
  <ellipse cx="56" cy="-92" rx="24" ry="28" fill="#ffe873" ${st7}/><ellipse cx="54" cy="-90" rx="7" ry="20" fill="#14121c"/><path d="M-96 -112Q-56 -138 -22 -108Q-24 -60 -58 -58Q-94 -64 -96 -112Z" fill="#14121c"/><path d="M-132 -130L-20 -114 130 -150" fill="none" stroke="#14121c" stroke-width="12"/>
  <path d="M-196 -168Q-150 -190 -118 -262Q-60 -330 0 -330T118 -262Q150 -190 196 -168Q100 -136 0 -148T-196 -168Z" fill="#26222f" ${st7}/><path d="M-192 -166Q-90 -196 0 -192T192 -166" fill="none" stroke="#ffd873" stroke-width="12"/><g fill="#fff"><ellipse cy="-236" rx="25" ry="20"/><circle cx="-31" cy="-264" r="10"/><circle cx="-11" cy="-278" r="11"/><circle cx="12" cy="-278" r="11"/><circle cx="32" cy="-264" r="10"/></g></g>`;
// A pig in a very fast car, seen from the side. Origin at the ground, centre.
const hog = (x, y, s, { lean = 0 } = {}) => { const wheel = (cx, r) => `<g transform="translate(${cx} ${-r})"><circle r="${r}" fill="#26222f" ${st7}/><circle r="${r * .56}" fill="#dfe6ea" ${st7}/><circle r="${r * .16}" fill="#14121c"/><path d="M0 ${-r * .5}V${r * .5}M${-r * .5} 0H${r * .5}" stroke="#14121c" stroke-width="7"/></g>`;
  return `<g transform="translate(${x} ${y}) scale(${s}) rotate(${lean})"><path d="M-250 -190H-180L-170 -120H-262Z" fill="#1f6fb2" ${st7}/>
  <g transform="translate(-26 -196)"><path d="M-64 60Q-70 -20 -40 -40H46Q70 -10 66 60Z" fill="#fff" ${st7}/><path d="M-42 -36Q0 -8 48 -36L54 -12Q0 16 -50 -10Z" fill="#ffd873" ${st7}/><path d="M-42 -26Q-100 -60 -150 -34Q-128 -20 -148 2Q-96 -6 -46 -8Z" fill="#ffd873" ${st7}/>
   <path d="M-52 -128L-78 -190 -14 -166ZM50 -134L66 -192 12 -166Z" fill="#f49bb0" ${st7}/><ellipse cy="-94" rx="82" ry="74" fill="#ffb3c4" ${st7}/><path d="M-82 -104Q-78 -170 0 -172T84 -108Q40 -128 0 -126T-82 -104Z" fill="${RED}" ${st7}/><path d="M-8 -170Q4 -174 18 -170L22 -126H-4Z" fill="#fff"/><path d="M4 -124Q50 -130 82 -110Q84 -76 50 -72Q14 -72 4 -124Z" fill="#a9e4f2" ${st7}/><ellipse cx="48" cy="-98" rx="8" ry="13" fill="#14121c"/><ellipse cx="78" cy="-58" rx="30" ry="24" fill="#f78aa3" ${st7}/><ellipse cx="72" cy="-58" rx="5" ry="9" fill="#14121c"/><ellipse cx="90" cy="-58" rx="5" ry="9" fill="#14121c"/><path d="M22 -38Q44 -24 62 -32" fill="none" ${st7}/></g>
  <path d="M-236 -60Q-240 -142 -170 -146H-110Q-80 -112 -20 -112H60Q150 -112 250 -66V-40H-236Z" fill="#2389d3" ${st7}/><path d="M-226 -66H246V-44H-230Z" fill="#155e97"/><circle cx="96" cy="-78" r="27" fill="#fff" ${st7}/><text class="x" x="94" y="-64" font-size="42" text-anchor="middle" fill="${INK}">5</text><path d="M42 -120L70 -176" stroke="#14121c" stroke-width="12"/><path d="M-246 -84h-44v24h44z" fill="#9aa6b4" ${st7}/>${wheel(-160, 64)}${wheel(176, 52)}</g>`; };
const flame = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 -20Q-90 -60 -190 -16Q-120 -10 -150 14Q-80 8 -100 34Q-40 34 0 20Z" fill="#f0662e" ${st7}/><path d="M0 -10Q-60 -26 -100 -4Q-50 4 0 10Z" fill="#ffe873"/></g>`;
const dust = (x, y, s, c = '#fff') => cloud(x, y, s, c);
const speed = (w, h, n, seed, c) => { const r = rnd(seed); let s = ''; for (let i = 0; i < n; i++) { const y = r() * h, l = 120 + r() * 500, x = r() * w; s += `<path d="M${x} ${y}h${l}" stroke="${c}" stroke-width="${3 + r() * 9}" stroke-linecap="round" opacity=".7"/>`; } return s; };
const road = (w, h, y) => `<rect y="${y}" width="${w}" height="${h}" fill="#57506a"/><path d="M0 ${y}H${w}" stroke="${INK}" stroke-width="8"/><path d="M-40 ${y + (h - y) * .55}H${w}" stroke="#fff" stroke-width="14" stroke-dasharray="110 80"/>`;
const ship = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 -40V-360M-120 -50V-250M110 -50V-270" ${st7} stroke-width="14"/><path d="M8 -350Q120 -270 8 -150ZM-112 -244Q-20 -180 -112 -96ZM118 -262Q210 -190 118 -96Z" fill="#fff" ${st7}/><path d="M0 -360l-70 -24 70 -24z" fill="#26222f" ${st7}/><path d="M-230 -60Q0 -20 230 -72L190 50H-170Z" fill="#8d4b32" ${st7}/><path d="M-206 -26Q0 8 216 -36" fill="none" stroke="#ffd873" stroke-width="10"/></g>`;

const issues = {
  'moonkeeper-1': pages,
  'moonkeeper-2': [
    `${sky(W, H, '#ff7f4d', '#ffd08a')}<circle cx="550" cy="830" r="330" fill="#fff0b8"/><circle cx="550" cy="830" r="400" fill="#fff0b8" opacity=".3"/>${cloud(40, 620, 1.5, '#ffb07a')}${cloud(800, 700, 1.3, '#ffb07a')}${wave(W, 1130, 600, 26, '#e0526b')}${wave(W, 1230, 600, 30, '#b93a62')}
     <path d="M40 1460Q240 1240 560 1240T1070 1460Q560 1560 40 1460Z" fill="#ffe2a0" ${st7}/>${palm(250, 1340, 1.5)}${bot(600, 1380, 1.5, { mood: 'happy', armL: 60, armR: -120, scarf: 0, tint: '#ffd873', held: `<path d="M-30 -20H30L20 44H-20Z" fill="#fff" ${st7}/><path d="M-28 0H28" stroke="#8fdcec" stroke-width="20"/><path d="M6 -20L26 -66" ${st7}/>` })}${wave(W, 1500, 200, 24, '#8f2c5a')}
     <text class="x" x="550" y="270" font-size="236" text-anchor="middle" textLength="990" lengthAdjust="spacingAndGlyphs" fill="#fff" stroke="#8f2c5a" stroke-width="30" paint-order="stroke" stroke-linejoin="round">MOONKEEPER</text>${num(2, 944, 420, '#ffd873')}
     ${text('Night off!', 70, 420, 92, `class="x" fill="#fff" stroke="#8f2c5a" stroke-width="18" paint-order="stroke" stroke-linejoin="round"`)}`,
    panel(box(50, 50, 1000, 620), (w, h) => sky(w, h, '#ff9a5c', '#ffe0a0') + `<circle cx="760" cy="330" r="130" fill="#fff6cf"/>` + wave(w, 430, 400, 18, '#e0526b') + `<path d="M0 ${h}V520Q300 440 620 500T${w} 560V${h}Z" fill="#ffe2a0" ${st7}/>` + palm(150, 560, 1.1) + bot(520, 580, 1, { mood: 'happy', armL: 130, armR: -130, scarf: 0 }), cap('One night off. Just one.', 74, 74, 372)) +
    panel(box(50, 698, 560, 902), (w, h) => `<rect width="${w}" height="${h}" fill="#ffc46b"/>${rays(w / 2, 600, 1100, 18, '#fff', .3)}` + bot(w / 2, h + 190, 2, { look: [12, -12], armL: 20, armR: -20, scarf: 0 }), say('Did I leave\nit on?', 280, 850, 190, 92, 300, 1060, 48)) +
    panel(box(638, 698, 412, 437), (w, h) => sky(w, h, '#2a2468', '#a64f97') + stars(w, h, 40, 5) + moon(w / 2, 220, 112)) +
    panel(box(638, 1163, 412, 437), (w, h) => `<rect width="${w}" height="${h}" fill="#e0526b"/>` + bot(w / 2, h + 120, 1.3, { mood: 'flat', scarf: 0 }), cap('It was fine.', 662, 1187, 200)),
  ],
  'ghost-noodle-1': [
    `${sky(W, H, '#5a2d9c', '#c65bb8')}${rays(550, 1000, 1500, 20, '#fff', .07)}${lantern(150, 560, 1.15)}${lantern(960, 640, 1.3)}${lantern(330, 470, .7, '#f0a92e')}${lantern(790, 480, .75, '#f0a92e')}
     ${ghost(550, 1290, 2.25, { held: bowl(1.15) })}<path d="M-10 1270H1110V1660H-10Z" fill="#3a1a5e" ${st7}/><path d="M-10 1270H1110V1326H-10Z" fill="#f0a92e" ${st7}/>${[140, 410, 690, 960].map(x => `<g transform="translate(${x} 1540)"><path d="M0 0V130" ${st7} stroke-width="18"/><ellipse rx="92" ry="30" fill="${RED}" ${st7}/></g>`).join('')}
     ${logo('Ghost', 220, 250, 'SH', '#fff', '#d9408f', 'transform="translate(-20 10) rotate(-4 550 200)"')}${logo('Noodle', 410, 230, 'SH', '#ffe873', '#d9408f', 'transform="translate(10 10) rotate(-4 550 400)"')}${num(1, 985, 1450, '#fff')}`,
    panel(box(50, 50, 1000, 500), (w, h) => sky(w, h, '#3a1a6e', '#8a3fa8') + city(w, h + 20, 220, 15, '#2a1250', '#ffd873') + moon(820, 120, 70) + `<path d="M300 ${h}V250H720V${h}Z" fill="#5b2a80" ${st7}/><path d="M270 250H750L720 180H300Z" fill="${RED}" ${st7}/><rect x="350" y="310" width="320" height="110" fill="#ffd873" ${st7}/>` + lantern(290, 330, .4) + lantern(732, 330, .4), cap('Open from midnight\nuntil nobody is scared.', 74, 74, 372)) +
    panel([[50, 578], [590, 578], [500, 1600], [50, 1600]], (w, h) => `<rect width="${w}" height="${h}" fill="#f4a3c0"/>${rays(260, 620, 1000, 18, '#fff', .3)}` + ghost(250, 900, 1.5, { held: bowl(1) }), say('Extra\nspooky?', 300, 720, 150, 86, 300, 920, 50)) +
    panel([[622, 578], [1050, 578], [1050, 1600], [532, 1600]], (w, h) => `<rect width="${w}" height="${h}" fill="#4b2a8a"/>` + stars(w, h, 30, 9, '#c9a8ff') + `<g transform="translate(300 1000)"><path d="M-130 60Q-120 -190 20 -200T160 60Z" fill="#62b6a4" ${st7}/><circle cy="-270" cx="16" r="106" fill="#e8b48c" ${st7}/><path d="M-94 -280Q-100 -392 16 -392T126 -280Q60 -330 16 -316T-94 -280Z" fill="#3b2420" ${st7}/><ellipse cx="-20" cy="-262" rx="10" ry="18" fill="#14121c"/><ellipse cx="46" cy="-262" rx="10" ry="18" fill="#14121c"/><ellipse cx="14" cy="-206" rx="18" ry="22" fill="#8f1f2c" ${st7}/></g>`, sfx('SLURP!', 820, 760, 120, -8, '#ffe873')),
  ],
  'captain-claw-3': [
    `${sky(W, H, '#8f1422', '#e8402f')}${rays(550, 900, 1600, 24, '#ffd873', .2)}${ship(190, 1180, 1.05)}${wave(W, 1230, 500, 34, '#0f6f78')}${cat(600, 1190, 2)}${wave(W, 1470, 300, 30, '#12949a')}${wave(W, 1550, 300, 30, '#0c4f5c')}
     ${logo('Captain', 190, 190, 'PI', '#fff', INK)}${logo('CLAW', 440, 290, 'PI', '#ffd873', INK)}${num(3, 120, 560, '#fff')}${text('Nine lives.\nOne ship.', 1040, 1516, 66, `class="x" text-anchor="end" fill="#fff" stroke="${INK}" stroke-width="14" paint-order="stroke" stroke-linejoin="round"`)}`,
    panel(box(50, 50, 480, 760), (w, h) => sky(w, h, '#1d9aa6', '#c5f1ee') + cloud(20, 120, 1.6, '#fff') + ship(w / 2, 560, .95) + wave(w, 580, 300, 22, '#0f6f78') + wave(w, 660, 300, 22, '#0c4f5c'), cap('Day forty. Still\nno fish.', 74, 74, 250)) +
    panel(box(558, 50, 492, 760), (w, h) => `<rect width="${w}" height="${h}" fill="#f2c14e"/>${rays(w / 2, 480, 900, 16, '#fff', .3)}` + cat(w / 2, 600, 1.3, { mouth: 'sad' }), say('Turn the\nship around.', 800, 156, 196, 82, 810, 290, 44)) +
    panel(box(50, 838, 1000, 762), (w, h) => sky(w, h, '#e8402f', '#ffc46b') + `<circle cx="720" cy="300" r="170" fill="#fff0b8"/>` + wave(w, 440, 500, 26, '#0f6f78') + `<path d="M560 470Q640 180 800 220Q960 250 930 470Z" fill="#2b3a67" ${st7}/><path d="M700 222L760 90 800 222Z" fill="#2b3a67" ${st7}/><circle cx="650" cy="380" r="26" fill="#ffe873" ${st7}/><circle cx="644" cy="382" r="9" fill="#14121c"/>` + wave(w, 456, 400, 20, '#0c4f5c') + cat(250, 640, 1.15), sfx('FISH!', 420, 1000, 150, -7, '#ffe873')),
  ],
  'road-hog-5': [
    `${sky(W, H, '#ffcf1f', '#fff0a0')}${rays(480, 950, 1700, 26, '#fff', .45)}${speed(W, 1150, 26, 4, '#f08a34')}${road(W, H, 1270)}${flame(150, 1268, 1.5)}${dust(-60, 1290, 1.3)}${hog(600, 1410, 1.75, { lean: -7 })}${dust(20, 1440, 1)}
     ${logo('ROAD', 230, 250, 'BU', RED, '#fff', 'transform="rotate(-3 550 200)"')}${logo('HOG', 470, 270, 'BU', RED, '#fff', 'transform="rotate(-3 550 400)"')}${num(5, 130, 620, '#fff')}`,
    panel([[50, 50], [1050, 50], [1050, 470], [50, 560]], (w, h) => sky(w, h, '#7ad0ea', '#e8f9fd') + cloud(100, 60, 1.3, '#fff') + cloud(620, 40, 1.6, '#fff') + speed(w, 300, 10, 8, '#fff') + road(w, h, 330) + flame(310, 352, .7) + hog(520, 400, .86), sfx('VRRRM', 850, 190, 120, -5, '#ffe873')) +
    panel([[50, 592], [1050, 502], [1050, 1070], [50, 1070]], (w, h) => `<rect width="${w}" height="${h}" fill="#f08a34"/>${rays(480, 400, 1100, 20, '#fff', .25)}` + hog(440, 760, 2.1), say('Hold my\nacorn.', 836, 690, 156, 82, 660, 790, 46)) +
    panel(box(50, 1100, 1000, 500), (w, h) => sky(w, h, '#ffcf1f', '#fff0a0') + road(w, h, 340) + `<path d="M150 380V60H640V380" fill="none" stroke="${INK}" stroke-width="22"/><path d="M150 60H640V140H150Z" fill="#fff" ${st7}/>${Array.from({ length: 14 }, (_, i) => `<rect x="${150 + i * 35}" y="${60 + (i % 2) * 40}" width="35" height="40" fill="${INK}"/>`).join('')}` + flame(560, 378, .8) + hog(790, 430, .9, { lean: -4 }) + dust(300, 380, 1), cap('Won by a snout.', 74, 1530, 258)),
  ],
};

const font = f => `url(data:font/woff2;base64,${readFileSync(f).toString('base64')})`;
const css = `<style>@font-face{font-family:BC;font-weight:900;src:${font('fonts/barlow-condensed-latin-900-italic.woff2')}}@font-face{font-family:BC;font-weight:700;src:${font('fonts/barlow-condensed-latin-700-normal.woff2')}}@font-face{font-family:SH;src:${font('tools/fonts/shrikhand-latin-400-normal.woff2')}}@font-face{font-family:BU;src:${font('tools/fonts/bungee-latin-400-normal.woff2')}}@font-face{font-family:PI;src:${font('tools/fonts/pirata-one-latin-400-normal.woff2')}}body{margin:0}svg{display:block}.c{font:700 1px BC;fill:${INK}}.x{font:900 1px BC}</style>`;
const fix = s => s.replace(/<text([^>]*?)font-size="([\d.]+)"/g, '<text$1style="font-size:$2px"');
// The icon: a long box seen from the front, with covers standing in it.
const icon = pad => `<svg width="512" height="512" viewBox="0 0 512 512"><rect width="512" height="512" fill="#ffcf1f"/><g transform="translate(256 256) scale(${pad}) translate(-256 -256)"><g stroke="${INK}" stroke-width="14" stroke-linejoin="round"><path d="M150 46H362V300H150Z" fill="#8a4fc4"/><path d="M128 88H384V330H128Z" fill="#1fa4c4"/><path d="M104 134H408V400H104Z" fill="${RED}"/></g><clipPath id="ic"><path d="M111 141H401V320H111Z"/></clipPath><g clip-path="url(#ic)">${rays(256, 260, 300, 14, '#fff', .2)}${bot(256, 404, .86, { look: [0, -4] })}</g>
  <path d="M52 300H460L446 470H66Z" fill="#fff" stroke="${INK}" stroke-width="14" stroke-linejoin="round"/><path d="M52 300H460L458 326H54Z" fill="#c9975c" stroke="${INK}" stroke-width="10" stroke-linejoin="round"/><rect x="186" y="366" width="140" height="48" rx="24" fill="${INK}"/></g></svg>`;

const b = await chromium.launch();
const shot = async (svg, w, h, opts) => { const p = await b.newPage({ viewport: { width: w, height: h } }); await p.setContent(css + svg); await p.evaluate(() => document.fonts.ready); await p.screenshot(opts); await p.close(); };
rmSync('sample', { recursive: true, force: true });
await Promise.all(Object.entries(issues).map(async ([name, list]) => {
  mkdirSync(`sample/${name}`, { recursive: true });
  for (let i = 0; i < list.length; i++) await shot(`<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="#fff"/>${fix(list[i])}</svg>`, W, H, { path: `sample/${name}/${i + 1}.jpg`, type: 'jpeg', quality: 86 });
}));
await Promise.all([['icon-180', 180, 1], ['icon-192', 192, 1], ['icon-512', 512, 1], ['maskable-512', 512, .74]].map(([n, size, pad]) =>
  shot(fix(icon(pad)).replace('width="512" height="512" viewBox', `width="${size}" height="${size}" viewBox`), size, size, { path: `icons/${n}.png` })));
await b.close();

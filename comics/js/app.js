// The library, details, settings, adding files.
import * as db from './db.js';
import { importFiles, addSamples, cleanUp } from './import.js';
import * as reader from './reader.js';

const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(k => k != null && k !== false)); return e; };
const svg = (d, fill) => { const t = document.createElement('template'); t.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"${fill ? ' class="fill"' : ''}>${d}</svg>`; return t.content.firstChild; };
const DOTS = '<circle cx="5" cy="12" r="2.4"/><circle cx="12" cy="12" r="2.4"/><circle cx="19" cy="12" r="2.4"/>';
const byNumber = new Intl.Collator('en', { numeric: true }).compare;

let issues = [], settings = { sort: 'read' }, covers = new Map(), current = null, prompt = null;
const framed = (() => { try { return self !== top; } catch { return true; } })();
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const saveSettings = () => db.put('meta', settings, 'settings').catch(console.error);

const label = i => i.series + (i.number ? ` #${i.number}` : '');
const keyOf = i => i.series.trim().toLowerCase();
const inOrder = (a, b) => byNumber(a.number || '', b.number || '') || byNumber(a.title || '', b.title || '') || a.added - b.added;
const plural = (k, w) => `${k} ${w}${k === 1 ? '' : 's'}`;
const byId = id => issues.find(i => i.id === id);

async function art(id) {
  if (!covers.has(id)) { const b = await db.get('art', [id, 'cover']).catch(() => null); if (!covers.has(id)) covers.set(id, b ? URL.createObjectURL(b) : ''); }
  return covers.get(id);
}
function forget(id) { const u = covers.get(id); if (u) URL.revokeObjectURL(u); covers.delete(id); }
function picture(issue) { const i = el('img', { alt: '' }); art(issue.id).then(u => { i.src = u; }); return i; }

// ---- the library --------------------------------------------------------

async function refresh() { issues = await db.all('issues'); render(); }

function render() {
  const empty = !issues.length, now = $('now'), going = issues.filter(i => i.lastRead && !i.finished).sort((a, b) => b.lastRead - a.lastRead)[0];
  $('find').hidden = issues.length < 2; if (issues.length < 2 && !$('search').hidden) search(false);
  now.hidden = !going || !$('search').hidden;
  if (going) {
    const done = el('i'); done.style.width = (going.page + 1) / going.count * 100 + '%';
    const b = el('button', { onclick: () => read(going) }, picture(going), el('span', {}, el('small', { textContent: 'Continue reading' }), el('b', { textContent: label(going) }), el('small', { textContent: `Page ${going.page + 1} of ${going.count}` }), el('span', { className: 'line' }, done)));
    now.replaceChildren(b);
  }
  if (empty) $('shelves').replaceChildren(el('div', { className: 'empty' }, el('h2', { textContent: 'No comics yet' }), el('p', { textContent: 'Add .cbz, .cbr or .pdf files, or a set of images.' }), el('button', { className: 'main', textContent: 'Add comics', onclick: () => $('files').click() }),
    el('button', { className: 'plain', textContent: 'Try the samples', onclick: async e => { e.target.disabled = true; await addSamples().catch(() => toast([['The samples could not be loaded.', 'Check your connection and try again.']])); refresh(); } })));
  else shelves();
}

// Series first, in the chosen order, then the single issues together.
function groups(list) {
  const map = new Map(); for (const i of list) { const k = keyOf(i); map.has(k) ? map.get(k).push(i) : map.set(k, [i]); }
  const best = (g, f) => Math.max(...g.map(f)), rank = { name: (a, b) => byNumber(a[0].series, b[0].series), added: (a, b) => best(b, i => i.added) - best(a, i => i.added), read: (a, b) => best(b, i => i.lastRead || i.added) - best(a, i => i.lastRead || i.added) }[settings.sort];
  const all = [...map.values()].map(g => g.sort(inOrder)).sort(rank), many = all.filter(g => g.length > 1).map(g => ({ name: g[0].series, list: g })), lone = all.filter(g => g.length === 1).flat();
  if (lone.length) many.push({ name: many.length ? 'Single issues' : 'All comics', list: lone, lone: true });
  return many;
}

function shelves() {
  if (!issues.length) return;
  const typed = $('search').value.trim(), q = typed.toLowerCase(), found = issues.filter(i => !q || `${label(i)} ${i.title || ''} ${i.year || ''}`.toLowerCase().includes(q));
  $('shelves').replaceChildren(...(found.length ? groups(found).map(g => el('section', {}, el('h2', {}, g.name, el('span', { textContent: g.list.length })), el('div', { className: 'grid' }, ...g.list.map(i => {
    const c = el('button', { className: 'cov', onclick: () => read(i) }, picture(i));
    c.setAttribute('aria-label', `Read ${label(i)}`);
    if (i.lastRead && !i.finished) { const f = el('i'); f.style.width = (i.page + 1) / i.count * 100 + '%'; c.append(el('span', { className: 'line' }, f)); }
    const more = el('button', { className: 'ic', onclick: () => details(i) }, svg(DOTS, true)); more.setAttribute('aria-label', `Details for ${label(i)}`);
    return el('div', {}, c, el('div', { className: 'cap' }, el('span', {}, g.lone ? label(i) : i.number ? `#${i.number}` : i.title || i.series, i.finished && el('small', { textContent: 'Read' })), more));
  })))) : [el('p', { className: 'none', textContent: `No results for “${typed}”` })]));
}

function search(open) { $('search').hidden = !open; $('find').setAttribute('aria-expanded', open); $('search').value = ''; if (open) $('search').focus(); render(); }
$('find').onclick = () => search($('search').hidden);
$('search').oninput = shelves; $('search').onkeydown = e => { if (e.key === 'Escape') search(false); };
$('sort').onchange = e => { settings.sort = e.target.value; saveSettings(); shelves(); };

// ---- reading ------------------------------------------------------------

function read(issue) {
  current = issue; document.body.style.overflow = 'hidden';
  reader.open(issue, settings, { label, saveSettings, endCard, exit: leave });
  if (!history.state?.reading) try { history.pushState({ reading: true }, ''); } catch { /* back button just won't close it */ }
}
// The phone's back button and the app's own both end up here.
function leave() { history.state?.reading ? history.back() : shut(); }
async function shut() { if (!current) return; current = null; await reader.close(); document.body.style.overflow = ''; refresh(); }
addEventListener('popstate', () => { if (!$('editor').hidden) { $('e-cancel').click(); history.pushState({ reading: true }, ''); } else shut(); });
$('close').onclick = leave;

function endCard(issue) {
  const run = issues.filter(i => keyOf(i) === keyOf(issue)).sort(inOrder), next = run[run.findIndex(i => i.id === issue.id) + 1];
  const back = el('button', { className: next ? 'plain' : 'main', textContent: 'Back to library', onclick: leave });
  if (!next) return el('div', { className: 'end' }, el('h2', { textContent: 'The end' }), picture(issue), el('p', { textContent: `You finished ${label(issue)}.` }), back);
  return el('div', { className: 'end' }, el('h2', { textContent: 'Up next' }), picture(next), el('p', { textContent: label(next) }),
    el('button', { className: 'main', textContent: 'Read next', onclick: async () => { await reader.close(); await refresh(); read(byId(next.id)); } }), back);
}

// ---- details ------------------------------------------------------------

function details(i) {
  const d = $('details'), field = (id, text, value) => el('label', { className: 'field' }, text, el('input', { id, value: value || '', autocomplete: 'off' }));
  const dir = el('select', { id: 'f-dir' }, el('option', { value: '', textContent: 'Left to right' }), el('option', { value: '1', textContent: 'Right to left (manga)' })); dir.value = i.rtl ? '1' : '';
  const keep = async (extra = {}) => { await db.patchIssue(i.id, { series: $('f-series').value.trim() || i.series, number: $('f-number').value.trim().replace(/^#/, ''), title: $('f-title').value.trim(), rtl: !!dir.value, ...extra }); await refresh(); };
  const act = (textContent, fn) => el('button', { className: 'plain', textContent, onclick: async () => { await fn(); d.close(); } });
  const del = el('button', { className: 'plain del', textContent: 'Delete' });
  del.onclick = async () => { if (!del.sure) { del.sure = true; del.className = 'plain del sure'; del.textContent = 'Tap again to delete'; return; } await db.removeIssue(i.id); forget(i.id); d.close(); refresh(); };
  d.replaceChildren(el('div', { className: 'dhead' }, picture(i), el('div', {}, el('h2', { id: 'details-title', textContent: label(i) }), el('p', { textContent: `${plural(i.count, 'page')}, ${size(i.size)}` }), i.year && el('p', { textContent: i.year }))),
    field('f-series', 'Series', i.series), el('div', { className: 'pair' }, field('f-number', 'Issue', i.number), field('f-title', 'Title', i.title)), el('label', { className: 'field' }, 'Reading direction', dir),
    el('div', { className: 'acts' }, el('button', { className: 'main wide', textContent: 'Save', onclick: async () => { await keep(); d.close(); } }),
      i.lastRead && act('Start over', async () => { await keep({ page: 0, panel: 0, finished: false }); setTimeout(() => read(byId(i.id))); }),
      act(i.finished ? 'Mark unread' : 'Mark as read', () => keep(i.finished ? { finished: false, page: 0, panel: 0, lastRead: 0 } : { finished: true, lastRead: Date.now() })), act('Cancel', () => {}), del));
  d.showModal(); d.scrollTop = 0; d.querySelector('.main').focus({ preventScroll: true });
}
const size = b => b > 1e9 ? `${(b / 1e9).toFixed(1)} GB` : b > 1e6 ? `${Math.round(b / 1e6)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`;
for (const d of document.querySelectorAll('dialog')) d.addEventListener('click', e => { const r = d.getBoundingClientRect(), out = e.target === d && (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right); if (out && e.detail || e.target.closest?.('[data-close]')) d.close(); });

// ---- settings -----------------------------------------------------------

async function dropSamples() { for (const i of issues.filter(i => i.sample)) { await db.removeIssue(i.id); forget(i.id); } await refresh(); }
$('open-settings').onclick = () => {
  for (const k of ['whole', 'hide', 'panel', 'rtl']) $('set-' + k).checked = !!settings[k];
  markLook();
  const at = $('install'); at.replaceChildren(); $('sort').value = settings.sort; $('no-samples').hidden = !issues.some(i => i.sample);
  if (framed) at.append(el('p', { textContent: 'This is the preview copy. Its comics stay in this browser only, and the browser may clear them.' }));
  else if (!standalone) at.append(prompt ? el('button', { className: 'main wide', textContent: 'Install on this phone', onclick: async () => { prompt.prompt(); prompt = null; at.replaceChildren(); } })
    : el('p', { textContent: /iPhone|iPad|Macintosh/.test(navigator.userAgent) ? 'To keep Longbox as an app, tap the Share button in Safari, then “Add to Home Screen”. Add your comics after that: the installed app has its own library.' : 'To keep Longbox as an app, open your browser’s menu and choose “Add to Home screen” or “Install app”.' }));
  $('space').textContent = `${plural(issues.length, 'comic')}, about ${size(issues.reduce((a, i) => a + i.size, 0))}, stored on this device. Keep your original files: nothing here is backed up.`;
  $('settings').showModal();
};
const markLook = () => { for (const b of $('look').children) b.setAttribute('aria-pressed', b.dataset.look === (settings.look || 'auto')); };
$('look').onclick = e => { const v = e.target.dataset.look; if (!v || e.target === $('look')) return; settings.look = v; window.look(v); markLook(); saveSettings(); };
$('no-samples').onclick = async () => { await dropSamples(); $('settings').close(); };
for (const k of ['whole', 'hide', 'panel', 'rtl']) $('set-' + k).onchange = e => { settings[k] = e.target.checked; saveSettings(); };
addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt = e; });

// ---- adding files -------------------------------------------------------

const tray = $('tray'); let trayTimer, busy = false;
function toast(lines, sticky, ...buttons) {
  clearTimeout(trayTimer); tray.hidden = false;
  tray.replaceChildren(...lines.map(([a, b]) => el('p', {}, a, b && el('small', { textContent: b }))));
  if (sticky) tray.append(el('div', { className: 'b' }, ...buttons, el('button', { className: 'plain', textContent: 'Close', onclick: () => { tray.hidden = true; } }))); else trayTimer = setTimeout(() => { tray.hidden = true; }, 3000);
}

async function add(files) {
  files = [...files]; if (!files.length || busy) return;
  busy = true; $('add').disabled = true; navigator.storage?.persist?.().catch(() => {});
  const failed = [], added = []; let k = 0, total, bar;
  await importFiles(files, {
    start(f, of) { total = of; k++; bar = el('i'); bar.style.width = '0'; clearTimeout(trayTimer); tray.hidden = false; tray.replaceChildren(el('p', {}, f, el('small', { textContent: total > 1 ? `File ${k} of ${total}` : 'Opening' })), el('div', { className: 'gauge' }, bar)); },
    progress(at, of) { bar.style.width = at / of * 100 + '%'; tray.querySelector('small').textContent = (total > 1 ? `File ${k} of ${total}, page` : 'Page') + ` ${at} of ${of}`; },
    async done(issue) { added.push(issue); if (settings.rtl && issue.rtl === undefined) await db.patchIssue(issue.id, { rtl: true }); if (!current) await refresh(); },
    fail(f, why) { failed.push([f, why]); },
  }).catch(e => failed.push(['Something went wrong', e.message]));
  busy = false; $('add').disabled = false; if (current) issues = await db.all('issues');
  const ok = added.length && [added.length === 1 ? `Added ${label(added[0])}` : `Added ${added.length} comics`], samples = added.length && issues.some(i => i.sample);
  if (failed.length || samples) toast([...(ok ? [ok] : []), ...failed], true, samples && el('button', { className: 'plain', textContent: 'Remove samples', onclick: () => { tray.hidden = true; dropSamples(); } })); else toast([ok]);
  if (added.length === 1 && added[0].series === 'Untitled' && !current) details(byId(added[0].id));
}
$('add').onclick = () => $('files').click();
$('files').onchange = async e => { const f = [...e.target.files]; await add(f); e.target.value = ''; };
addEventListener('dragover', e => { e.preventDefault(); if (e.dataTransfer.types.includes('Files')) $('drop').hidden = false; });
addEventListener('dragleave', e => { if (!e.relatedTarget) $('drop').hidden = true; });
addEventListener('drop', e => { e.preventDefault(); $('drop').hidden = true; add(e.dataTransfer.files); });

// ---- start --------------------------------------------------------------

(async () => {
  try {
    settings = { ...settings, ...await db.get('meta', 'settings') };
    window.look(settings.look);
    await cleanUp(); issues = await db.all('issues');
    // First visit, or a library that still only holds the original single sample.
    if (settings.samples !== 2) { const first = !settings.started || (issues.length === 1 && issues[0].sample); Object.assign(settings, { started: true, samples: 2 }); await saveSettings(); if (first) { for (const i of issues) await db.removeIssue(i.id); await addSamples().catch(console.error); } }
    await refresh();
  } catch (e) {
    console.error(e); render();
    toast([['Longbox can’t store comics here.', 'This browser is blocking storage. Turn off private browsing, or open it in your normal browser.']], true);
  }
  if (!framed && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();

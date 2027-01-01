// The library: covers, search, details, settings, adding files.
import * as db from './db.js';
import { importFiles, addSample, cleanUp } from './import.js';
import * as reader from './reader.js';

const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(k => k != null && k !== false)); return e; };
const svg = (d, box = '0 0 24 24') => { const t = document.createElement('template'); t.innerHTML = `<svg viewBox="${box}" aria-hidden="true">${d}</svg>`; return t.content.firstChild; };
const DOTS = '<circle cx="12" cy="5" r="2.2"/><circle cx="12" cy="12" r="2.2"/><circle cx="12" cy="19" r="2.2"/>';
const BOX = '<g stroke="#14121c" stroke-width="5" stroke-linejoin="round"><path d="M70 96L250 60 290 84 110 124Z" fill="#14121c"/><path d="M112 40l92-19v92l-92 20z" fill="#fff"/><path d="M134 54l92-19v92l-92 20z" fill="#d93526"/><path d="M156 66l92-19v92l-92 20z" fill="#ffd873"/><path d="M70 96L110 124V210L70 178Z" fill="#dfe9ec"/><path d="M110 124L290 84V166L110 210Z" fill="#fff"/><path d="M178 142l44-10v16l-44 10z" fill="#14121c"/></g>';
const byNumber = new Intl.Collator('en', { numeric: true }).compare;
const SHOWN = 9;

let issues = [], settings = { sort: 'read' }, covers = new Map(), openSeries = new Set(), current = null, prompt = null;
const framed = (() => { try { return self !== top; } catch { return true; } })();
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const saveSettings = () => db.put('meta', settings, 'settings').catch(console.error);

const label = i => i.series + (i.number ? ` #${i.number}` : '');
const keyOf = i => i.series.trim().toLowerCase();
const inOrder = (a, b) => byNumber(a.number || '', b.number || '') || byNumber(a.title || '', b.title || '') || a.added - b.added;
const plural = (k, w) => `${k} ${w}${k === 1 ? '' : 's'}`;

async function art(id, kind = 'cover') {
  const key = id + kind;
  if (!covers.has(key)) { const b = await db.get('art', [id, kind]).catch(() => null); if (!covers.has(key)) covers.set(key, b ? URL.createObjectURL(b) : ''); }
  return covers.get(key);
}
function forget(id, kind) { const u = covers.get(id + kind); if (u) URL.revokeObjectURL(u); covers.delete(id + kind); }
function picture(issue, kind, alt) { const i = el('img', { alt }); art(issue.id, kind).then(async u => i.src = u || await art(issue.id)); return i; }

// ---- library ------------------------------------------------------------

async function refresh() { issues = await db.all('issues'); render(); }

function render() {
  const hero = $('hero');
  if (!issues.length) {
    hero.replaceChildren(el('div', { className: 'empty' }, svg(BOX, '50 10 260 210'), el('h2', { textContent: 'Your box is empty' }),
      el('p', { textContent: 'Add comic files from your phone: .cbz, .cbr, .pdf, or a set of images.' }),
      el('button', { className: 'solid red', textContent: 'Choose files', onclick: () => $('files').click() }),
      el('button', { textContent: 'Try the sample issue', onclick: async e => { e.target.disabled = true; await addSample().catch(() => toast([['The sample could not be loaded.', 'Check your connection and try again.']])); refresh(); } })));
  } else {
    const going = issues.filter(i => i.lastRead && !i.finished).sort((a, b) => b.lastRead - a.lastRead)[0];
    const it = going || [...issues].sort((a, b) => !!a.finished - !!b.finished || b.added - a.added)[0], pic = picture(it, going ? 'resume' : 'cover', '');
    pic.className = 'art';
    hero.replaceChildren(el('button', { className: 'now', onclick: () => read(it) }, pic, el('span', { className: 'cap' },
      el('b', { textContent: label(it) }), el('i', { textContent: going ? `Page ${it.page + 1} of ${it.count}` : it.title || plural(it.count, 'page') }), el('span', { className: 'go', textContent: going ? 'Continue' : 'Read' }))));
  }
  $('tools').hidden = issues.length < 2; $('sort').value = settings.sort;
  shelves();
}

function shelves() {
  const q = $('search').value.trim().toLowerCase(), groups = new Map();
  for (const i of issues) if (!q || `${label(i)} ${i.title || ''} ${i.year || ''}`.toLowerCase().includes(q)) { const k = keyOf(i); groups.has(k) ? groups.get(k).push(i) : groups.set(k, [i]); }
  const rank = { name: (a, b) => byNumber(a[0].series, b[0].series), added: (a, b) => newest(b, 'added') - newest(a, 'added'), read: (a, b) => newest(b) - newest(a) }[settings.sort];
  const newest = (g, f) => Math.max(...g.map(i => i[f] || i.lastRead || i.added));
  const all = [...groups.values()].map(g => g.sort(inOrder)).sort(rank), many = all.filter(g => g.length > 1), lone = all.filter(g => g.length === 1).flat();
  const out = many.map(g => shelf(g[0].series, g, i => i.number ? `#${i.number}` : i.title || i.series, keyOf(g[0]), q));
  if (lone.length) out.push(shelf(many.length ? 'Single issues' : 'Your issues', lone, label, '*', q));
  $('shelves').replaceChildren(...(out.length || !q ? out : [el('p', { className: 'none', textContent: `No comics match “${$('search').value.trim()}”.` })]));
}

function shelf(name, list, caption, key, q) {
  const showAll = q || openSeries.has(key) || list.length <= SHOWN;
  // While folded, show the run of issues around where the person is.
  let from = 0;
  if (!showAll) { const at = list.findIndex(i => !i.finished); from = Math.max(0, Math.min(at < 0 ? 0 : at - 1, list.length - SHOWN)); }
  const shown = showAll ? list : list.slice(from, from + SHOWN);
  return el('section', { className: 'series' }, el('div', { className: 'tab' }, el('h2', { textContent: name }), el('span', { textContent: plural(list.length, 'issue') })),
    el('div', { className: 'issues' }, ...shown.map(i => {
      const c = el('button', { className: 'cover', onclick: () => read(i) }, picture(i, 'cover', ''));
      c.setAttribute('aria-label', `Read ${label(i)}`);
      if (i.finished) c.append(el('span', { className: 'read', textContent: 'Read' }));
      else if (i.lastRead) { const f = el('i'); f.style.width = (i.page + 1) / i.count * 100 + '%'; c.append(el('span', { className: 'bar-read' }, f)); }
      const more = el('button', { className: 'icon', onclick: () => details(i) }, svg(DOTS)); more.setAttribute('aria-label', `Details for ${label(i)}`);
      return el('div', { className: 'issue' }, c, el('div', { className: 'meta' }, el('span', { textContent: caption(i) }), more));
    })),
    list.length > SHOWN && !q && el('button', { className: 'line wide more', textContent: showAll ? 'Show fewer' : `Show all ${list.length}`, onclick: () => { showAll ? openSeries.delete(key) : openSeries.add(key); shelves(); } }));
}

$('search').oninput = shelves;
$('sort').onchange = e => { settings.sort = e.target.value; saveSettings(); shelves(); };

// ---- reading ------------------------------------------------------------

function read(issue) {
  current = issue;
  reader.open(issue, settings, { label, saveSettings, endCard, exit: leave });
  document.body.style.overflow = 'hidden';
  if (!history.state?.reading) try { history.pushState({ reading: true }, ''); } catch { /* back button just won't close it */ }
}
// The phone's back button and the app's own both end up here.
function leave() { history.state?.reading ? history.back() : shut(); }
async function shut() {
  if (!current) return;
  const id = current.id; current = null;
  await reader.close(); document.body.style.overflow = ''; forget(id, 'resume'); refresh();
}
addEventListener('popstate', () => { if (!$('editor').hidden) { $('e-cancel').click(); history.pushState({ reading: true }, ''); } else shut(); });
$('close').onclick = leave;

function endCard(issue) {
  const run = issues.filter(i => keyOf(i) === keyOf(issue)).sort(inOrder), next = run[run.findIndex(i => i.id === issue.id) + 1];
  const back = el('button', { className: next ? 'line' : 'solid', textContent: 'Back to library', onclick: leave });
  if (!next) return el('div', { className: 'end' }, el('h2', { textContent: 'The end' }), el('p', { textContent: `You finished ${label(issue)}.` }), back);
  return el('div', { className: 'end' }, el('h2', { textContent: 'Up next' }), picture(next, 'cover', ''), el('p', { textContent: label(next) }),
    el('button', { className: 'solid', textContent: 'Read next issue', onclick: async () => { const id = current.id; await reader.close(); forget(id, 'resume'); await refresh(); read(issues.find(i => i.id === next.id)); } }), back);
}

// ---- details ------------------------------------------------------------

function details(i) {
  const d = $('details'), field = (id, text, value, extra) => el('label', { className: 'field' }, text, el('input', { id, value: value || '', autocomplete: 'off', ...extra }));
  const dir = el('select', { id: 'f-dir' }, el('option', { value: '', textContent: 'Left to right' }), el('option', { value: '1', textContent: 'Right to left (manga)' })); dir.value = i.rtl ? '1' : '';
  const keep = async (extra = {}) => { await db.patchIssue(i.id, { series: $('f-series').value.trim() || i.series, number: $('f-number').value.trim().replace(/^#/, ''), title: $('f-title').value.trim(), rtl: !!dir.value, ...extra }); await refresh(); };
  const save = el('button', { className: 'solid red wide', textContent: 'Save', onclick: async () => { await keep(); d.close(); } });
  const again = el('button', { className: 'line', textContent: 'Start over', disabled: !i.lastRead, onclick: async () => { await keep({ page: 0, panel: 0, finished: false }); d.close(); read(issues.find(x => x.id === i.id)); } });
  const mark = el('button', { className: 'line', textContent: i.finished ? 'Mark unread' : 'Mark as read', onclick: async () => { await keep(i.finished ? { finished: false, page: 0, panel: 0, lastRead: 0 } : { finished: true, lastRead: Date.now() }); d.close(); } });
  const del = el('button', { className: 'del wide', textContent: 'Delete from this device' });
  del.onclick = async () => { if (!del.sure) { del.sure = true; del.className = 'solid red wide'; del.textContent = 'Tap again to delete'; return; } await db.removeIssue(i.id); forget(i.id, 'cover'); forget(i.id, 'resume'); d.close(); refresh(); };
  d.replaceChildren(el('div', { className: 'dhead' }, picture(i, 'cover', ''), el('div', {}, el('h2', { id: 'details-title', textContent: label(i) }), el('p', { textContent: `${plural(i.count, 'page')}, ${size(i.size)}` }), i.year && el('p', { textContent: i.year }))),
    field('f-series', 'Series', i.series), el('div', { className: 'pair' }, field('f-number', 'Issue', i.number), field('f-title', 'Title', i.title)),
    el('label', { className: 'field' }, 'Reading direction', dir), el('div', { className: 'acts' }, save, again, mark, el('button', { className: 'wide', textContent: 'Cancel', onclick: () => d.close() }), del));
  d.showModal(); d.scrollTop = 0; save.focus({ preventScroll: true });
}
const size = b => b > 1e9 ? `${(b / 1e9).toFixed(1)} GB` : b > 1e6 ? `${Math.round(b / 1e6)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`;
for (const d of document.querySelectorAll('dialog')) d.addEventListener('click', e => { const r = d.getBoundingClientRect(), out = e.target === d && (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right); if (out && e.detail || e.target.closest?.('[data-close]')) d.close(); });

// ---- settings -----------------------------------------------------------

$('open-settings').onclick = async () => {
  for (const k of ['whole', 'hide', 'panel', 'rtl']) $('set-' + k).checked = !!settings[k];
  const box = $('install'); box.replaceChildren();
  if (framed) box.append(el('p', { textContent: 'This is the preview copy. Its comics stay in this browser only, and the browser may clear them.' }));
  else if (!standalone) box.append(prompt ? el('button', { className: 'solid red wide', textContent: 'Install on this phone', onclick: async () => { prompt.prompt(); prompt = null; box.replaceChildren(); } })
    : el('p', { textContent: /iPhone|iPad|Macintosh/.test(navigator.userAgent) ? 'To keep Longbox as an app, tap the Share button in Safari, then “Add to Home Screen”. Add your comics after that: the installed app has its own library.' : 'To keep Longbox as an app, open your browser’s menu and choose “Add to Home screen” or “Install app”.' }));
  const used = issues.reduce((a, i) => a + i.size, 0);
  $('space').textContent = `${plural(issues.length, 'issue')}, about ${size(used)}, stored on this device. Keep your original files: comics here are not backed up.`;
  $('settings').showModal();
};
for (const k of ['whole', 'hide', 'panel', 'rtl']) $('set-' + k).onchange = e => { settings[k] = e.target.checked; saveSettings(); };
addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt = e; });

// ---- adding files -------------------------------------------------------

const tray = $('tray'); let trayTimer, busy = false;
function toast(lines, sticky) {
  clearTimeout(trayTimer); tray.hidden = false;
  tray.replaceChildren(...lines.map(([a, b]) => el('p', {}, a, b && el('small', { textContent: b }))));
  if (sticky) tray.append(el('button', { textContent: 'Close', onclick: () => tray.hidden = true })); else trayTimer = setTimeout(() => tray.hidden = true, 3500);
}

async function add(files) {
  files = [...files];
  if (!files.length || busy) return;
  busy = true; $('add').disabled = true;
  navigator.storage?.persist?.().catch(() => {});
  const failed = [], added = []; let k = 0, name, total, bar;
  const defaults = issue => { const f = {}; if (settings.rtl && issue.rtl === undefined) f.rtl = true; return db.patchIssue(issue.id, f); };
  await importFiles(files, {
    start(f, of) { name = f; total = of; k++; bar = el('i'); bar.style.width = '0'; clearTimeout(trayTimer); tray.hidden = false; tray.replaceChildren(el('p', {}, `Adding ${name}`, el('small', { textContent: total > 1 ? `File ${k} of ${total}` : 'Opening' })), el('div', { className: 'gauge' }, bar)); },
    progress(at, of) { bar.style.width = at / of * 100 + '%'; tray.querySelector('small').textContent = (total > 1 ? `File ${k} of ${total}, page` : 'Page') + ` ${at} of ${of}`; },
    done(issue) { added.push(issue); defaults(issue).then(refresh); },
    fail(f, why) { failed.push([f, why]); },
  }).catch(e => failed.push(['Something went wrong', e.message]));
  busy = false; $('add').disabled = false; await refresh();
  if (failed.length) toast([...(added.length ? [[`Added ${plural(added.length, 'issue')}`]] : []), ...failed], true);
  else toast([[added.length === 1 ? `Added ${label(added[0])}` : `Added ${plural(added.length, 'issue')}`]]);
  if (added.length === 1 && added[0].series === 'Untitled' && !current) details(issues.find(i => i.id === added[0].id));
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
    await cleanUp();
    if (!settings.started) { settings.started = true; await saveSettings(); if (!(await db.all('issues')).length) await addSample().catch(() => {}); }
    await refresh();
  } catch (e) {
    console.error(e); render();
    toast([['Longbox can’t store comics here.', 'This browser is blocking storage. Turn off private browsing, or open it in your normal browser.']], true);
  }
  if (!framed && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();

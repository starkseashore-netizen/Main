// Turns files the person picks (.cbz, .cbr, .pdf or plain images) into stored issues.
import * as db from './db.js';
import { readZip } from './zip.js';
import { tintOf } from './tint.js';

const IMAGE = /\.(jpe?g|png|webp|gif|avif|bmp)$/i;
const TYPES = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif', bmp: 'image/bmp' };
const natural = new Intl.Collator('en', { numeric: true, sensitivity: 'base' }).compare;
const isPage = n => IMAGE.test(n) && !/(^|[\\/])(__MACOSX|\._|\.)/.test(n);
const toBlob = (name, data) => new Blob([data], { type: TYPES[name.split('.').pop().toLowerCase()] });

// "Saga 012 (2013) (Digital).cbz" -> Saga, 12, 2013
export function parseName(file) {
  let s = file.replace(/\.[a-z0-9]{2,4}$/i, '').replace(/_/g, ' ');
  const year = s.match(/[([]((?:19|20)\d\d)/)?.[1] || '';
  s = s.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim();
  const m = s.match(/^(.+?)[\s-]+(#|(?:issue|no\.?|ch(?:apter)?\.?|vol(?:ume)?\.?|v)\s*)?(\d{1,4}(?:\.\d+)?)(?:\s+of\s+\d+)?(?:\s*[-–:]\s*(.+))?$/i);
  // A bare 2049 is more likely part of the name than an issue number.
  if (!m || (!m[2] && /^(19|20)\d\d$/.test(m[3]))) return { series: s || 'Untitled', number: '', title: '', year };
  return { series: m[1].replace(/[\s–-]+$/, ''), number: String(Number(m[3])), title: m[4] || '', year };
}

// ComicInfo.xml is the usual place for details inside .cbz and .cbr files.
function parseInfo(xml) {
  const doc = new DOMParser().parseFromString(xml, 'text/xml'), t = n => doc.querySelector(n)?.textContent.trim() || '';
  return { series: t('Series'), number: t('Number'), title: t('Title'), year: t('Year'), rtl: t('Manga') === 'YesAndRightToLeft' || undefined };
}

async function kind(file) {
  const b = new Uint8Array(await file.slice(0, 8).arrayBuffer()), s = String.fromCharCode(...b);
  if (s.startsWith('PK')) return 'zip';
  if (s.startsWith('Rar!')) return 'rar';
  if (s.startsWith('%PDF')) return 'pdf';
  if (s.startsWith('7z\xBC\xAF')) return '7z';
  return file.type.startsWith('image/') || IMAGE.test(file.name) ? 'image' : '';
}

// Each opener returns { total, info, pages } where pages yields image Blobs in reading order.
async function openZip(file) {
  const all = await readZip(file), list = all.filter(f => isPage(f.name)).sort((a, b) => natural(a.name, b.name));
  const xml = all.find(f => /(^|\/)ComicInfo\.xml$/i.test(f.name));
  return {
    total: list.length,
    info: xml && parseInfo(new TextDecoder().decode(await xml.read())),
    pages: (async function* () { for (const f of list) yield toBlob(f.name, await f.read()); })(),
  };
}

async function openRar(file) {
  const w = new Worker(new URL('./rar-worker.js', import.meta.url), { type: 'module' });
  const queue = []; let wake;
  w.onmessage = e => { queue.push(e.data); wake?.(); };
  w.onerror = () => { queue.push({ error: 'This .cbr could not be opened.' }); wake?.(); };
  const next = async () => {
    while (!queue.length) await new Promise(r => wake = r);
    const m = queue.shift();
    if (m.error) { w.terminate(); throw new Error(m.error); }
    return m;
  };
  w.postMessage({ file });
  const { names } = await next(), list = names.filter(isPage).sort(natural), xml = names.find(n => /(^|[\\/])ComicInfo\.xml$/i.test(n));
  const got = { total: list.length, info: null };
  got.pages = (async function* () {
    w.postMessage({ names: xml ? [...list, xml] : list });
    // Files come out in archive order; the position says which page each one is.
    for (let m; !(m = await next()).done;) {
      if (m.name === xml) got.info = parseInfo(new TextDecoder().decode(m.data));
      else yield { at: list.indexOf(m.name), blob: toBlob(m.name, m.data) };
    }
    w.terminate();
  })();
  return got;
}

async function openPdf(file) {
  const pdfjs = await import('../vendor/pdf.js');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdf.worker.js', import.meta.url).href;
  const task = pdfjs.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false });
  let doc;
  try { doc = await task.promise; } catch (e) { throw new Error(e.name === 'PasswordException' ? 'This PDF is password protected.' : 'This PDF could not be opened.'); }
  return {
    total: doc.numPages,
    pages: (async function* () {
      for (let i = 1; i <= doc.numPages; i++) {
        const page = await doc.getPage(i), one = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: Math.min(1700 / Math.min(one.width, one.height), 3600 / Math.max(one.width, one.height)) });
        const c = document.createElement('canvas'); c.width = viewport.width; c.height = viewport.height;
        await page.render({ canvasContext: c.getContext('2d'), viewport, background: '#fff' }).promise;
        const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .88));
        c.width = c.height = 0; page.cleanup();
        yield blob;
      }
      task.destroy();
    })(),
  };
}

const openImages = files => ({
  total: files.length,
  pages: (async function* () { for (const f of files) yield new Blob([await f.arrayBuffer()], { type: f.type || TYPES[f.name.split('.').pop().toLowerCase()] }); })(),
});

export async function loadImage(blob) {
  const img = new Image(), url = URL.createObjectURL(blob);
  img.src = url;
  try { await img.decode(); return img; } finally { setTimeout(() => URL.revokeObjectURL(url), 0); }
}
export async function shrink(img, crop, width) {
  const c = document.createElement('canvas'); c.width = Math.round(Math.min(width, crop.w)); c.height = Math.max(1, Math.round(c.width * crop.h / crop.w));
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
  x.drawImage(img, crop.x, crop.y, crop.w, crop.h, 0, 0, c.width, c.height);
  return new Promise(r => c.toBlob(r, 'image/jpeg', .85));
}

async function store(name, source, size, progress, extra) {
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  await db.put('meta', id, 'importing');
  try {
    if (!source.total) throw new Error('There are no pages in this file.');
    let n = 0, cover;
    for await (const p of source.pages) {
      const at = p.at ?? n, blob = p.blob ?? p;
      if (at === 0) cover = blob;
      await db.put('pages', blob, [id, at]);
      progress(++n, source.total);
    }
    if (n < source.total) throw new Error('Some pages in this file are damaged.');
    const img = await loadImage(cover).catch(() => null);
    if (!img) throw new Error("The pages are in an image format this phone can't show.");
    // A wraparound cover has the front on its right half.
    const wide = img.naturalWidth > img.naturalHeight * 1.2, w = wide ? img.naturalWidth / 2 : img.naturalWidth;
    await db.put('art', await shrink(img, { x: wide ? w : 0, y: 0, w, h: img.naturalHeight }, 480), [id, 'cover']);
    const info = Object.fromEntries(Object.entries(source.info || {}).filter(([, v]) => v));
    const issue = { id, ...parseName(name), ...info, count: n, size, added: Date.now(), tint: tintOf(img), page: 0, panel: 0, ...extra };
    await db.put('issues', issue);
    return issue;
  } catch (e) {
    await db.removeIssue(id).catch(() => {});
    throw e.name === 'QuotaExceededError' ? new Error('This phone is out of space for more comics.') : e;
  } finally { await db.del('meta', 'importing').catch(() => {}); }
}

// Clears what an import left behind if the app was closed in the middle of it.
export async function cleanUp() {
  const id = await db.get('meta', 'importing');
  if (!id) return;
  if (!await db.get('issues', id)) await db.removeIssue(id);
  await db.del('meta', 'importing');
}

export async function importFiles(files, { start, progress, done, fail }) {
  const jobs = [], images = [];
  for (const f of files) ((f.kind_ = await kind(f)) === 'image' ? images : jobs).push(f);
  // Loose images picked together are the pages of one issue.
  if (images.length) jobs.push(images.sort((a, b) => natural(a.name, b.name)));
  for (const job of jobs) {
    const many = Array.isArray(job), name = many ? job[0].name.replace(/[\s_-]*\d+(\.\w+)$/, '$1') : job.name;
    start(name, jobs.length);
    try {
      if (!many && job.kind_ === '7z') throw new Error('7-Zip comics are not supported. Save it as .cbz and add it again.');
      if (!many && !job.kind_) throw new Error('This is not a comic file. Add .cbz, .cbr, .pdf or images.');
      const source = many ? openImages(job) : await { zip: openZip, rar: openRar, pdf: openPdf }[job.kind_](job);
      await done(await store(name, source, many ? job.reduce((a, f) => a + f.size, 0) : job.size, progress));
    } catch (e) { console.error(e); fail(name, e.message || 'This file could not be opened.'); }
  }
}

const SAMPLES = [['road-hog-5', 'Road Hog 5', 2], ['captain-claw-3', 'Captain Claw 3', 2], ['ghost-noodle-1', 'Ghost Noodle 1', 2], ['moonkeeper-2', 'Moonkeeper 2', 2], ['moonkeeper-1', 'Moonkeeper 1', 5]];
export async function addSamples() {
  const load = async path => { const r = await fetch(path); if (!r.ok) throw new Error(path); return new File([await r.blob()], path, { type: 'image/jpeg' }); };
  const sets = await Promise.all(SAMPLES.map(([dir, , n]) => Promise.all(Array.from({ length: n }, (_, i) => load(`sample/${dir}/${i + 1}.jpg`)))));
  for (const [k, files] of sets.entries()) await store(SAMPLES[k][1] + '.cbz', openImages(files), files.reduce((a, f) => a + f.size, 0), () => {}, { sample: true });
}

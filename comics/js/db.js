// On-device storage. Everything lives in IndexedDB; nothing is sent anywhere.
//   issues  id -> details and reading progress
//   pages   [issue id, page number] -> image Blob
//   panels  [issue id, page number] -> { list: [{x,y,w,h} as fractions of the page], edited }
//   art     [issue id, 'cover' | 't' + page number] -> small image Blob
//   meta    settings, and the id of an import in progress
let opening;
const open = () => opening ??= new Promise((ok, no) => {
  const r = indexedDB.open('longbox-comics', 1);
  r.onupgradeneeded = () => {
    r.result.createObjectStore('issues', { keyPath: 'id' });
    for (const s of ['pages', 'panels', 'art', 'meta']) r.result.createObjectStore(s);
  };
  r.onsuccess = () => ok(r.result);
  r.onerror = () => { opening = null; no(r.error); };
});

async function run(stores, mode, fn) {
  const db = await open();
  return new Promise((ok, no) => {
    const t = db.transaction(stores, mode), req = fn(t);
    t.oncomplete = () => ok(req?.result);
    t.onerror = t.onabort = () => no(t.error || req?.error || new Error('Storage failed'));
  });
}
export const get = (s, k) => run([s], 'readonly', t => t.objectStore(s).get(k));
export const all = s => run([s], 'readonly', t => t.objectStore(s).getAll());
export const put = (s, v, k) => run([s], 'readwrite', t => k === undefined ? t.objectStore(s).put(v) : t.objectStore(s).put(v, k));
export const del = (s, k) => run([s], 'readwrite', t => t.objectStore(s).delete(k));

export const removeIssue = id => run(['issues', 'pages', 'panels', 'art'], 'readwrite', t => {
  t.objectStore('issues').delete(id);
  for (const s of ['pages', 'panels', 'art']) t.objectStore(s).delete(IDBKeyRange.bound([id], [id, []]));
});

// Changes some fields of an issue without touching the rest.
export const patchIssue = (id, fields) => run(['issues'], 'readwrite', t => {
  const s = t.objectStore('issues'), r = s.get(id);
  r.onsuccess = () => r.result && s.put(Object.assign(r.result, fields));
});

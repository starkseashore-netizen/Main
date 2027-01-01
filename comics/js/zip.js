// Reads a zip straight from the file, one entry at a time, so a large comic
// never has to fit in memory all at once.
import { inflateSync } from '../vendor/inflate.js';

const bytes = async blob => new Uint8Array(await blob.arrayBuffer());
const view = u => new DataView(u.buffer, u.byteOffset, u.byteLength);

export async function readZip(file) {
  const tailAt = Math.max(0, file.size - 65557), tail = await bytes(file.slice(tailAt)), tv = view(tail);
  let e = tail.length - 22;
  while (e >= 0 && tv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('This file is damaged or was not fully downloaded.');
  let count = tv.getUint16(e + 10, true), size = tv.getUint32(e + 12, true), at = tv.getUint32(e + 16, true);
  if ((at === 0xffffffff || count === 0xffff) && e >= 20 && tv.getUint32(e - 20, true) === 0x07064b50) {
    const z = view(await bytes(file.slice(Number(tv.getBigUint64(e - 12, true)), Number(tv.getBigUint64(e - 12, true)) + 56)));
    count = Number(z.getBigUint64(32, true)); size = Number(z.getBigUint64(40, true)); at = Number(z.getBigUint64(48, true));
  }
  const dir = await bytes(file.slice(at, at + size)), dv = view(dir), out = [];
  for (let p = 0, i = 0; i < count && p + 46 <= dir.length && dv.getUint32(p, true) === 0x02014b50; i++) {
    const flags = dv.getUint16(p + 8, true), method = dv.getUint16(p + 10, true), nameLen = dv.getUint16(p + 28, true), extraLen = dv.getUint16(p + 30, true);
    let packed = dv.getUint32(p + 20, true), full = dv.getUint32(p + 24, true), offset = dv.getUint32(p + 42, true);
    const name = new TextDecoder().decode(dir.subarray(p + 46, p + 46 + nameLen));
    for (let x = p + 46 + nameLen, end = x + extraLen; x + 4 <= end; x += 4 + dv.getUint16(x + 2, true)) {
      if (dv.getUint16(x, true) !== 1) continue;
      let q = x + 4;
      if (full === 0xffffffff) { full = Number(dv.getBigUint64(q, true)); q += 8; }
      if (packed === 0xffffffff) { packed = Number(dv.getBigUint64(q, true)); q += 8; }
      if (offset === 0xffffffff) offset = Number(dv.getBigUint64(q, true));
    }
    out.push({ name, read: async () => {
      if (flags & 1) throw new Error('This comic is password protected.');
      const head = view(await bytes(file.slice(offset, offset + 30)));
      const from = offset + 30 + head.getUint16(26, true) + head.getUint16(28, true);
      const data = await bytes(file.slice(from, from + packed));
      if (method === 0) return data;
      if (method === 8) return inflateSync(data, { out: new Uint8Array(full) });
      throw new Error('This comic uses a kind of compression that is not supported.');
    } });
    p += 46 + nameLen + extraLen + dv.getUint16(p + 32, true);
  }
  return out;
}

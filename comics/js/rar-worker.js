// Unpacks .cbr files away from the main thread, so the app stays responsive.
import { createExtractorFromData } from '../vendor/unrar.js';

let box;
onmessage = async ({ data: m }) => {
  try {
    if (m.file) {
      const wasmBinary = await (await fetch(new URL('../vendor/unrar.wasm', import.meta.url))).arrayBuffer();
      box = await createExtractorFromData({ wasmBinary, data: await m.file.arrayBuffer() });
      const list = [...box.getFileList().fileHeaders];
      if (list.some(f => f.flags.encrypted)) throw new Error('This comic is password protected.');
      postMessage({ names: list.filter(f => !f.flags.directory).map(f => f.name) });
    } else {
      // One pass over the archive: seeking per file would be very slow in "solid" ones.
      const want = new Set(m.names);
      for (const f of box.extract({ files: h => want.has(h.name) }).files)
        if (f.extraction) postMessage({ name: f.fileHeader.name, data: f.extraction }, [f.extraction.buffer]);
      postMessage({ done: true });
    }
  } catch (e) { postMessage({ error: e.reason ? 'This file is damaged or was not fully downloaded.' : e.message }); }
};

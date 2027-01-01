// Lets the person correct a page's panels: move, resize, add, delete, reorder.
const $ = id => document.getElementById(id), board = $('board');
const MIN = .06;

export function edit(url, ratio, panels, redetect) {
  return new Promise(resolve => {
    let list = panels.map(r => ({ ...r })), on = list.length ? 0 : -1, grab = null;
    const leaf = document.createElement('div'), img = new Image();
    leaf.className = 'leaf'; img.src = url; img.alt = 'Comic page'; leaf.append(img); board.replaceChildren(leaf);
    $('editor').hidden = false;

    const fit = () => { const w = Math.min(board.clientWidth, board.clientHeight * ratio), h = w / ratio;
      Object.assign(leaf.style, { width: w + 'px', height: h + 'px', left: (board.clientWidth - w) / 2 + 'px', top: (board.clientHeight - h) / 2 + 'px' }); };
    const pose = (el, r) => Object.assign(el.style, { left: r.x * 100 + '%', top: r.y * 100 + '%', width: r.w * 100 + '%', height: r.h * 100 + '%' });
    const draw = () => {
      leaf.querySelectorAll('.pbox').forEach(b => b.remove());
      list.forEach((r, i) => {
        const b = document.createElement('div'), t = document.createElement('b');
        b.className = 'pbox' + (i === on ? ' on' : ''); b.dataset.i = i; t.textContent = i + 1; b.append(t); pose(b, r);
        for (const [c, x, y] of [['nw', 0, 0], ['ne', 100, 0], ['sw', 0, 100], ['se', 100, 100]]) { const g = document.createElement('i'); g.className = 'grip'; g.dataset.c = c; g.style.left = x + '%'; g.style.top = y + '%'; b.append(g); }
        leaf.append(b);
      });
      $('e-del').disabled = on < 0; $('e-up').disabled = on < 1; $('e-down').disabled = on < 0 || on === list.length - 1;
    };

    board.onpointerdown = e => {
      const b = e.target.closest('.pbox'); if (grab) return;
      if (!b) { on = -1; return draw(); }
      on = Number(b.dataset.i); grab = { id: e.pointerId, x: e.clientX, y: e.clientY, r: { ...list[on] }, c: e.target.dataset.c };
      board.setPointerCapture(e.pointerId); draw();
    };
    board.onpointermove = e => {
      if (grab?.id !== e.pointerId) return;
      const dx = (e.clientX - grab.x) / leaf.clientWidth, dy = (e.clientY - grab.y) / leaf.clientHeight, o = grab.r, c = grab.c, lim = (v, a, b) => Math.max(a, Math.min(b, v));
      let x0 = o.x, y0 = o.y, x1 = o.x + o.w, y1 = o.y + o.h;
      if (!c) { x0 = lim(o.x + dx, 0, 1 - o.w); y0 = lim(o.y + dy, 0, 1 - o.h); x1 = x0 + o.w; y1 = y0 + o.h; }
      else {
        if (c[1] === 'w') x0 = lim(x0 + dx, 0, x1 - MIN); else x1 = lim(x1 + dx, x0 + MIN, 1);
        if (c[0] === 'n') y0 = lim(y0 + dy, 0, y1 - MIN); else y1 = lim(y1 + dy, y0 + MIN, 1);
      }
      list[on] = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
      pose(leaf.querySelector('.pbox.on'), list[on]);
    };
    board.onpointerup = board.onpointercancel = e => { if (grab?.id === e.pointerId) grab = null; };

    const swap = d => { [list[on], list[on + d]] = [list[on + d], list[on]]; on += d; draw(); };
    $('e-add').onclick = () => { list.push({ x: .25, y: .35, w: .5, h: .3 }); on = list.length - 1; draw(); };
    $('e-del').onclick = () => { list.splice(on, 1); on = Math.min(on, list.length - 1); draw(); };
    $('e-up').onclick = () => swap(-1); $('e-down').onclick = () => swap(1);
    $('e-auto').onclick = async () => { list = (await redetect()).map(r => ({ ...r })); on = list.length ? 0 : -1; draw(); };

    const watch = new ResizeObserver(fit); watch.observe(board);
    const finish = v => { watch.disconnect(); $('editor').hidden = true; removeEventListener('keydown', esc); resolve(v); };
    const esc = e => { if (e.key === 'Escape') finish(null); };
    addEventListener('keydown', esc);
    $('e-cancel').onclick = () => finish(null); $('e-save').onclick = () => finish(list);
    fit(); draw();
  });
}

// Light, dark, or whatever the phone is set to. Runs before the page is drawn, so it never flashes the wrong one.
window.look = v => {
  const root = document.documentElement, set = v === 'light' || v === 'dark';
  if (set) root.dataset.look = v; else delete root.dataset.look;
  for (const m of document.querySelectorAll('meta[name=theme-color]')) m.content = (set ? v : m.media.includes('dark') ? 'dark' : 'light') === 'dark' ? '#121212' : '#ffffff';
  try { set ? localStorage.setItem('longbox-look', v) : localStorage.removeItem('longbox-look'); } catch { /* storage is blocked here; the saved settings still have it */ }
};
try { window.look(localStorage.getItem('longbox-look')); } catch { /* same */ }

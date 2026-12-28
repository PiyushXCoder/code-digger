// Runs before the page is drawn, so a dark page never flashes white. The choice is kept in this browser.
(() => {
  const KEY = 'digger-theme', dark = matchMedia('(prefers-color-scheme: dark)');
  const saved = () => { try { const v = localStorage.getItem(KEY); return v === 'light' || v === 'dark' ? v : 'auto'; } catch { return 'auto'; } };
  let choice = saved();
  const apply = () => { document.documentElement.dataset.theme = choice === 'auto' ? (dark.matches ? 'dark' : 'light') : choice; };
  apply(); dark.addEventListener('change', apply);
  document.addEventListener('DOMContentLoaded', () => {
    const pick = document.getElementById('theme'); pick.value = choice;
    pick.addEventListener('change', () => { choice = pick.value; try { localStorage.setItem(KEY, choice); } catch { /* private window: lasts until reload */ } apply(); });
    addEventListener('storage', (e) => { if (e.key === KEY || e.key === null) { pick.value = choice = saved(); apply(); } });
  });
})();

(async () => {
  const to = /^[a-z-]{1,30}$/.test(location.hash.slice(1)) ? `/${location.hash.slice(1)}` : '/';
  const open = () => location.replace(to);
  const stuck = (why) => {
    document.getElementById('spin').style.display = 'none';
    document.getElementById('head').textContent = 'That didn’t work';
    document.getElementById('say').textContent = why;
    const a = document.getElementById('go'); a.href = location.href; a.style.display = 'inline-block'; a.onclick = (e) => { e.preventDefault(); location.reload(); };
  };
  if (!('serviceWorker' in navigator)) return open();
  const reg = await navigator.serviceWorker.getRegistration('/').catch(() => undefined);
  if (!reg) return open();
  try { await reg.update(); } catch { return stuck('Check your internet connection, then try again.'); }
  const done = (w) => new Promise((ok) => {
    const look = () => { if (w.state === 'installed' || w.state === 'activated') ok(true); else if (w.state === 'redundant') ok(false); };
    w.addEventListener('statechange', look); look(); setTimeout(() => ok(null), 180000);
  });
  if (reg.installing) {
    const ok = await done(reg.installing);
    if (!ok) return stuck(ok === null ? 'The download is slow. Try again on Wi-Fi.' : 'The download stopped. Try again on Wi-Fi.');
  }
  if (!reg.waiting) return open();
  navigator.serviceWorker.addEventListener('controllerchange', open);
  const next = reg.waiting;
  next.addEventListener('statechange', () => { if (next.state === 'activated') open(); });
  next.postMessage({ type: 'SKIP_WAITING' });
})();

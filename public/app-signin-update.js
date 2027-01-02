(async () => {
  const to = /^[a-z-]{1,30}$/.test(location.hash.slice(1)) ? `/${location.hash.slice(1)}` : '/';
  let left = false;
  const open = () => { if (!left) { left = true; location.replace(to); } };
  const stuck = (why) => {
    document.getElementById('spin').style.display = 'none';
    document.getElementById('head').textContent = 'That didn’t work';
    document.getElementById('say').textContent = why;
    const a = document.getElementById('go'); a.href = location.href; a.style.display = 'inline-block'; a.onclick = (e) => { e.preventDefault(); location.reload(); };
  };
  // Nothing here may wait forever: every step has a limit.
  const within = (work, ms) => Promise.race([Promise.resolve(work).catch(() => undefined), new Promise((ok) => setTimeout(ok, ms))]);
  if (!('serviceWorker' in navigator)) return open();
  const reg = await within(navigator.serviceWorker.getRegistration('/'), 4000);

  const normal = async () => {
    await reg.update();
    const next = reg.installing || reg.waiting;
    if (!next) return true;
    return new Promise((ok) => {
      const look = () => {
        if (next.state === 'installed') next.postMessage({ type: 'SKIP_WAITING' });
        else if (next.state === 'activated') ok(true);
        else if (next.state === 'redundant') ok(false);
      };
      next.addEventListener('statechange', look); look();
    });
  };
  if (reg && await within(normal(), 15000)) return open();

  // Too slow, or the phone never switched. A hung download also keeps the old copy locked in, so go round it:
  // app-signin-open.html is the newest app, straight from the internet. The saved copy stays, for use offline.
  const answer = await within(fetch(`/app-signin-update.html?now=${Date.now()}`, { cache: 'no-store' }), 10000);
  if (!answer || !answer.ok) return stuck('Check your internet connection, then try again.');
  location.replace(`/app-signin-open.html${location.hash}`);
})();

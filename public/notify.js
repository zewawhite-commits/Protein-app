// Added to the service worker: tapping a reminder opens the page it's about.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const link = event.notification.data && event.notification.data.link;
  const url = new URL(typeof link === 'string' && link.startsWith('/') && !link.startsWith('//') ? link.slice(1) : '', self.registration.scope).href;
  event.waitUntil((async () => {
    const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const page = open.find((c) => 'focus' in c);
    if (page) {
      try { await page.focus(); } catch { /* the page still opens the right place below */ }
      // A page this worker doesn't control can't be sent anywhere: open a new one instead.
      try { if ('navigate' in page) { await page.navigate(url); return; } } catch { /* fall through */ }
    }
    await self.clients.openWindow(url);
  })());
});

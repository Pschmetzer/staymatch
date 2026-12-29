// Service Worker: App-Shell und Städte offline. Leaflet lädt app.js erst beim ersten Kartenbedarf (R6-233).
(function () {
  if ('serviceWorker' in navigator) addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: /^\/en\//.test(location.pathname) ? '/en/app' : '/app' }).then(() => navigator.serviceWorker.ready)
      .then((r) => setTimeout(() => r.active && r.active.postMessage('warm'), 3000)).catch(() => {});
  });
})();

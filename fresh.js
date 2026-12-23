/* Keeps an open or cached page up to date. GitHub Pages lets browsers reuse files for 10 minutes, and a site saved
   to the iPhone home screen wakes up without loading anything. So on start and on every return to the page we ask for
   the current site version and for the page's own data, bypassing the cache, and reload once when either has changed. */
window.Fresh = (function () {
  'use strict';
  const mine = (document.querySelector('meta[name="site-version"]') || {}).content || 'dev';
  let data = null; /* { url, text }: what this page has been drawn from */
  let stale = false;
  let last = 0;

  const get = async (url) => {
    const r = await fetch(url + '?t=' + Date.now(), { cache: 'no-store' });
    return r.ok ? r.text() : null;
  };
  /* never pull the page from under a running timer, an open dialog or a field being edited */
  const busy = () => {
    const a = document.activeElement;
    return !!document.querySelector('#dock:not([hidden]), dialog[open]') || !!(a && /^(INPUT|TEXTAREA)$/.test(a.tagName) && a.type !== 'checkbox');
  };
  async function reload(mark) {
    if (busy()) { stale = mark; return; }
    try {
      /* the CDN can lag behind a deploy: one try per version, then again after a minute */
      const tried = JSON.parse(sessionStorage.getItem('fresh') || '{}');
      if (tried.mark === mark && Date.now() - tried.at < 60000) return;
      sessionStorage.setItem('fresh', JSON.stringify({ mark, at: Date.now(), y: Math.round(scrollY), href: location.href }));
      await fetch(location.href, { cache: 'reload' });
    } catch (e) { return; }
    location.reload();
  }
  async function check() {
    if (document.visibilityState !== 'visible' || Date.now() - last < 5000) return;
    last = Date.now();
    try {
      if (mine !== 'dev') {
        const v = JSON.parse(await get('version.json') || '{}').version;
        if (v && v !== mine) { reload(v); return; }
      }
      if (data) {
        const t = await get(data.url);
        if (t && t !== data.text) reload('data:' + t.length + ':' + t.slice(0, 40) + Date.now());
      }
    } catch (e) { /* offline: keep what is on screen */ }
  }
  document.addEventListener('visibilitychange', check);
  addEventListener('pageshow', (e) => { if (e.persisted) check(); });
  /* an update that had to wait for a timer or a field goes in once they are free */
  setInterval(() => { if (stale && !busy() && document.visibilityState === 'visible') { const m = stale; stale = false; reload(m); } }, 4000);
  check();
  /* come back to the same place once the page is tall enough again */
  function restore() {
    try {
      const t = JSON.parse(sessionStorage.getItem('fresh') || '{}');
      if (!t.y || t.href !== location.href || Date.now() - t.at > 15000) return;
      const until = Date.now() + 3000;
      const go = () => {
        if (document.documentElement.scrollHeight >= t.y + innerHeight) scrollTo({ top: t.y, behavior: 'instant' });
        else if (Date.now() < until) setTimeout(go, 60);
      };
      go();
    } catch (e) { /* no saved place */ }
  }
  return { watch: (url, text) => { data = { url, text }; restore(); } };
})();

/* Shared state for the recipe site: favorites, hidden recipes, optional GitHub sync.
   Without a token everything lives in this browser (localStorage).
   With a fine-grained token (Contents: read & write on this repo) favorites sync to
   data/favorites.json and "Удалить" removes the recipe file from the repo. */
(function () {
  'use strict';

  const LS = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } },
  };

  /* Repo is inferred from the Pages URL: <owner>.github.io/<repo>/ */
  function detectRepo() {
    const saved = LS.get('site:repo', null);
    if (saved) return saved;
    const m = location.hostname.match(/^([^.]+)\.github\.io$/i);
    if (!m) return null;
    const seg = location.pathname.split('/').filter(Boolean)[0];
    return { owner: m[1], repo: seg && !/\.html$/.test(seg) ? seg : m[1] + '.github.io' };
  }

  const FAV_PATH = 'data/favorites.json';
  const b64 = (s) => btoa(unescape(encodeURIComponent(s)));
  const unb64 = (s) => decodeURIComponent(escape(atob(s.replace(/\n/g, ''))));

  const Store = {
    repo: detectRepo(),
    token: () => LS.get('site:token', ''),
    setToken(t) { t = String(t || '').replace(/[^\x21-\x7e]/g, ''); if (t) LS.set('site:token', t); else LS.del('site:token'); },
    setRepo(owner, repo) { this.repo = owner && repo ? { owner, repo } : detectRepo(); if (owner && repo) LS.set('site:repo', this.repo); else LS.del('site:repo'); },
    canWrite() { return !!(this.token() && this.repo); },

    favs: new Set(LS.get('site:favs', [])),
    hidden: new Set(LS.get('site:hidden', [])),
    _favSha: null,
    _listeners: [],
    onChange(fn) { this._listeners.push(fn); },
    _emit() { this._listeners.forEach((f) => f()); },
    _saveLocal() { LS.set('site:favs', [...this.favs]); LS.set('site:hidden', [...this.hidden]); },

    isFav(id) { return this.favs.has(id); },
    toggleFav(id) {
      if (this.favs.has(id)) this.favs.delete(id); else this.favs.add(id);
      this._saveLocal(); this._emit(); this._pushFavs();
      return this.favs.has(id);
    },
    hide(id) { this.hidden.add(id); this.favs.delete(id); this._saveLocal(); this._emit(); },
    unhideAll() { this.hidden.clear(); this._saveLocal(); this._emit(); },

    async api(path, opts) {
      const o = opts || {};
      const r = await fetch(`https://api.github.com/repos/${this.repo.owner}/${this.repo.repo}` + (path ? '/' + path : ''), {
        method: o.method || 'GET',
        body: o.body,
        cache: 'no-store',
        headers: { Authorization: 'Bearer ' + this.token(), Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' },
      });
      if (!r.ok) {
        let msg = r.status + '';
        try { msg += ' ' + (await r.json()).message; } catch (e) { /* ignore */ }
        const err = new Error(msg); err.status = r.status; throw err;
      }
      return r.status === 204 ? null : r.json();
    },

    /* Favorites: remote file is the source of truth when a token is set. */
    async pullFavs() {
      if (!this.canWrite()) {
        // Read-only: still show favorites saved to the repo from another device.
        try {
          const r = await fetch(FAV_PATH + '?t=' + Date.now(), { cache: 'no-store' });
          if (r.ok) { const remote = await r.json(); if (Array.isArray(remote) && !LS.get('site:favs-touched', false)) { this.favs = new Set(remote); this._saveLocal(); this._emit(); } }
        } catch (e) { /* offline or missing */ }
        return;
      }
      try {
        const f = await this.api('contents/' + FAV_PATH);
        this._favSha = f.sha;
        const remote = JSON.parse(unb64(f.content));
        if (Array.isArray(remote)) { this.favs = new Set(remote); this._saveLocal(); this._emit(); }
      } catch (e) {
        if (e.status === 404) { this._favSha = null; this._pushFavs(); }
      }
    },
    _pushTimer: null,
    _pushFavs() {
      if (!this.canWrite()) { LS.set('site:favs-touched', true); return; }
      clearTimeout(this._pushTimer);
      this._pushTimer = setTimeout(async () => {
        const body = { message: 'Избранное: обновлено с сайта', content: b64(JSON.stringify([...this.favs].sort(), null, 2) + '\n') };
        if (this._favSha) body.sha = this._favSha;
        try {
          const res = await this.api('contents/' + FAV_PATH, { method: 'PUT', body: JSON.stringify(body) });
          this._favSha = res.content.sha;
        } catch (e) {
          if (e.status === 409 || e.status === 422) { const keep = new Set(this.favs); await this.pullFavs(); this.favs = keep; this._saveLocal(); this._pushFavs(); }
          else Store.toast('Избранное не сохранилось в репозиторий: ' + e.message);
        }
      }, 600);
    },

    /* Delete: with a token remove recipes/<id>.json from the repo; otherwise hide locally. */
    async remove(id) {
      if (!this.canWrite()) { this.hide(id); return 'hidden'; }
      const path = 'contents/recipes/' + encodeURIComponent(id) + '.json';
      const f = await this.api(path);
      await this.api(path, { method: 'DELETE', body: JSON.stringify({ message: 'Удалён рецепт: ' + id, sha: f.sha }) });
      this.hide(id); // disappears now; the catalogue rebuild takes about a minute
      return 'deleted';
    },

    async checkToken() {
      const r = await this.api('');
      return r.permissions ? r.permissions.push : true;
    },

    toast(msg) {
      let t = document.getElementById('site-toast');
      if (!t) { t = document.createElement('div'); t.id = 'site-toast'; t.className = 'site-toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
      t.textContent = msg; t.classList.add('on');
      clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 3200);
    },
  };

  window.Store = Store;
})();

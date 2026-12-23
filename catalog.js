/* Catalogue: loads recipes/index.json (built by CI from recipes/*.json), search, filters, favorites, delete. */
(function () {
  'use strict';
  const S = window.Store;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = (s) => String(s || '').toLowerCase().replace(/ё/g, 'е');

  const F = Object.assign({ q: '', cat: '', cuisine: '', fav: false, time: 0, sort: 'new' }, (() => {
    try { return JSON.parse(sessionStorage.getItem('cat:f') || '{}'); } catch (e) { return {}; }
  })());
  const saveF = () => { try { sessionStorage.setItem('cat:f', JSON.stringify(F)); } catch (e) { /* ignore */ } };

  let ALL = [];
  let broken = false;

  async function load() {
    try {
      const r = await fetch('recipes/index.json?t=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) throw new Error(r.status);
      const text = await r.text();
      ALL = JSON.parse(text);
      window.Fresh.watch('recipes/index.json', text);
    } catch (e) {
      ALL = [];
      broken = true;
    }
    buildChips();
    render();
  }

  function chipRow(el, values, key, allLabel) {
    const counts = {};
    ALL.forEach((r) => { if (!S.hidden.has(r.id) && r[key]) counts[r[key]] = (counts[r[key]] || 0) + 1; });
    const keys = Object.keys(counts).sort((a, b) => counts[b] - counts[a] || a.localeCompare(b, 'ru'));
    if (keys.length < 2) { el.hidden = true; return; }
    el.hidden = false;
    el.innerHTML = `<button class="chip" type="button" data-v="" aria-pressed="${!F[values]}">${allLabel}</button>` +
      keys.map((k) => `<button class="chip" type="button" data-v="${esc(k)}" aria-pressed="${F[values] === k}">${esc(k)} <span class="n">${counts[k]}</span></button>`).join('');
    el.onclick = (e) => {
      const b = e.target.closest('.chip'); if (!b) return;
      F[values] = b.dataset.v; saveF();
      el.querySelectorAll('.chip').forEach((c) => c.setAttribute('aria-pressed', c === b));
      render();
    };
  }
  function buildChips() {
    chipRow($('cats'), 'cat', 'category', 'Все блюда');
    const counts = {};
    ALL.forEach((r) => { if (!S.hidden.has(r.id) && r.region) counts[r.region] = (counts[r.region] || 0) + 1; });
    if (F.cuisine && !counts[F.cuisine]) F.cuisine = '';
    $('cuisines').innerHTML = '<option value="">Все кухни</option>' + Object.keys(counts).sort((a, b) => a.localeCompare(b, 'ru'))
      .map((k) => `<option value="${esc(k)}">${esc(k)} (${counts[k]})</option>`).join('');
  }

  function match(r) {
    if (S.hidden.has(r.id)) return false;
    if (F.fav && !S.isFav(r.id)) return false;
    if (F.cat && r.category !== F.cat) return false;
    if (F.cuisine && r.region !== F.cuisine) return false;
    if (F.time && !(r.total_min && r.total_min <= F.time)) return false;
    if (F.q) {
      const hay = norm([r.title, r.subtitle, r.cuisine, r.region, r.category, (r.tags || []).join(' '), (r.ingredients || []).join(' ')].join(' '));
      return norm(F.q).split(/\s+/).filter(Boolean).every((w) => hay.includes(w));
    }
    return true;
  }
  const SORTS = {
    new: (a, b) => String(b.added || '').localeCompare(String(a.added || '')) || a.title.localeCompare(b.title, 'ru'),
    old: (a, b) => String(a.added || '').localeCompare(String(b.added || '')) || a.title.localeCompare(b.title, 'ru'),
    az: (a, b) => a.title.localeCompare(b.title, 'ru'),
    kcal: (a, b) => (a.kcal || 1e9) - (b.kcal || 1e9),
    protein: (a, b) => (b.protein || 0) - (a.protein || 0),
    time: (a, b) => (a.total_min || 1e9) - (b.total_min || 1e9),
  };

  const kbju = (r) => (r.kcal ? `Б ${Math.round(r.protein)}, Ж ${Math.round(r.fat)}, У ${Math.round(r.carb)}` : '');
  const facts = (r) => [r.total_min && `${r.total_min} мин`, r.kcal && `${Math.round(r.kcal)} ккал`].filter(Boolean).join(', ');
  const STAR = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l2.8 5.8 6.2.9-4.5 4.4 1.1 6.3L12 17.4l-5.6 3 1.1-6.3L3 9.7l6.2-.9z"/></svg>';
  const BIN = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10 11v5M14 11v5"/></svg>';

  function tile(r) {
    const fav = S.isFav(r.id);
    const c = window.Dish.field(r);
    return `<article class="tile" data-id="${esc(r.id)}" style="--field:${c.bg};--field-ink:${c.ink}">
      <div class="tile-dish">${window.Dish.svg(r)}</div>
      <div class="tile-t">
        <h3><a href="recipe.html?id=${encodeURIComponent(r.id)}">${esc(window.Dish.nb(r.title))}</a></h3>
        <p class="tile-s">${esc(r.subtitle)}</p>
      </div>
      <p class="tile-f"><b>${facts(r)}</b><span>${kbju(r)}</span></p>
      <div class="tile-a">
        <button type="button" data-act="fav" aria-pressed="${fav}" title="${fav ? 'Убрать из избранного' : 'В избранное'}" aria-label="Избранное: ${esc(r.title)}">${STAR}</button>
        <button type="button" data-act="del" title="Удалить" aria-label="Удалить: ${esc(r.title)}">${BIN}</button>
      </div>
    </article>`;
  }
  const peek = (r) => { try { sessionStorage.setItem('rcp:peek', JSON.stringify(r)); } catch (e) { /* ignore */ } };

  let shown = '';
  function render() {
    if (document.activeElement !== $('q')) $('q').value = F.q;
    $('only-fav').setAttribute('aria-pressed', F.fav);
    $('time').value = String(F.time);
    $('sort').value = F.sort;
    $('cuisines').value = F.cuisine;
    const list = ALL.filter(match).sort(SORTS[F.sort] || SORTS.new);
    const visible = ALL.filter((r) => !S.hidden.has(r.id)).length;
    $('count').textContent = broken ? 'Список рецептов не загрузился' : list.length === visible ? `${visible} ${plural(visible)}` : `${list.length} из ${visible}`;
    /* a star only repaints its button, so the grid doesn't blink */
    const sig = list.map((r) => r.id).join();
    if (sig !== shown || !list.length) { shown = sig; $('grid').innerHTML = list.map(tile).join(''); } else {
      $('grid').querySelectorAll('.tile').forEach((el) => {
        const on = S.isFav(el.dataset.id); const b = el.querySelector('[data-act="fav"]');
        b.setAttribute('aria-pressed', on); b.title = on ? 'Убрать из избранного' : 'В избранное';
      });
    }
    window.Table.set(list, { facts, open: (r) => { peek(r); location.href = 'recipe.html?id=' + encodeURIComponent(r.id); } });
    const empty = $('empty');
    empty.hidden = list.length > 0;
    if (!list.length) empty.textContent = broken ? 'Проверьте интернет и обновите страницу.' : visible ? (F.fav && !S.favs.size ? 'В избранном пока пусто. Нажмите звезду на карточке рецепта.' : 'Ничего не нашлось. Попробуйте убрать часть фильтров.') : 'Рецептов пока нет.';
    $('foot').innerHTML = S.canWrite() ? '<p>Избранное синхронизируется с GitHub.</p>' :
      '<p>Избранное хранится в этом браузере.</p><button type="button" id="foot-set">Включить синхронизацию</button>';
    const fs = $('foot-set'); if (fs) fs.onclick = () => window.openSettings();
  }
  const plural = (n) => { const m10 = n % 10, m100 = n % 100; return m10 === 1 && m100 !== 11 ? 'рецепт' : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? 'рецепта' : 'рецептов'; };

  $('grid').addEventListener('click', async (e) => {
    const el = e.target.closest('.tile'); if (!el) return;
    const id = el.dataset.id;
    const b = e.target.closest('button[data-act]');
    if (!b) { if (e.target.closest('a')) { peek(ALL.find((x) => x.id === id)); el.querySelector('.tile-dish').style.viewTransitionName = 'dish'; } return; }
    const r = ALL.find((x) => x.id === id);
    if (b.dataset.act === 'fav') { S.toggleFav(id); render(); return; }
    if (b.dataset.act === 'del') {
      const how = S.canWrite() ? 'Рецепт будет удалён из репозитория.' : 'Рецепт будет скрыт в этом браузере (для полного удаления включите синхронизацию в настройках).';
      if (!confirm(`Удалить «${r ? r.title : id}»?\n${how}`)) return;
      try {
        const res = await S.remove(id);
        S.toast(res === 'deleted' ? 'Удалено. Каталог обновится примерно через минуту.' : 'Скрыто. Вернуть можно в настройках.');
        buildChips(); render();
      } catch (err) { S.toast('Не удалось удалить: ' + err.message); }
    }
  });

  let qt;
  $('q').addEventListener('input', (e) => { clearTimeout(qt); qt = setTimeout(() => { F.q = e.target.value; saveF(); render(); if (F.q && $('list').getBoundingClientRect().top > 90) $('list').scrollIntoView(); }, 160); });
  $('only-fav').addEventListener('click', () => { F.fav = !F.fav; saveF(); render(); });
  $('cuisines').addEventListener('change', (e) => { F.cuisine = e.target.value; saveF(); render(); });
  $('time').addEventListener('change', (e) => { F.time = Number(e.target.value); saveF(); render(); });
  $('sort').addEventListener('change', (e) => { F.sort = e.target.value; saveF(); render(); });
  $('settings-btn').addEventListener('click', () => window.openSettings());
  $('pick').addEventListener('click', () => { const r = ALL.find((x) => $('pick').href.endsWith('?id=' + encodeURIComponent(x.id))); if (r) peek(r); });
  S.onChange(render);

  load();
  S.pullFavs();
})();

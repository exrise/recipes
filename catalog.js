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

  async function load() {
    try {
      const r = await fetch('recipes/index.json?t=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) throw new Error(r.status);
      ALL = await r.json();
    } catch (e) {
      $('count').textContent = 'Не удалось загрузить список рецептов';
      ALL = [];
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
      keys.map((k) => `<button class="chip" type="button" data-v="${esc(k)}" aria-pressed="${F[values] === k}">${esc(k)} <span style="opacity:.6">${counts[k]}</span></button>`).join('');
    el.onclick = (e) => {
      const b = e.target.closest('.chip'); if (!b) return;
      F[values] = b.dataset.v; saveF();
      el.querySelectorAll('.chip').forEach((c) => c.setAttribute('aria-pressed', c === b));
      render();
    };
  }
  function buildChips() {
    chipRow($('cats'), 'cat', 'category', 'Все блюда');
    chipRow($('cuisines'), 'cuisine', 'region', 'Все кухни');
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

  function card(r) {
    const fav = S.isFav(r.id);
    const facts = [];
    if (r.kcal) facts.push(`<span class="fact kcal">${Math.round(r.kcal)} ккал</span>`);
    if (r.kcal) facts.push(`<span class="fact">Б ${Math.round(r.protein)} · Ж ${Math.round(r.fat)} · У ${Math.round(r.carb)}</span>`);
    if (r.total_min) facts.push(`<span class="fact">⏱ ${r.total_min} мин</span>`);
    return `<a class="card" href="recipe.html?id=${encodeURIComponent(r.id)}" data-id="${esc(r.id)}">
      <div class="eyebrow">${esc([r.cuisine, r.category].filter(Boolean).join(' · '))}</div>
      <h2>${esc(r.title)}</h2>
      ${r.subtitle ? `<p>${esc(r.subtitle)}</p>` : ''}
      <div class="facts">${facts.join('')}</div>
      <div class="card-actions">
        <button class="ca star" type="button" data-act="fav" aria-pressed="${fav}" title="${fav ? 'Убрать из избранного' : 'В избранное'}" aria-label="Избранное">${fav ? '★' : '☆'}</button>
        <button class="ca" type="button" data-act="del" title="Удалить" aria-label="Удалить">🗑</button>
      </div>
    </a>`;
  }

  function render() {
    $('q').value = F.q;
    $('only-fav').setAttribute('aria-pressed', F.fav);
    $('time').value = String(F.time);
    $('sort').value = F.sort;
    const list = ALL.filter(match).sort(SORTS[F.sort] || SORTS.new);
    const visible = ALL.filter((r) => !S.hidden.has(r.id)).length;
    $('count').textContent = list.length === visible ? `${visible} ${plural(visible)}` : `${list.length} из ${visible}`;
    $('grid').innerHTML = list.map(card).join('');
    const empty = $('empty');
    empty.hidden = list.length > 0;
    if (!list.length) empty.textContent = visible ? (F.fav && !S.favs.size ? 'В избранном пока пусто: нажмите ☆ на карточке.' : 'Ничего не нашлось. Попробуйте убрать фильтры.') : 'Рецептов пока нет.';
    $('foot').innerHTML = S.canWrite() ? 'Синхронизация с GitHub включена.' :
      'Избранное хранится в этом браузере. <button type="button" id="foot-set">Включить синхронизацию</button>';
    const fs = $('foot-set'); if (fs) fs.onclick = () => window.openSettings();
  }
  const plural = (n) => { const m10 = n % 10, m100 = n % 100; return m10 === 1 && m100 !== 11 ? 'рецепт' : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? 'рецепта' : 'рецептов'; };

  $('grid').addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-act]'); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    const id = b.closest('.card').dataset.id;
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
  $('q').addEventListener('input', (e) => { clearTimeout(qt); qt = setTimeout(() => { F.q = e.target.value; saveF(); render(); }, 120); });
  $('only-fav').addEventListener('click', () => { F.fav = !F.fav; saveF(); render(); });
  $('time').addEventListener('change', (e) => { F.time = Number(e.target.value); saveF(); render(); });
  $('sort').addEventListener('change', (e) => { F.sort = e.target.value; saveF(); render(); });
  $('settings-btn').addEventListener('click', () => window.openSettings());
  S.onChange(render);

  load();
  S.pullFavs();
})();

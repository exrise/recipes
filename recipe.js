/* Recipe engine v1 — renders a recipe from <script id="recipe-data" type="application/json">.
   Editable grams and servings, live nutrition (per-100 g data per ingredient), FDA Nutrition Facts,
   step timers, PDF export through the viewer's downloads capability. */
(function () {
  'use strict';

  const app = document.getElementById('app');
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  let R;
  try {
    R = JSON.parse(document.getElementById('recipe-data').textContent);
  } catch (e) {
    app.innerHTML = '<div class="wrap"><p class="msg">Не удалось прочитать данные рецепта: ' + esc(e.message) + '</p></div>';
    return;
  }

  /* ---------------- nutrient catalogue (FDA units; DV = 2020+ adult values) ---------------- */
  const N = {
    kcal: { ru: 'Калории', u: 'ккал' },
    protein: { ru: 'Белки', u: 'г', dv: 50 },
    fat: { ru: 'Жиры', u: 'г', dv: 78 },
    sat: { ru: 'насыщенные', u: 'г', dv: 20, sub: 1 },
    trans: { ru: 'трансжиры', u: 'г', sub: 1 },
    mono: { ru: 'мононенасыщенные', u: 'г', sub: 1 },
    poly: { ru: 'полиненасыщенные', u: 'г', sub: 1 },
    chol: { ru: 'Холестерин', u: 'мг', dv: 300 },
    carb: { ru: 'Углеводы', u: 'г', dv: 275 },
    fiber: { ru: 'клетчатка', u: 'г', dv: 28, sub: 1 },
    sugar: { ru: 'сахара', u: 'г', sub: 1 },
    added: { ru: 'добавленный сахар', u: 'г', dv: 50, sub: 2 },
    na: { ru: 'Натрий', u: 'мг', dv: 2300 },
    vitA: { ru: 'Витамин A (RAE)', u: 'мкг', dv: 900, en: 'Vitamin A', eu: 'mcg', step: 10 },
    vitC: { ru: 'Витамин C', u: 'мг', dv: 90, en: 'Vitamin C', eu: 'mg', step: 0.1 },
    vitD: { ru: 'Витамин D', u: 'мкг', dv: 20, en: 'Vitamin D', eu: 'mcg', step: 0.1 },
    vitE: { ru: 'Витамин E', u: 'мг', dv: 15, en: 'Vitamin E', eu: 'mg', step: 0.1 },
    vitK: { ru: 'Витамин K', u: 'мкг', dv: 120, en: 'Vitamin K', eu: 'mcg', step: 0.1 },
    b1: { ru: 'B1 (тиамин)', u: 'мг', dv: 1.2, en: 'Thiamin', eu: 'mg', step: 0.01 },
    b2: { ru: 'B2 (рибофлавин)', u: 'мг', dv: 1.3, en: 'Riboflavin', eu: 'mg', step: 0.01 },
    b3: { ru: 'B3 (ниацин)', u: 'мг', dv: 16, en: 'Niacin', eu: 'mg', step: 0.1 },
    b6: { ru: 'B6', u: 'мг', dv: 1.7, en: 'Vitamin B6', eu: 'mg', step: 0.01 },
    folate: { ru: 'B9 (фолат)', u: 'мкг', dv: 400, en: 'Folate', eu: 'mcg DFE', step: 1 },
    b12: { ru: 'B12', u: 'мкг', dv: 2.4, en: 'Vitamin B12', eu: 'mcg', step: 0.01 },
    ca: { ru: 'Кальций', u: 'мг', dv: 1300, en: 'Calcium', eu: 'mg', step: 10 },
    fe: { ru: 'Железо', u: 'мг', dv: 18, en: 'Iron', eu: 'mg', step: 0.1 },
    k: { ru: 'Калий', u: 'мг', dv: 4700, en: 'Potassium', eu: 'mg', step: 10 },
    mg: { ru: 'Магний', u: 'мг', dv: 420, en: 'Magnesium', eu: 'mg', step: 1 },
    p: { ru: 'Фосфор', u: 'мг', dv: 1250, en: 'Phosphorus', eu: 'mg', step: 10 },
    zn: { ru: 'Цинк', u: 'мг', dv: 11, en: 'Zinc', eu: 'mg', step: 0.1 },
    se: { ru: 'Селен', u: 'мкг', dv: 55, en: 'Selenium', eu: 'mcg', step: 0.1 },
  };
  const KEYS = Object.keys(N);
  const MICRO_REQ = ['vitD', 'ca', 'fe', 'k'];
  const MICRO_VOL = ['vitA', 'vitC', 'vitE', 'vitK', 'b1', 'b2', 'b3', 'b6', 'folate', 'b12', 'p', 'mg', 'zn', 'se'];

  /* ---------------- number formatting ---------------- */
  const ru = (v, d) => Number(v).toLocaleString('ru-RU', { maximumFractionDigits: d || 0, minimumFractionDigits: 0 });
  const r1 = (v) => Math.round(v * 10) / 10;
  const gramsStr = (v) => (v < 10 ? ru(r1(v), 1) : ru(Math.round(v)));
  const smart = (v) => (v === 0 ? '0' : Math.abs(v) < 1 ? ru(v, 2) : Math.abs(v) < 10 ? ru(v, 1) : ru(v, 0));
  const parseNum = (s) => {
    const t = String(s).trim().replace(/\s/g, '').replace(',', '.');
    if (t === '') return null;
    const v = Number(t);
    return Number.isFinite(v) && v >= 0 ? v : NaN;
  };
  const decimals = (step) => (step >= 1 ? 0 : String(step).split('.')[1].length);
  const en = (v, d) => Number(v).toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: 0 });

  /* FDA rounding, 21 CFR 101.9 */
  const fda = {
    kcal: (x) => (x < 5 ? 0 : x <= 50 ? Math.round(x / 5) * 5 : Math.round(x / 10) * 10),
    fat: (x) => (x < 0.5 ? '0' : x < 5 ? en(Math.round(x * 2) / 2, 1) : en(Math.round(x), 0)),
    chol: (x) => (x < 2 ? '0' : x <= 5 ? 'less than 5' : en(Math.round(x / 5) * 5, 0)),
    na: (x) => (x < 5 ? '0' : x <= 140 ? en(Math.round(x / 5) * 5, 0) : en(Math.round(x / 10) * 10, 0)),
    carb: (x) => (x < 0.5 ? '0' : x < 1 ? 'less than 1' : en(Math.round(x), 0)),
  };
  const dvMacro = (x, dv) => Math.round((x / dv) * 100);
  const dvMicro = (x, dv) => {
    const p = (x / dv) * 100;
    if (p < 2) return 0;
    if (p <= 10) return Math.round(p / 2) * 2;
    if (p <= 50) return Math.round(p / 5) * 5;
    return Math.round(p / 10) * 10;
  };

  /* ---------------- state ---------------- */
  const ings = (R.ingredients || []).map((it, i) => Object.assign({ id: it.id || 'i' + i }, it));
  const byId = Object.fromEntries(ings.map((it) => [it.id, it]));
  const isCount = (it) => it.count != null;
  const baseVal = (it) => (isCount(it) ? Number(it.count) : Number(it.g) || 0);
  const baseServings = Math.max(1, Number(R.servings) || 2);

  const fresh = () => ({
    v: Object.fromEntries(ings.map((it) => [it.id, baseVal(it)])),
    servings: baseServings,
    scale: true,
    yieldManual: null,
    done: [],
  });
  const storeKey = 'rcp:v1:' + (R.id || R.title || 'recipe');
  let S = fresh();
  try {
    const saved = JSON.parse(localStorage.getItem(storeKey) || 'null');
    if (saved && saved.v && ings.every((it) => typeof saved.v[it.id] === 'number')) S = Object.assign(fresh(), saved);
  } catch (e) { /* storage unavailable — start fresh */ }
  const persist = () => { try { localStorage.setItem(storeKey, JSON.stringify(S)); } catch (e) { /* ignore */ } };

  const gramsOf = (it, v) => (isCount(it) ? v * (Number(it.piece_g) || 0) : v);
  const rawSum = (vals) => ings.reduce((a, it) => a + gramsOf(it, vals[it.id]), 0);
  const baseRaw = rawSum(Object.fromEntries(ings.map((it) => [it.id, baseVal(it)])));
  const baseYield = Number(R.yield_g) || baseRaw;

  function totals() {
    const t = Object.fromEntries(KEYS.map((k) => [k, 0]));
    for (const it of ings) {
      const g = gramsOf(it, S.v[it.id]);
      const n = it.n || {};
      for (const k of KEYS) t[k] += (g / 100) * (Number(n[k]) || 0);
    }
    return t;
  }
  const yieldNow = () => (S.yieldManual != null ? S.yieldManual : baseRaw ? (baseYield * rawSum(S.v)) / baseRaw : 0);
  const ingKcal = (it) => (gramsOf(it, S.v[it.id]) / 100) * (Number((it.n || {}).kcal) || 0);
  const isChanged = (it) => Math.abs(S.v[it.id] - baseVal(it) * (S.scale ? S.servings / baseServings : 1)) > 1e-6;
  const anyChanged = () => S.servings !== baseServings || S.yieldManual != null || ings.some((it) => Math.abs(S.v[it.id] - baseVal(it)) > 1e-6);
  const missingData = ings.filter((it) => !it.n);

  /* countable items: "шт" by default; a custom unit (e.g. "кап." for sweetener drops) is shown in whole units */
  const unitOf = (it) => it.unit || 'шт';
  const countStr = (it, v) => (it.unit ? ru(v > 0 ? Math.max(1, Math.round(v)) : 0) : ru(r1(v), 1));
  const amtText = (it, mult) => {
    const v = S.v[it.id] * (mult || 1);
    return isCount(it) ? countStr(it, v) + ' ' + unitOf(it) : gramsStr(v) + ' г';
  };
  const altText = (it) => {
    if (!it.alt) return '';
    const v = gramsOf(it, S.v[it.id]) * (Number(it.alt.ratio) || 0);
    return 'или ' + gramsStr(v) + ' г ' + (it.alt.label || '');
  };

  /* ---------------- render: shell ---------------- */
  const meta = [];
  if (R.time && R.time.active_min) meta.push('Активно <b>' + ru(R.time.active_min) + ' мин</b>');
  if (R.time && R.time.total_min) meta.push('Всего <b>' + ru(R.time.total_min) + ' мин</b>');
  if (R.equipment && R.equipment.length) meta.push('Посуда <b>' + esc(R.equipment.join(', ')) + '</b>');

  app.innerHTML = `
  <div class="wrap">
    <header class="head">
      ${R.cuisine ? `<div class="eyebrow">${esc(R.cuisine)}</div>` : ''}
      <h1 class="title">${esc(R.title || 'Рецепт')}</h1>
      ${R.subtitle ? `<p class="subtitle">${esc(R.subtitle)}</p>` : ''}
      ${meta.length ? `<div class="meta">${meta.map((m) => `<span>${m}</span>`).join('')}</div>` : ''}
    </header>

    <div class="controls">
      <div class="ctl-group">
        <span class="ctl-label" id="lbl-serv">Порций</span>
        <div class="stepper" role="group" aria-labelledby="lbl-serv">
          <button type="button" id="serv-dec" aria-label="Меньше порций">−</button>
          <output id="serv-out" aria-live="polite"></output>
          <button type="button" id="serv-inc" aria-label="Больше порций">+</button>
        </div>
      </div>
      <label class="check"><input type="checkbox" id="scale-tog"> Пересчитывать граммы под порции</label>
      <button type="button" class="linkbtn" id="reset">Вернуть исходный рецепт</button>
    </div>

    <div class="cols">
      <aside class="side">
        <section>
          <h2 class="sec">Ингредиенты</h2>
          <ul class="ing-list" id="ing-list"></ul>
          <div class="live" id="live"></div>
          <label class="yield">Выход готового блюда
            <span class="qty"><input id="yield-in" type="text" inputmode="decimal" autocomplete="off" aria-label="Выход готового блюда, граммы"><span class="u">г</span></span>
          </label>
        </section>
      </aside>

      <main class="main">
        <section>
          <h2 class="sec">Приготовление</h2>
          <ol class="steps" id="steps"></ol>
        </section>
        ${R.substitutions && R.substitutions.length ? `
        <section>
          <h2 class="sec">Замены</h2>
          <div class="card"><ul class="subs">${R.substitutions.map((s) => `
            <li><span class="sw">${esc(s.from)}<span class="arrow">→</span>${esc(s.to)}</span>${s.effect ? `<span class="fx">${esc(s.effect)}</span>` : ''}</li>`).join('')}
          </ul></div>
        </section>` : ''}
        ${R.notes && R.notes.length ? `
        <section>
          <h2 class="sec">Заметки</h2>
          <div class="card"><ul class="notes">${R.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul></div>
        </section>` : ''}
      </main>
    </div>

    <section class="nut" id="nutrition">
      <h2 class="sec">Пищевая ценность</h2>
      <div class="nut-grid">
        <div id="nf"></div>
        <div class="extra-wrap"><table class="extra" id="extra"></table></div>
      </div>
      <p class="fine" id="nut-fine"></p>
      <div class="actions">
        <button type="button" class="btn primary" id="pdf-btn" hidden>Скачать PDF</button>
        <button type="button" class="btn" id="copy-btn">Скопировать КБЖУ</button>
      </div>
      <p class="msg" id="act-msg" role="status"></p>
      <textarea id="copy-fallback" readonly hidden rows="8" style="width:100%;font-family:var(--f-mono);font-size:13px;border-radius:8px;border:1px solid var(--line);background:var(--surface);padding:10px"></textarea>
    </section>
  </div>
  <div class="dock" id="dock" hidden></div>`;

  const $ = (id) => document.getElementById(id);

  /* ---------------- ingredients ---------------- */
  function renderIngredients() {
    let html = '';
    let lastGroup = null;
    for (const it of ings) {
      if (it.group && it.group !== lastGroup) html += `<li class="ing-group">${esc(it.group)}</li>`;
      lastGroup = it.group || lastGroup;
      const val = S.v[it.id];
      const shown = isCount(it) ? countStr(it, val) : gramsStr(val);
      html += `
      <li class="ing${isChanged(it) ? ' changed' : ''}" data-id="${esc(it.id)}">
        <div class="ing-name">
          <span class="nm">${esc(it.name)}</span>${it.optional ? ' <span class="opt">по желанию</span>' : ''}
          <span class="alt" data-alt="${esc(it.id)}">${esc([altText(it), it.note].filter(Boolean).join(' · '))}${it.n ? `<span data-kc="${esc(it.id)}"></span>` : ''}</span>
        </div>
        <label class="qty">
          <input id="q-${esc(it.id)}" data-id="${esc(it.id)}" type="text" inputmode="decimal" autocomplete="off" value="${shown}" aria-label="${esc(it.name)}, ${isCount(it) ? esc(unitOf(it)) : 'граммов'}">
          <span class="u">${isCount(it) ? esc(unitOf(it)) : 'г'}</span>
        </label>
      </li>`;
    }
    $('ing-list').innerHTML = html;
  }

  $('ing-list').addEventListener('input', (e) => {
    const inp = e.target.closest('input[data-id]');
    if (!inp) return;
    const v = parseNum(inp.value);
    if (v === null || Number.isNaN(v)) return;
    S.v[inp.dataset.id] = v;
    inp.closest('.ing').classList.toggle('changed', isChanged(byId[inp.dataset.id]));
    update();
  });
  $('ing-list').addEventListener('focusout', (e) => {
    const inp = e.target.closest('input[data-id]');
    if (!inp) return;
    const it = byId[inp.dataset.id];
    inp.value = isCount(it) ? countStr(it, S.v[it.id]) : gramsStr(S.v[it.id]);
  });

  /* ---------------- servings / scale / yield / reset ---------------- */
  function setServings(n) {
    n = Math.max(1, Math.min(50, n));
    if (n === S.servings) return;
    if (S.scale) {
      const f = n / S.servings;
      for (const it of ings) S.v[it.id] *= f;
      if (S.yieldManual != null) S.yieldManual *= f;
    }
    S.servings = n;
    renderIngredients();
    update();
  }
  $('serv-dec').addEventListener('click', () => setServings(S.servings - 1));
  $('serv-inc').addEventListener('click', () => setServings(S.servings + 1));
  $('scale-tog').addEventListener('change', (e) => { S.scale = e.target.checked; persist(); });
  $('yield-in').addEventListener('input', (e) => {
    const v = parseNum(e.target.value);
    if (v === null) { S.yieldManual = null; update(true); return; }
    if (Number.isNaN(v) || v <= 0) return;
    S.yieldManual = v;
    update(true);
  });
  $('yield-in').addEventListener('focusout', () => { $('yield-in').value = ru(Math.round(yieldNow())); });
  $('reset').addEventListener('click', () => {
    const done = S.done;
    S = fresh();
    S.done = done;
    renderIngredients();
    update();
  });

  /* ---------------- steps ---------------- */
  const PH = /\{([A-Za-z0-9_-]+)(?:\*([0-9]*\.?[0-9]+))?\}/g;
  function stepHTML(text) {
    return esc(text).replace(PH, (m, id, mult) => {
      const it = byId[id];
      if (!it) return m;
      return `<span class="amt" data-amt="${esc(id)}" data-mult="${mult || 1}">${amtText(it, Number(mult) || 1)}</span>`;
    });
  }
  const steps = R.steps || [];
  const mmss = (s) => { s = Math.max(0, Math.ceil(s)); const h = Math.floor(s / 3600); const m = Math.floor((s % 3600) / 60); const x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };

  $('steps').innerHTML = steps.map((st, i) => `
    <li class="step" id="step-${i}">
      <button type="button" class="st-num" data-done="${i}" aria-pressed="false" aria-label="Шаг ${i + 1}: отметить выполненным">${i + 1}</button>
      <div class="st-body">
        ${st.title ? `<h3 class="st-title">${esc(st.title)}</h3>` : ''}
        <p class="st-text">${stepHTML(st.text || '')}</p>
        ${st.timer ? `<div class="timer-row"><button type="button" class="timer" data-timer="${i}"></button><button type="button" class="timer-reset" data-treset="${i}" hidden>Сбросить</button></div>` : ''}
      </div>
    </li>`).join('');

  function renderDone() {
    steps.forEach((_, i) => {
      const el = $('step-' + i);
      const d = S.done.includes(i);
      el.classList.toggle('done', d);
      el.querySelector('.st-num').setAttribute('aria-pressed', String(d));
    });
  }
  $('steps').addEventListener('click', (e) => {
    const d = e.target.closest('[data-done]');
    if (d) {
      const i = Number(d.dataset.done);
      S.done = S.done.includes(i) ? S.done.filter((x) => x !== i) : S.done.concat(i);
      renderDone();
      persist();
      return;
    }
    const t = e.target.closest('[data-timer]');
    if (t) { toggleTimer(Number(t.dataset.timer)); return; }
    const r = e.target.closest('[data-treset]');
    if (r) resetTimer(Number(r.dataset.treset));
  });

  /* ---------------- timers ---------------- */
  const T = {};
  steps.forEach((st, i) => { if (st.timer) T[i] = { total: Number(st.timer), left: Number(st.timer), endAt: 0, state: 'idle' }; });
  let tick = null;
  let audio = null;
  let wake = null;

  function ensureAudio() {
    try {
      if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === 'suspended') audio.resume();
    } catch (e) { audio = null; }
  }
  function beep() {
    if (!audio) return;
    try {
      const now = audio.currentTime;
      for (let r = 0; r < 2; r++) for (let k = 0; k < 3; k++) {
        const o = audio.createOscillator();
        const g = audio.createGain();
        o.frequency.value = 880;
        const t0 = now + r * 1.4 + k * 0.28;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.4, t0 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.2);
        o.connect(g).connect(audio.destination);
        o.start(t0); o.stop(t0 + 0.22);
      }
    } catch (e) { /* ignore */ }
    try { navigator.vibrate && navigator.vibrate([300, 150, 300, 150, 300]); } catch (e) { /* ignore */ }
  }
  async function syncWake() {
    const need = Object.values(T).some((t) => t.state === 'running');
    try {
      if (need && !wake && navigator.wakeLock && document.visibilityState === 'visible') {
        wake = await navigator.wakeLock.request('screen');
        wake.addEventListener('release', () => { wake = null; });
      } else if (!need && wake) { await wake.release(); wake = null; }
    } catch (e) { wake = null; }
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { tickAll(); syncWake(); } });

  function toggleTimer(i) {
    ensureAudio();
    const t = T[i];
    if (t.state === 'finished') { resetTimer(i); return; }
    if (t.state === 'running') { t.left = Math.max(0, (t.endAt - Date.now()) / 1000); t.state = 'paused'; }
    else { t.endAt = Date.now() + t.left * 1000; t.state = 'running'; }
    renderTimers(); syncWake(); ensureTick();
  }
  function resetTimer(i) {
    const t = T[i];
    t.left = t.total; t.state = 'idle';
    renderTimers(); syncWake();
  }
  function ensureTick() {
    const any = Object.values(T).some((t) => t.state === 'running');
    if (any && !tick) tick = setInterval(tickAll, 250);
    if (!any && tick) { clearInterval(tick); tick = null; }
  }
  function tickAll() {
    let fired = false;
    for (const t of Object.values(T)) {
      if (t.state !== 'running') continue;
      t.left = (t.endAt - Date.now()) / 1000;
      if (t.left <= 0) { t.left = 0; t.state = 'finished'; fired = true; }
    }
    if (fired) { beep(); syncWake(); }
    renderTimers(); ensureTick();
  }
  function renderTimers() {
    let dock = '';
    for (const [i, t] of Object.entries(T)) {
      const b = document.querySelector(`[data-timer="${i}"]`);
      const rs = document.querySelector(`[data-treset="${i}"]`);
      b.classList.toggle('running', t.state === 'running');
      b.classList.toggle('finished', t.state === 'finished');
      b.textContent = t.state === 'finished' ? 'Готово ✓' : (t.state === 'running' ? '❚❚ ' : '▶ ') + mmss(t.left);
      b.setAttribute('aria-label', t.state === 'running' ? 'Пауза таймера' : t.state === 'finished' ? 'Таймер закончился, сбросить' : 'Запустить таймер ' + mmss(t.left));
      rs.hidden = t.state === 'idle' || t.state === 'finished';
      $('step-' + i).classList.toggle('active', t.state === 'running' || t.state === 'finished');
      if (t.state !== 'idle') {
        dock += `<button type="button" data-goto="${i}" class="${t.state}">${Number(i) + 1} · ${t.state === 'finished' ? 'готово' : mmss(t.left)}</button>`;
      }
    }
    $('dock').innerHTML = dock;
    $('dock').hidden = !dock;
  }
  $('dock').addEventListener('click', (e) => {
    const g = e.target.closest('[data-goto]');
    if (!g) return;
    const el = $('step-' + g.dataset.goto);
    el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
  });

  /* ---------------- nutrition ---------------- */
  function labelHTML(per, servings, sizeG) {
    const row = (cls, name, amount, dv) => `<div class="nf-row ${cls}"><span class="k">${name} ${amount}</span><span class="dv">${dv == null ? '' : dv + '%'}</span></div>`;
    const g = (s) => s + 'g';
    const mg = (s) => s + 'mg';
    const micro = (k) => {
      const d = N[k];
      const amt = en(Math.round(per[k] / d.step) * d.step, decimals(d.step));
      return `<div class="nf-row"><span class="k">${d.en} ${amt}${d.eu}</span><span class="dvp">${dvMicro(per[k], d.dv)}%</span></div>`;
    };
    const vol = MICRO_VOL.filter((k) => dvMicro(per[k], N[k].dv) >= 2);
    return `
    <div class="nf" role="table" aria-label="Nutrition Facts">
      <div class="nf-title">Nutrition Facts</div>
      <div class="nf-rule"></div>
      <div class="nf-servings">${servings} serving${servings === 1 ? '' : 's'} per container</div>
      <div class="nf-size"><span>Serving size</span><span>1 serving (${Math.round(sizeG)}g)</span></div>
      <div class="nf-rule thick"></div>
      <div class="nf-amt">Amount per serving</div>
      <div class="nf-cal"><span class="l">Calories</span><span class="v">${fda.kcal(per.kcal)}</span></div>
      <div class="nf-rule med"></div>
      <div class="nf-dvh">% Daily Value*</div>
      ${row('', '<b>Total Fat</b>', g(fda.fat(per.fat)), dvMacro(per.fat, 78))}
      ${row('ind', 'Saturated Fat', g(fda.fat(per.sat)), dvMacro(per.sat, 20))}
      ${row('ind', '<i>Trans</i> Fat', g(fda.fat(per.trans)), null)}
      ${row('ind', 'Polyunsaturated Fat', g(fda.fat(per.poly)), null)}
      ${row('ind', 'Monounsaturated Fat', g(fda.fat(per.mono)), null)}
      ${row('', '<b>Cholesterol</b>', mg(fda.chol(per.chol)), dvMacro(per.chol, 300))}
      ${row('', '<b>Sodium</b>', mg(fda.na(per.na)), dvMacro(per.na, 2300))}
      ${row('', '<b>Total Carbohydrate</b>', g(fda.carb(per.carb)), dvMacro(per.carb, 275))}
      ${row('ind', 'Dietary Fiber', g(fda.carb(per.fiber)), dvMacro(per.fiber, 28))}
      ${row('ind', 'Total Sugars', g(fda.carb(per.sugar)), null)}
      ${row('ind2', 'Includes ' + g(fda.carb(per.added)) + ' Added Sugars', '', dvMacro(per.added, 50))}
      ${row('', '<b>Protein</b>', g(fda.carb(per.protein)), null)}
      <div class="nf-rule thick"></div>
      <div class="nf-vit">${MICRO_REQ.map(micro).join('')}${vol.map(micro).join('')}</div>
      <div class="nf-rule med"></div>
      <div class="nf-foot">* The % Daily Value (DV) tells you how much a nutrient in a serving of food contributes to a daily diet. 2,000 calories a day is used for general nutrition advice.</div>
    </div>`.replace(/<span class="dvp">/g, '<span class="dv">');
  }

  function extraHTML(per, p100, tot) {
    const grp = (name) => `<tr class="grp"><td colspan="4">${name}</td></tr>`;
    const line = (k) => {
      const d = N[k];
      return `<tr><td${d.sub ? ` class="sub${d.sub}"` : ''}>${d.ru}, ${d.u}</td><td class="v">${smart(per[k])}</td><td class="v">${smart(p100[k])}</td><td class="v">${smart(tot[k])}</td></tr>`;
    };
    const salt = (o) => smart((o.na * 2.5) / 1000);
    return `
      <thead><tr><th>Нутриент</th><th>Порция</th><th>100 г</th><th>Всё</th></tr></thead>
      <tbody>
        ${grp('Основное')}
        ${['kcal', 'protein', 'fat', 'sat', 'trans', 'mono', 'poly', 'chol', 'carb', 'fiber', 'sugar', 'added', 'na'].map(line).join('')}
        <tr><td>Соль (из натрия), г</td><td class="v">${salt(per)}</td><td class="v">${salt(p100)}</td><td class="v">${salt(tot)}</td></tr>
        ${grp('Витамины')}
        ${['vitA', 'vitC', 'vitD', 'vitE', 'vitK', 'b1', 'b2', 'b3', 'b6', 'folate', 'b12'].map(line).join('')}
        ${grp('Минералы')}
        ${['ca', 'fe', 'k', 'mg', 'p', 'zn', 'se'].map(line).join('')}
      </tbody>`;
  }

  let last = null;
  function compute() {
    const tot = totals();
    const y = yieldNow();
    const per = {};
    const p100 = {};
    for (const k of KEYS) { per[k] = tot[k] / S.servings; p100[k] = y > 0 ? (tot[k] / y) * 100 : 0; }
    return { tot, per, p100, y, size: y / S.servings };
  }

  function update(fromYield) {
    const c = compute();
    last = c;
    $('serv-out').textContent = S.servings;
    $('scale-tog').checked = S.scale;
    $('reset').hidden = !anyChanged();
    if (!fromYield && document.activeElement !== $('yield-in')) $('yield-in').value = ru(Math.round(c.y));

    document.querySelectorAll('[data-amt]').forEach((el) => { el.textContent = amtText(byId[el.dataset.amt], Number(el.dataset.mult)); });
    for (const it of ings) {
      const a = document.querySelector(`[data-alt="${CSS.escape(it.id)}"]`);
      if (!a) continue;
      const parts = [altText(it), it.note].filter(Boolean).join(' · ');
      const kc = it.n ? ru(Math.round(ingKcal(it))) + ' ккал' : '';
      a.innerHTML = esc([parts, kc].filter(Boolean).join(' · '));
    }

    $('live').innerHTML = `<span>1 порция <b>${ru(Math.round(c.size))} г</b></span>
      <span><b>${ru(Math.round(c.per.kcal))}</b> ккал</span>
      <span>Б <b>${ru(r1(c.per.protein), 1)}</b></span>
      <span>Ж <b>${ru(r1(c.per.fat), 1)}</b></span>
      <span>У <b>${ru(r1(c.per.carb), 1)}</b></span>`;

    $('nf').innerHTML = labelHTML(c.per, S.servings, c.size);
    $('extra').innerHTML = extraHTML(c.per, c.p100, c.tot);
    $('nut-fine').textContent =
      'Расчёт по сырому весу ингредиентов и табличным данным (USDA и аналоги), поэтому это оценка ±10–15 %. Выход готового блюда ' +
      (S.yieldManual != null ? 'задан вручную' : 'оценочный: взвесьте блюдо и впишите вес, чтобы точнее посчитать «на 100 г» и размер порции') + '.' +
      (missingData.length ? ' Нет данных о составе: ' + missingData.map((i) => i.name).join(', ') + '.' : '');
    persist();
  }

  /* ---------------- copy ---------------- */
  function copyText() {
    const c = last;
    const p = c.per;
    const q = c.p100;
    return [
      `${R.title} — 1 порция (${Math.round(c.size)} г) из ${S.servings}`,
      `Калории: ${Math.round(p.kcal)} ккал`,
      `Белки: ${ru(r1(p.protein), 1)} г`,
      `Жиры: ${ru(r1(p.fat), 1)} г (насыщенные ${ru(r1(p.sat), 1)} г)`,
      `Углеводы: ${ru(r1(p.carb), 1)} г (клетчатка ${ru(r1(p.fiber), 1)} г, сахара ${ru(r1(p.sugar), 1)} г)`,
      `Натрий: ${Math.round(p.na)} мг`,
      `На 100 г: ${Math.round(q.kcal)} ккал · Б ${ru(r1(q.protein), 1)} · Ж ${ru(r1(q.fat), 1)} · У ${ru(r1(q.carb), 1)}`,
    ].join('\n');
  }
  const say = (t) => { $('act-msg').textContent = t; };
  $('copy-btn').addEventListener('click', () => {
    const txt = copyText();
    const fb = () => { const ta = $('copy-fallback'); ta.value = txt; ta.hidden = false; ta.focus(); ta.select(); say('Текст выделен — скопируйте его вручную.'); };
    try {
      navigator.clipboard.writeText(txt).then(() => { $('copy-fallback').hidden = true; say('КБЖУ скопировано.'); }, fb);
    } catch (e) { fb(); }
  });

  /* ---------------- PDF export ---------------- */
  const LIBS = [
    'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js',
    'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
  ];
  const loadScript = (src) => new Promise((res, rej) => {
    if (document.querySelector(`script[src="${src}"]`)) return res();
    const s = document.createElement('script');
    s.src = src; s.onload = res; s.onerror = () => rej(new Error('Не загрузилась библиотека для PDF'));
    document.head.appendChild(s);
  });

  function sheetBlocks() {
    const c = last;
    const blocks = [];
    const mk = (html) => { const d = document.createElement('div'); d.className = 's-blk'; d.innerHTML = html; return d; };
    const metaBits = [S.servings + ' порц.', 'выход ' + ru(Math.round(c.y)) + ' г', '1 порция ' + ru(Math.round(c.size)) + ' г'];
    if (R.time && R.time.total_min) metaBits.push(ru(R.time.total_min) + ' мин');
    blocks.push(mk(`<div class="s-title">${esc(R.title || 'Рецепт')}</div>${R.subtitle ? `<p class="s-sub">${esc(R.subtitle)}</p>` : ''}<div class="s-meta">${esc((R.cuisine ? R.cuisine + ' · ' : '') + metaBits.join(' · '))}</div>`));

    const groups = [];
    for (const it of ings) {
      const gname = it.group || '';
      if (!groups.length || groups[groups.length - 1].name !== gname) groups.push({ name: gname, items: [] });
      groups[groups.length - 1].items.push(it);
    }
    groups.forEach((gr, gi) => {
      const rows = gr.items.map((it) => {
        const sub = [altText(it), it.note, it.optional ? 'по желанию' : ''].filter(Boolean).join(' · ');
        return `<tr><td>${esc(it.name)}${sub ? `<div class="s-alt">${esc(sub)}</div>` : ''}</td><td class="q">${amtText(it, 1)}</td></tr>`;
      }).join('');
      blocks.push(mk(`${gi === 0 ? '<h3>Ингредиенты</h3>' : ''}<table class="s-ing">${gr.name ? `<tr><td class="g" colspan="2">${esc(gr.name)}</td></tr>` : ''}${rows}</table>`));
    });

    steps.forEach((st, i) => {
      blocks.push(mk(`${i === 0 ? '<h3>Приготовление</h3>' : ''}<div class="s-step"><div class="n">${i + 1}.</div><div>${st.title ? `<span class="t">${esc(st.title)}</span>${st.timer ? ` <span class="tm">⏱ ${mmss(st.timer)}</span>` : ''}<br>` : ''}${stepHTML(st.text || '')}</div></div>`));
    });
    if (R.substitutions && R.substitutions.length) {
      blocks.push(mk(`<h3>Замены</h3>${R.substitutions.map((s) => `<div><b>${esc(s.from)} → ${esc(s.to)}</b>${s.effect ? ` — ${esc(s.effect)}` : ''}</div>`).join('')}`));
    }
    if (R.notes && R.notes.length) blocks.push(mk(`<h3>Заметки</h3>${R.notes.map((n) => `<div>• ${esc(n)}</div>`).join('')}`));
    blocks.push(mk(`<h3>Пищевая ценность</h3><div class="s-nut">${labelHTML(c.per, S.servings, c.size)}<table class="extra">${extraHTML(c.per, c.p100, c.tot)}</table></div><p class="s-foot">${esc($('nut-fine').textContent)}</p>`));
    return blocks;
  }

  async function exportPDF(dl) {
    const btn = $('pdf-btn');
    btn.disabled = true;
    say('Готовлю PDF…');
    const host = document.createElement('div');
    host.className = 'sheet';
    document.body.appendChild(host);
    try {
      for (const src of LIBS) await loadScript(src);
      if (document.fonts && document.fonts.ready) await document.fonts.ready;
      const { jsPDF } = window.jspdf;
      const pdf = new jsPDF({ unit: 'pt', format: 'a4', compress: true });
      const PW = pdf.internal.pageSize.getWidth();
      const PH = pdf.internal.pageSize.getHeight();
      const M = 32;
      const SHEET_W = 760;
      const f = (PW - 2 * M) / SHEET_W;
      const maxH = (PH - 2 * M - 14) / f;

      const blocks = sheetBlocks();
      blocks.forEach((b) => host.appendChild(b));
      const pages = [];
      let cur = [];
      let h = 0;
      for (const b of blocks) {
        const bh = b.getBoundingClientRect().height;
        if (cur.length && h + bh > maxH) { pages.push(cur); cur = []; h = 0; }
        cur.push(b); h += bh;
      }
      if (cur.length) pages.push(cur);
      host.innerHTML = '';

      for (let p = 0; p < pages.length; p++) {
        const page = document.createElement('div');
        page.style.cssText = 'width:' + SHEET_W + 'px;background:#fff';
        pages[p].forEach((b) => page.appendChild(b));
        host.appendChild(page);
        const canvas = await window.html2canvas(page, { scale: 2, backgroundColor: '#ffffff', logging: false, scrollX: 0, scrollY: 0, windowWidth: SHEET_W });
        host.removeChild(page);
        let w = PW - 2 * M;
        let hh = (canvas.height / canvas.width) * w;
        const lim = PH - 2 * M - 14;
        if (hh > lim) { w = w * (lim / hh); hh = lim; }
        if (p > 0) pdf.addPage();
        pdf.addImage(canvas.toDataURL('image/jpeg', 0.9), 'JPEG', M, M, w, hh);
        pdf.setFontSize(8);
        pdf.setTextColor(130);
        pdf.text((p + 1) + ' / ' + pages.length, PW - M, PH - M + 6, { align: 'right' });
      }
      const name = (R.title || 'recipe').replace(/[\\/:*?"<>|]+/g, ' ').trim() + ' — ' + S.servings + ' порц.pdf';
      say('Подтвердите сохранение файла…');
      await dl.save({ filename: name, data: pdf.output('blob') });
      say('PDF сохранён.');
    } catch (e) {
      const code = e && e.code;
      if (code === 'declined') say('Сохранение отменено.');
      else if (code === 'rate_limited') say('Окно сохранения уже открыто — завершите его и попробуйте ещё раз.');
      else if (code && ['unavailable', 'not_granted', 'capability_disabled', 'capability_removed'].includes(code)) { say('Сохранение файлов недоступно в этом окне.'); btn.hidden = true; }
      else say('Не получилось собрать PDF: ' + ((e && e.message) || 'неизвестная ошибка') + '.');
    } finally {
      host.remove();
      btn.disabled = false;
    }
  }

  (async () => {
    try {
      const dl = window.claude && window.claude.use ? await window.claude.use('downloads') : null;
      if (!dl) return;
      const btn = $('pdf-btn');
      btn.hidden = false;
      btn.addEventListener('click', () => exportPDF(dl));
    } catch (e) { /* downloads unavailable — keep button hidden */ }
  })();

  /* ---------------- boot ---------------- */
  renderIngredients();
  renderDone();
  if (Object.keys(T).length) renderTimers();
  update();
})();

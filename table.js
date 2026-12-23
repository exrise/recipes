/* The turntable in the hero: an endless lazy Susan that serves the current catalogue list.
   Position p counts dishes; dish k sits at angle (k - p) * STEP, so only the few near the top exist in the DOM. */
window.Table = (function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const STEP = 24;
  const SIDE = 4;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const ring = $('ring'); const disc = $('disc'); const table = $('table');
  const nodes = new Map();
  let list = []; let sig = ''; let open = () => {}; let facts = () => '';
  let p = 0; let goal = 0; let raf = 0; let tween = null; let front = null;

  const at = (k) => list[((k % list.length) + list.length) % list.length];

  function paint() {
    const c = Math.round(p);
    for (const [k, el] of nodes) if (Math.abs(k - c) > SIDE) { el.remove(); nodes.delete(k); }
    for (let k = c - SIDE; k <= c + SIDE; k++) {
      let el = nodes.get(k);
      if (!el) {
        el = document.createElement('div');
        el.className = 'seat'; el.dataset.k = k;
        el.innerHTML = window.Dish.svg(at(k));
        ring.appendChild(el); nodes.set(k, el);
      }
      const d = k - p;
      const s = 1 + 0.16 * Math.max(0, 1 - Math.abs(d));
      el.style.transform = `rotate(${(d * STEP).toFixed(3)}deg) translateY(calc(var(--R) * -1)) scale(${s.toFixed(3)})`;
    }
    disc.style.transform = `rotate(${(-p * STEP).toFixed(3)}deg)`;
    if (front !== c) {
      front = c;
      const r = at(c);
      $('pick').textContent = window.Dish.nb(r.title);
      $('pick').href = 'recipe.html?id=' + encodeURIComponent(r.id);
      $('pick-f').textContent = facts(r);
    }
  }
  function frame(now) {
    raf = 0;
    if (tween) {
      if (tween.t0 == null) tween.t0 = now;
      const t = Math.min(1, (now - tween.t0) / tween.ms);
      p = tween.from + (goal - tween.from) * (1 - Math.pow(1 - t, 4));
      if (t >= 1) { p = goal; tween = null; }
    }
    paint();
    if (tween) raf = requestAnimationFrame(frame);
  }
  const wake = () => { if (!raf) raf = requestAnimationFrame(frame); };
  function go(k, ms) {
    if (!list.length) return;
    goal = k;
    if (calm.matches) { p = goal; tween = null; } else tween = { from: p, ms, t0: null };
    wake();
  }

  $('prev').addEventListener('click', () => go(Math.round(goal) - 1, 650));
  $('next').addEventListener('click', () => go(Math.round(goal) + 1, 650));
  $('spin').addEventListener('click', () => {
    if (list.length < 2) return;
    const jump = 1 + Math.floor(Math.random() * (list.length - 1));
    go(Math.round(goal) + jump + (jump < 9 ? list.length : 0), 3200);
  });

  /* drag with inertia; a press that doesn't travel stays a click */
  let drag = null; let moved = false;
  table.addEventListener('pointerdown', (e) => {
    if (e.button || !list.length) return;
    drag = { x: e.clientX, p, v: 0, last: e.clientX, t: e.timeStamp, id: e.pointerId };
    moved = false; tween = null;
  });
  table.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    if (!moved && Math.abs(dx) < 6) return;
    if (!moved) { moved = true; table.setPointerCapture(e.pointerId); table.classList.add('drag'); }
    const per = Number(ring.dataset.arc) || table.clientWidth / 4;
    p = drag.p - dx / per;
    const dt = Math.max(1, e.timeStamp - drag.t);
    drag.v = 0.7 * drag.v + 0.3 * (-(e.clientX - drag.last) / per / dt);
    drag.last = e.clientX; drag.t = e.timeStamp;
    wake();
  });
  const drop = (e) => {
    if (!drag) return;
    const v = e.timeStamp - drag.t > 90 ? 0 : drag.v;
    drag = null; table.classList.remove('drag');
    go(Math.round(p + (moved ? Math.max(-7, Math.min(7, v * 420)) : 0)), 900);
  };
  table.addEventListener('pointerup', drop);
  table.addEventListener('pointercancel', drop);
  table.addEventListener('click', (e) => {
    if (moved) { moved = false; return; }
    const seat = e.target.closest('.seat'); if (!seat) return;
    const k = Number(seat.dataset.k);
    if (k === Math.round(p)) open(at(k)); else go(k, 700);
  });
  addEventListener('resize', () => { const s = ring.querySelector('.seat'); if (s) ring.dataset.arc = s.offsetWidth * 1.1; });

  return {
    set(next, opt) {
      open = opt.open; facts = opt.facts;
      const s = next.map((r) => r.id).join();
      $('hero').classList.toggle('bare', !next.length);
      if (s === sig || !next.length) return;
      const first = !sig;
      sig = s; list = next; front = null;
      nodes.forEach((el) => el.remove()); nodes.clear();
      goal = 0; p = first && !calm.matches ? -4 : 0;
      paint();
      const seat = ring.querySelector('.seat');
      ring.dataset.arc = seat.offsetWidth * 1.1;
      if (first) go(0, 1800);
    },
  };
})();

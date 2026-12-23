/* Dish illustrator: draws a recipe from above, using only its own data.
   The vessel comes from the title and category, the food from the ingredient names, the layout from the id,
   so every recipe gets a stable picture without photos. Works for index.json entries and full recipe files.
   Override when a guess is wrong: "art": { "kind": "soup", "color": "#c33", "tops": ["egg"], "field": "sky" }.
   API: Dish.svg(recipe) -> SVG string, Dish.field(recipe) -> { bg, ink }, Dish.hero(recipe) -> page header. */
window.Dish = (function () {
  'use strict';

  /* ---------- helpers ---------- */
  const hash = (s) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
  const rng = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const f1 = (n) => Math.round(n * 10) / 10;
  const circ = (r, fill, x = 0, y = 0, more = '') => `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r)}" fill="${fill}" ${more}/>`;
  const path = (d, fill, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
  const line = (d, color, w, more = '') => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;
  const box = (w, h, r) => `M${-w / 2 + r} ${-h / 2}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${-(w - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(h - 2 * r)}a${r} ${r} 0 0 1 ${r} ${-r}z`;
  const disc = (r) => `M${-r} 0a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;

  /* closed smooth outline through n jittered points */
  function blob(R, rx, ry, jit = 0.14, n = 8) {
    const p = [];
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; const k = 1 + (R() - 0.5) * 2 * jit; p.push([Math.cos(a) * rx * k, Math.sin(a) * ry * k]); }
    let d = `M${f1(p[0][0])} ${f1(p[0][1])}`;
    for (let i = 0; i < n; i++) {
      const [a, b, c, e] = [p[(i + n - 1) % n], p[i], p[(i + 1) % n], p[(i + 2) % n]];
      d += `C${f1(b[0] + (c[0] - a[0]) / 6)} ${f1(b[1] + (c[1] - a[1]) / 6)} ${f1(c[0] - (e[0] - b[0]) / 6)} ${f1(c[1] - (e[1] - b[1]) / 6)} ${f1(c[0])} ${f1(c[1])}`;
    }
    return d + 'z';
  }

  /* One piece of food: flat cast shadow, dark side, lit top. Light always comes from the top left,
     so the offsets are rotated back into the piece's own frame. */
  function piece(x, y, rot, outline, dark, light, detail = '', lift = 5, k = 0.88) {
    const t = (-rot * Math.PI) / 180;
    const loc = (dx, dy) => `${f1(dx * Math.cos(t) - dy * Math.sin(t))} ${f1(dx * Math.sin(t) + dy * Math.cos(t))}`;
    return `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(rot)})">` +
      path(outline, '#1b0d12', `fill-opacity=".22" transform="translate(${loc(lift, lift * 1.3)})"`) +
      path(outline, dark) + `<g transform="translate(${loc(-1.6, -2)}) scale(${k})">` + path(outline, light) + detail + '</g></g>';
  }

  /* ---------- toppings: (random, x, y, rotation) -> svg ---------- */
  const TOP = {
    chicken: { r: 27, n: 8, draw: (R, x, y, a) => piece(x, y, a, blob(R, 29, 22, 0.17), '#9c4a17', '#dc8b3b', line(`M-14 -6q9 -9 20 -5`, '#f6bd72', 5) + line('M-8 8q10 5 18 -2', '#b8612196', 4)) },
    beef: { r: 30, n: 6, draw: (R, x, y, a) => piece(x, y, a, blob(R, 34, 23, 0.16), '#3f1a14', '#7d3a28', line('M-16 -6q12 -9 26 -3', '#b0644a', 5) + line('M-14 8q14 5 26 -2', '#54231a', 3)) },
    patty: { r: 47, n: 5, draw: (R, x, y, a) => piece(x, y, a, blob(R, 52, 37, 0.06, 9), '#8a4415', '#d3873a', [-22, 0, 22].map((q) => line(`M${q - 8} 22q4 -22 14 -44`, '#9d5520', 5)).join('') + line('M-32 -12q10 -14 26 -16', '#f4bf78', 5), 8, 0.93) },
    egg: { r: 42, n: 1, draw: (R, x, y, a) => piece(x, y, a, blob(R, 50, 44, 0.13, 9), '#e2d8c6', '#fffdf6', circ(20, '#e98a00', 3, 3) + circ(18.5, '#ffb81c', 2, 1) + line('M-8 -5q3 -8 11 -9', '#ffe7a0', 4), 6, 0.94) },
    halfegg: { r: 25, n: 3, draw: (R, x, y, a) => piece(x, y, a, blob(R, 29, 23, 0.03), '#ddcfb8', '#fffdf6', circ(13, '#f08a00') + circ(11, '#ffb01c', -1, -1)) },
    cucumber: { r: 25, n: 15, draw: (R, x, y, a) => piece(x, y, a, blob(R, 33, 19, 0.12), '#1d6a35', '#4aa653', path('M-24 3q24 -16 48 -2q-4 15 -24 15q-20 0 -24 -13z', '#d9f0a6') + line('M-12 5h4M-1 3h4M10 5h4', '#8fbf62', 3), 5, 0.93) },
    potato: { r: 24, n: 6, draw: (R, x, y, a) => piece(x, y, a, blob(R, 26, 21, 0.13, 6), '#c98f2c', '#f6d06a', line('M-12 -7q8 -6 17 -3', '#fff0b8', 4)) },
    carrot: { r: 20, n: 6, draw: (R, x, y, a) => piece(x, y, a, disc(20), '#c4500c', '#ff8a24', circ(10, '#ffa94d') + line('M0 -6v12M-6 0h12', '#ec6f10', 2)) },
    beet: { r: 18, n: 9, draw: (R, x, y, a) => piece(x, y, a, box(42, 13, 5), '#5d0b2c', '#b01c52', line('M-14 -2h22', '#e05585', 2.5)) },
    cabbage: { r: 24, n: 6, draw: (R, x, y, a) => piece(x, y, a, blob(R, 28, 18, 0.24), '#b9c88a', '#eef3cf', line('M-18 4q16 -10 34 -4M-4 0q4 -8 10 -10', '#c5d597', 2.5)) },
    kimchi: { r: 28, n: 7, draw: (R, x, y, a) => piece(x, y, a, blob(R, 34, 22, 0.26, 9), '#a8200f', '#f0593a', line('M-22 5q20 -14 42 -5M-6 0q4 -9 12 -11M4 0q3 7 10 9', '#ffc3a0', 3.5)) },
    tofu: { r: 25, n: 5, draw: (R, x, y, a) => piece(x, y, a, box(42, 38, 5), '#d3c3a0', '#fffaea', line('M-13 -10h18', '#ffffff', 4), 6) },
    fish: { r: 34, n: 3, draw: (R, x, y, a) => piece(x, y, a, blob(R, 44, 21, 0.1, 9), '#46586b', '#9fb3c2', path('M-34 4q34 -12 70 0q-14 14 -36 14q-24 0 -34 -14z', '#e6d3c4') + line('M-28 -7q10 6 0 10M-10 -10q10 7 0 13M10 -10q9 7 0 13', '#5f7488', 3)) },
    ham: { r: 20, n: 6, draw: (R, x, y, a) => piece(x, y, a, box(34, 25, 5), '#c64a62', '#ff9fae', line('M-9 -5h12', '#ffd2d8', 3)) },
    cheese: { r: 14, n: 16, draw: (R, x, y, a) => piece(x, y, a, box(32, 8, 4), '#d28a06', '#ffd34d', '', 3) },
    onion: { r: 21, n: 6, draw: (R, x, y, a) => `<g transform="translate(${f1(x)} ${f1(y)})">` + line(disc(17), '#1b0d1233', 6, 'transform="translate(3 4)"') + line(disc(17), '#c58cc0', 7) + line(disc(17), '#f8e8f5', 4) + line(disc(8), '#e3bfe0', 3) + '</g>' },
    mushroom: { r: 23, n: 5, draw: (R, x, y, a) => piece(x, y, a, blob(R, 25, 23, 0.05), '#4d2b18', '#9b6a45', line('M-10 0h20M0 -10v20', '#e9cda9', 4)) },
    shrimp: { r: 27, n: 5, draw: (R, x, y, a) => piece(x, y, a, 'M-24 8C-26 -20 10 -32 24 -8C30 6 22 20 8 22C18 10 12 -4 0 -4C-10 -4 -12 6 -12 14Z', '#d9502c', '#ff9d78', line('M-14 -8l5 7M0 -16l2 9M14 -11l-4 8', '#ffd6c2', 3)) },
    pepper: { r: 23, n: 6, draw: (R, x, y, a) => { const [d, l, h] = [['#a3170c', '#ee3b25', '#ff927a'], ['#c98a00', '#ffc61f', '#fff0a0'], ['#1f6b2c', '#49a842', '#a9de84']][Math.floor(R() * 3)]; return piece(x, y, a, 'M-28 8C-24 -14 24 -20 28 2C30 12 22 16 14 12C2 6 -10 10 -16 16C-24 20 -30 16 -28 8Z', d, l, line('M-18 0q14 -10 32 -6', h, 4)); } },
    eggplant: { r: 25, n: 6, draw: (R, x, y, a) => piece(x, y, a, blob(R, 28, 25, 0.06), '#3a1743', '#5b2a68', circ(20, '#ecd9a8') + line('M-9 -4h3M4 -9h3M7 5h3M-5 8h3', '#b8935a', 3), 5, 0.96) },
    zucchini: { r: 23, n: 7, draw: (R, x, y, a) => piece(x, y, a, disc(24), '#2c6e2f', '#4f9b45', circ(19, '#eef5bd') + line('M-7 0h3M4 -6h3M4 7h3', '#bccf7e', 3), 5, 0.96) },
    broccoli: { r: 25, n: 6, draw: (R, x, y, a) => piece(x, y, a, 'M-7 26L-6 6C-26 10 -32 -8 -20 -16C-20 -30 0 -32 4 -24C18 -32 30 -18 24 -8C32 4 16 12 7 6L8 26Z', '#17602b', '#3fa04a', circ(4, '#8bd06f', -12, -8) + circ(4, '#8bd06f', 4, -14) + circ(4, '#8bd06f', 14, -3) + line('M0 20V6', '#c7e6a0', 8)) },
    beans: { r: 14, n: 14, draw: (R, x, y, a) => piece(x, y, a, 'M-15 4C-16 -10 -2 -12 4 -6C12 -10 18 0 13 7C6 14 -12 14 -15 4Z', '#5d1420', '#9e2c3a', line('M-6 -3q4 -3 8 0', '#dc7f86', 2.5), 3) },
    lettuce: { r: 30, n: 7, draw: (R, x, y, a) => piece(x, y, a, blob(R, 36, 27, 0.24, 11), '#3f8d2c', '#8fd057', line('M-24 6Q0 -4 26 -4M-6 0l-6 -12M8 -2l6 -11M2 -1l6 13', '#d9f5a8', 3)) },
    tomato: { r: 24, n: 5, draw: (R, x, y, a) => piece(x, y, a, disc(25), '#a81408', '#f2452e', [0, 120, 240].map((q) => `<ellipse rx="7" ry="9" cy="-12" fill="#ff9c6e" transform="rotate(${q})"/>`).join('')) },
    pumpkin: { r: 24, n: 5, draw: (R, x, y, a) => piece(x, y, a, box(40, 34, 7), '#c05a06', '#ff9d2e', line('M-11 -8h16', '#ffd089', 4)) },
    citrus: { r: 30, n: 3, draw: (R, x, y, a, o) => { const [d, l, m] = o && o.lemon ? ['#d9a400', '#ffd91f', '#fff3a8'] : ['#d45a00', '#ff9416', '#ffc36b']; return piece(x, y, a, disc(31), d, l, circ(26, '#fff8df') + [0, 60, 120, 180, 240, 300].map((q) => `<path d="M0 -3L-10 -19Q0 -27 10 -19Z" fill="${m}" stroke="${l}" stroke-width="1.5" stroke-linejoin="round" transform="rotate(${q})"/>`).join(''), 5, 0.95); } },
    chili: { r: 24, n: 7, draw: (R, x, y, a) => piece(x, y, a, 'M-27 -4C-14 -13 8 -11 28 5C10 9 -14 11 -27 4Z', '#7d0b0b', '#e02a1c', line('M-14 -3q12 -4 24 2', '#ff8468', 3) + line('M-28 0h-6', '#5f7a2a', 5)) },
    chiliring: { r: 10, n: 8, draw: (R, x, y) => `<g transform="translate(${f1(x)} ${f1(y)})">` + circ(9, '#1b0d1238', 2, 3) + line(disc(6.5), '#e02a1c', 5) + circ(1.6, '#ffe2a8', 1, 1) + '</g>' },
    scallion: { r: 10, n: 16, draw: (R, x, y) => { const r = 5 + R() * 3; return `<g transform="translate(${f1(x)} ${f1(y)})">` + circ(r + 2, '#1b0d1230', 2, 3) + line(disc(r), '#2f9a3f', 4.4) + line(disc(Math.max(1, r - 2.5)), '#b9ea8c', 1.8) + '</g>'; } },
    herb: { r: 17, n: 8, draw: (R, x, y, a) => piece(x, y, a, 'M0 18C-3 8 -8 8 -14 9C-22 4 -18 -5 -11 -5C-14 -14 -5 -20 0 -14C5 -20 14 -14 11 -5C18 -5 22 4 14 9C8 8 3 8 0 18Z', '#145c2a', '#3fae4b', line('M0 12V-8M0 2L-9 0M0 2L9 0', '#1f7a37', 2), 3) },
    peanut: { r: 12, n: 11, draw: (R, x, y, a) => piece(x, y, a, 'M-13 0a8.5 8.5 0 0 1 13 -5a8.5 8.5 0 1 1 0 10a8.5 8.5 0 0 1 -13 -5z', '#a8702a', '#efc27a', line('M-6 -3q3 -2 6 0', '#fff0ca', 2), 3) },
    garlic: { r: 8, n: 12, draw: (R, x, y, a) => piece(x, y, a, box(12, 9, 3), '#d8bf83', '#fff4d2', '', 2) },
    crumb: { r: 6, n: 24, draw: (R, x, y) => circ(3 + R() * 2.4, ['#b3190e', '#e0391d', '#7e120b'][Math.floor(R() * 3)], x, y) },
    sesame: { r: 6, n: 30, draw: (R, x, y, a) => `<ellipse cx="0" cy="0" rx="5" ry="2.8" fill="#fff3d3" stroke="#c9a76a" stroke-width=".8" transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(a)})"/>` },
    nori: { r: 14, n: 9, draw: (R, x, y, a) => piece(x, y, a, box(38, 7, 1.5), '#0b1d18', '#1f4438', '', 3) },
    bonito: { r: 24, n: 6, draw: (R, x, y, a) => piece(x, y, a, blob(R, 28, 14, 0.35, 9), '#b5715a', '#f0b8a0', line('M-16 0q14 -8 32 0', '#d98f76', 2), 3) },
    dumpling: { r: 38, n: 3, draw: (R, x, y, a) => piece(x, y, a, 'M-42 14C-40 -24 40 -24 42 14C30 24 -30 24 -42 14Z', '#d6bf95', '#fff4da', line('M-28 10q3 -12 10 -16M-13 13q1 -12 6 -19M3 14q1 -12 4 -20M18 12q0 -12 -2 -18M31 8q-2 -8 -7 -14', '#dcc59b', 3.5), 7, 0.94) },
    gnocchi: { r: 23, n: 8, draw: (R, x, y, a) => piece(x, y, a, blob(R, 27, 19, 0.12), '#d9bd85', '#fff0cd', line('M-12 -5q9 -6 19 -2', '#fffdf2', 4)) },
    butter: { r: 22, n: 1, draw: (R, x, y, a) => piece(x, y, a, box(38, 32, 5), '#e0a614', '#ffe173', line('M-11 -8h14', '#fff6c9', 4)) },
    ginger: { r: 18, n: 4, draw: (R, x, y, a) => piece(x, y, a, blob(R, 21, 16, 0.18), '#b98a35', '#f5dd8f', line('M-10 0q10 -6 20 0', '#dcb75f', 2), 4) },
  };

  /* scatter without piling up: each new piece keeps its distance from the previous ones */
  function scatter(R, name, taken, area, opt = {}) {
    const T = TOP[name];
    if (!T) return '';
    let n = opt.n || T.n;
    let out = '';
    const tight = opt.tight || 0.86;
    for (let i = 0; i < n; i++) {
      for (let tr = 0; tr < 40; tr++) {
        const q = Math.sqrt(R()) * Math.max(0, area.r - T.r * 0.75);
        const w = R() * Math.PI * 2;
        const x = area.x + Math.cos(w) * q;
        const y = area.y + Math.sin(w) * q;
        if (taken.some((p) => p.s >= T.r * 0.55 && Math.hypot(p.x - x, p.y - y) < (p.r + T.r) * tight)) continue;
        taken.push({ x, y, r: T.r, s: T.r });
        out += T.draw(R, x, y, R() * 360, opt);
        break;
      }
    }
    return out;
  }

  /* a full helping: the given foods take turns on a sunflower spiral, so the plate is covered evenly whatever the list */
  function heap(R, names, r) {
    if (!names.length) return '';
    const step = 23 + 0.5 * (names.reduce((a, n) => a + TOP[n].r, 0) / names.length - 20);
    const spots = [];
    for (let i = 0; ; i++) { const q = step * Math.sqrt(i + 0.4); if (q > r) break; const a = i * 2.39996 + 0.25 * R(); spots.push([Math.cos(a) * q + (R() - 0.5) * 9, Math.sin(a) * q + (R() - 0.5) * 9]); }
    return spots.map(([x, y], i) => TOP[names[i % names.length]].draw(R, x, y, R() * 360)).reverse().join('');
  }

  /* ---------- bases ---------- */
  function liquid(r, color, dark, light) {
    return circ(r, dark) + circ(r - 5, color) +
      line(`M${f1(-r * 0.78)} ${f1(-r * 0.18)}A${f1(r * 0.8)} ${f1(r * 0.8)} 0 0 1 ${f1(-r * 0.12)} ${f1(-r * 0.79)}`, light, 7, 'stroke-opacity=".75"');
  }
  const oil = (R, r, color) => { let s = ''; for (let i = 0; i < 16; i++) { const a = R() * 6.3; const q = Math.sqrt(R()) * (r - 14); s += circ(3 + R() * 7, color, Math.cos(a) * q, Math.sin(a) * q, 'fill-opacity=".7"'); } return s; };
  const swirl = (color, s = 1) => line('M-62 18C-60 -44 44 -62 56 -6C62 44 -30 50 -32 6C-32 -24 26 -28 24 4', color, 11 * s, `transform="scale(${s})"`);

  function rice(R, r, brown, x = 0, y = 0) {
    const [a, b, c] = brown ? ['#9d6f3b', '#c89a5e', '#e7c48c'] : ['#cfc3a8', '#f4eedd', '#ffffff'];
    let g1 = ''; let g2 = '';
    for (let i = 0; i < r * r * 0.021; i++) {
      const q = Math.sqrt(R()) * (r - 9); const w = R() * 6.3; const t = R() * 6.3;
      const s = `M${f1(Math.cos(w) * q)} ${f1(Math.sin(w) * q)}l${f1(Math.cos(t) * 8)} ${f1(Math.sin(t) * 8)}`;
      if (i % 2) g1 += s; else g2 += s;
    }
    const o = blob(R, r, r, 0.045, 12);
    return `<g transform="translate(${x} ${y})">` + path(o, '#1b0d12', 'fill-opacity=".2" transform="translate(6 8)"') + path(o, a) + path(o, b, 'transform="translate(-2 -3) scale(.95)"') +
      line(g1, a, 7) + line(g1, b, 5.4) + line(g2, a, 7, 'transform="translate(1 1.4)"') + line(g2, c, 5.6) + '</g>';
  }
  function noodles(R, r, dark, light, w = 10) {
    let s = circ(r, dark);
    for (let i = 0; i < 30; i++) {
      const a = R() * 360; const q = r * (0.15 + 0.8 * Math.sqrt(R())); const h = q * (0.35 + R() * 0.5);
      const m = Math.sqrt(Math.max(0, r * r - h * h)) * (0.72 + R() * 0.2);
      const d = `M${f1(-m)} ${f1(-h * 0.6)}Q0 ${f1(-h * 1.55)} ${f1(m)} ${f1(-h * 0.6)}`;
      s += `<g transform="rotate(${f1(a)})">` + line(d, dark, w + 4) + line(d, light, w - 1.5) + '</g>';
    }
    return s;
  }
  function squares(R, r, dark, light) {
    let s = '';
    for (let i = 0; i < 17; i++) { const q = Math.sqrt(i / 17) * (r - 34); const w = i * 2.4; s += piece(Math.cos(w) * q, Math.sin(w) * q, R() * 360, box(66, 58, 9), dark, light, line('M-20 -14q14 -8 30 -2', '#fff', 4, 'stroke-opacity=".6"'), 4, 0.93); }
    return s;
  }
  function macaroni(R, r, dark, light) {
    let s = '';
    for (let i = 0; i < 46; i++) {
      const q = Math.sqrt(i / 46) * (r - 20); const w = i * 2.4 + R() * 0.3;
      const d = 'M-15 7A16 16 0 0 1 15 7';
      s += `<g transform="translate(${f1(Math.cos(w) * q)} ${f1(Math.sin(w) * q)}) rotate(${f1(R() * 360)})">` + line(d, dark, 17) + line(d, light, 12.5) + circ(4, dark, 15, 8) + '</g>';
    }
    return s;
  }
  function porridge(R, r, dark, light, white) {
    let g = '';
    for (let i = 0; i < 150; i++) { const q = Math.sqrt(R()) * (r - 8); const w = R() * 6.3; g += `M${f1(Math.cos(w) * q)} ${f1(Math.sin(w) * q)}h.1`; }
    return circ(r, dark) + circ(r - 5, light, -1, -2) + line(g, dark, 9, 'stroke-opacity=".45"') + line(g, white, 6, 'transform="translate(-1 -1.6)"');
  }
  function spread(R, r, dark, light) {
    return path(blob(R, r, r * 0.96, 0.05, 11), dark) + path(blob(R, r * 0.93, r * 0.9, 0.05, 11), light, 'transform="translate(-2 -4)"') +
      line(`M${-r * 0.62} ${r * 0.2}Q${-r * 0.4} ${-r * 0.6} ${r * 0.24} ${-r * 0.56}T${r * 0.58} ${r * 0.16}Q${r * 0.34} ${r * 0.62} ${-r * 0.16} ${r * 0.46}T${-r * 0.2} ${-r * 0.1}T${r * 0.24} ${r * 0.08}`, dark, 13, 'stroke-opacity=".5"') +
      line(`M${-r * 0.62} ${r * 0.16}Q${-r * 0.4} ${-r * 0.64} ${r * 0.24} ${-r * 0.6}T${r * 0.58} ${r * 0.12}Q${r * 0.34} ${r * 0.58} ${-r * 0.16} ${r * 0.42}T${-r * 0.2} ${-r * 0.14}T${r * 0.24} ${r * 0.04}`, '#fff9ea', 7);
  }

  /* ---------- vessels ---------- */
  const shade = (r) => circ(r, '#0d0614', 12, 17, 'fill-opacity=".26"');
  const WARES = [
    { rim: '#ffffff', wall: '#dcdfe8', well: '#f3f4f8', deco: '#2743d9' },
    { rim: '#1d2b2a', wall: '#0f1918', well: '#283a38', deco: '#5f7a74' },
    { rim: '#fff3dc', wall: '#e3cda4', well: '#fbead0', deco: '#e2572b' },
    { rim: '#c9e4dc', wall: '#93bfb3', well: '#dff1ec', deco: '#2f7f70' },
    { rim: '#2743d9', wall: '#182b99', well: '#3a57ea', deco: '#ffffff' },
  ];
  const deco = (w, r, style) => {
    if (style === 0) return line(disc(r), w.deco, 4);
    if (style === 1) return `<circle r="${r}" fill="none" stroke="${w.deco}" stroke-width="7" stroke-dasharray="0 ${f1((2 * Math.PI * r) / 40)}" stroke-linecap="round"/>`;
    return `<circle r="${r}" fill="none" stroke="${w.deco}" stroke-width="8" stroke-dasharray="${f1((2 * Math.PI * r) / 72)}"/>`;
  };
  const plate = (w, st) => shade(184) + circ(184, w.wall) + circ(182, w.rim, -1.5, -2) + deco(w, 164, st) + circ(142, w.wall) + circ(140, w.well, 2, 3);
  const bowl = (w, st) => shade(178) + circ(178, w.wall) + circ(176, w.rim, -1.5, -2) + deco(w, 164, st) + circ(151, w.wall);
  const tilt = (deg, inner) => `<g transform="rotate(${deg})">${inner}</g>`;
  const sticks = () => tilt(33, [174, 191].map((x) => line(`M${x} -186L${x + (x > 180 ? -5 : 5)} 150`, '#0d0614', 9, 'stroke-opacity=".24" transform="translate(9 7)"') + line(`M${x} -186L${x + (x > 180 ? -5 : 5)} 150`, '#8c2a1c', 9) + line(`M${x - 1.5} -186L${x + (x > 180 ? -6.5 : 3.5)} 40`, '#d1523a', 3.5)).join(''));
  const spoon = () => tilt(-38, `<g transform="translate(172 6)">` + ['#0d0614', '#b7bcc9'].map((c, i) => `<g ${i ? '' : 'opacity=".24" transform="translate(9 9)"'}><ellipse cy="-118" rx="25" ry="37" fill="${c}"/>${line('M0 -84V150', c, 11)}</g>`).join('') + '<ellipse cx="-1" cy="-119" rx="18" ry="29" fill="#e9ecf3"/>' + line('M-2 -78V146', '#e9ecf3', 4) + '</g>');

  /* ---------- reading the recipe ---------- */
  const TESTS = [
    ['kimchi', /кимчи/], ['fish', /скумбри|лосос|рыб|тунец|треск|семг|сёмг/], ['shrimp', /кревет|морепродукт/],
    ['beef', /говя|говяж|баран|ягнят|рёбр|ребр|свинин|фарш/], ['chicken', /курин|куриц|индейк|утк/],
    ['tofu', /тофу|фучжу|фуджу/], ['potato', /картоф/], ['carrot', /морков/], ['beet', /св[её]кл/], ['cabbage', /капуст/],
    ['pumpkin', /тыкв/], ['tomato', /помидор|томаты|томат(,| св| реж|$)|черри/], ['eggplant', /баклажан/], ['zucchini', /кабач|цукини|цуккини/], ['pepper', /болгарск|сладк\S* пер(ец|ц)/], ['broccoli', /брокколи|спаржа|стручков/], ['beans', /фасоль(?! струч)|нут(,| |$)|чечевиц/], ['lettuce', /салат(?!н)|ромэн|айсберг|руккол|шпинат/], ['cucumber', /огурц|огурец|огурч/], ['mushroom', /гриб|шиитаке|шампиньон/],
    ['ham', /ветчин|бекон|колбас/], ['egg', /яйц|яиц/], ['onion', /лук репч|репчатый лук|лук красн/], ['cheese', /сыр(?!о)/],
    ['chili', /остр\S* пер(ец|ц)|чили суш|суш\S* чили|перец чили/], ['peanut', /арахис(?!ов)/], ['bonito', /бонито/], ['nori', /нори/],
    ['chiliring', /остр\S* перец свеж/], ['herb', /кинз|петруш|укроп|базилик|мята/], ['scallion', /зел[её]н\S* лук|лук зел[её]н/],
    ['garlic', /чеснок/], ['crumb', /lao gan ma|чили.масл/], ['sesame', /кунжут(?!ное|ная)/],
  ];

  const GARNISH = ['chili', 'chiliring', 'garlic', 'herb', 'scallion', 'peanut', 'crumb', 'sesame'];

  function read(r) {
    const title = String(r.title || '').toLowerCase();
    const names = (r.ingredients || []).map((i) => String((i && i.name) || i || '').toLowerCase().replace(/бульон\S*( из \S+)?|курин\S* бульон\S*/g, ''));
    const cat = String(r.category || '').toLowerCase();
    const hot = names.join(' | ');
    const has = (re) => re.test(hot);
    const tops = TESTS.filter(([, re]) => names.some((n) => re.test(n))).map(([k]) => k);
    const t = (re) => re.test(title);
    let kind = 'plate';
    if (cat === 'напиток' || t(/чай|кофе|латте|какао|кордиал|лимонад|смузи|компот/)) kind = 'drink';
    else if (t(/онигир|кимпаб|сэндвич|сандвич|бутерброд/)) kind = 'onigirazu';
    else if (cat === 'соус' || t(/^соус|заправка$|дип\b/)) kind = 'sauce';
    else if (t(/булочк|улитк|синнабон/)) kind = 'rolls';
    else if (cat === 'выпечка' || cat === 'десерт') kind = 'bake';
    else if (t(/намазк|майо для|паштет|хумус|риет/)) kind = 'spread';
    else if (cat === 'суп' || t(/суп|борщ|чиге|рамен|уха|солянк|лагман/)) kind = 'soup';
    else if (t(/мак-н|макарон|рожки|паста |угар/) || (has(/макарон/) && !t(/лапш/))) kind = 'macaroni';
    else if (t(/лапш|спагет|удон|соба|пад тай|фунчоз|карбонар|болоньез|бешбармак/)) kind = 'noodles';
    else if (t(/карри|баттер|масала|рагу|гуляш|мапо/)) kind = 'curry';
    else if (t(/каша|ризотто|конджи/)) kind = 'porridge';
    else if (t(/котлет|тефтел|сырник|оладь|драник/)) kind = 'patties';
    else if (t(/рис|плов|кхао|донбури|тори майо/) || has(/(^|\| )рис (?!ов)/)) kind = 'rice';
    const art = r.art || {};
    const d = Object.assign({ kind, title, has, t }, art);
    /* art.tops names the main food; the garnish still comes from the ingredients */
    d.tops = art.tops ? [...new Set([...art.tops, ...tops.filter((n) => GARNISH.includes(n))])] : tops;
    return d;
  }

  const SOUP = (d) => d.color ? [d.color, d.color, '#ffffff'] : d.t(/борщ|свекольник/) ? ['#b3173f', '#7d0b2b', '#f2718c'] : d.t(/тыкв|морков/) ? ['#ff9320', '#d66a05', '#ffd089'] :
    d.has(/кимчи|кочудян|оттоги|том ям/) ? ['#e2501f', '#a92f0c', '#ffa66e'] : d.t(/сливоч|грибн/) ? ['#f2dfb8', '#cfb480', '#ffffff'] : ['#eba93a', '#b9771a', '#ffe09a'];
  const CURRY = (d) => d.color ? [d.color, d.color, '#ffffff'] : d.t(/баттер|масала|тикка/) ? ['#ee6b22', '#b5430c', '#ffb071'] : d.t(/мапо/) ? ['#c92a14', '#8b1408', '#ff8b66'] : ['#a8611f', '#70390d', '#dfa055'];
  const DRINK = (d) => d.color ? [d.color, d.color] : d.t(/тыкв/) ? ['#dd8f47', '#a85a1f'] : d.t(/латте|капуч|раф/) ? ['#c99463', '#8f5e34'] : d.t(/bulletproof|кофе/) ? ['#b57a45', '#74451f'] :
    d.t(/молочн/) ? ['#e8c696', '#bb9158'] : d.t(/кордиал|пуэр/) ? ['#a43a12', '#651d07'] : d.t(/матч/) ? ['#8fbf4d', '#5b8a25'] : ['#e08a1c', '#a75b08'];

  const FIELDS = {
    yolk: { bg: '#ffc21f', ink: '#1c1420' }, cobalt: { bg: '#2743d9', ink: '#ffffff' }, pink: { bg: '#ffa3c0', ink: '#1c1420' }, leaf: { bg: '#17704a', ink: '#ffffff' },
    tomato: { bg: '#d6321b', ink: '#ffffff' }, sky: { bg: '#93d2ff', ink: '#1c1420' }, plum: { bg: '#5b1c50', ink: '#ffffff' }, mint: { bg: '#a5e5c0', ink: '#1c1420' }, orange: { bg: '#ff8b33', ink: '#1c1420' },
  };
  /* fields that flatter each kind of food: contrast with the dish's own main colour */
  const SUIT = {
    drink: ['sky', 'pink', 'leaf', 'cobalt', 'mint'], sauce: ['yolk', 'mint', 'pink', 'tomato'], soup: ['sky', 'cobalt', 'mint', 'pink', 'plum'], curry: ['cobalt', 'leaf', 'pink', 'sky'],
    rice: ['tomato', 'cobalt', 'leaf', 'orange', 'plum'], onigirazu: ['tomato', 'yolk', 'sky', 'pink'], noodles: ['leaf', 'tomato', 'cobalt'], macaroni: ['plum', 'sky', 'cobalt', 'tomato'], porridge: ['cobalt', 'plum', 'leaf'],
    patties: ['mint', 'sky', 'cobalt'], rolls: ['pink', 'mint', 'cobalt'], bake: ['pink', 'sky', 'leaf'], spread: ['tomato', 'orange', 'leaf', 'cobalt'], plate: ['yolk', 'sky', 'mint', 'pink', 'cobalt', 'orange'],
  };
  function suits(r) {
    const d = read(r);
    if (d.field && FIELDS[d.field]) return [d.field];
    return d.tops.includes('cucumber') ? ['pink', 'yolk', 'tomato'] : SUIT[d.kind] || SUIT.plate;
  }
  /* r.field comes from the catalogue build, which keeps neighbouring cards in different colours */
  function field(r) {
    const d = read(r);
    const own = FIELDS[d.field] || FIELDS[r.field];
    if (own) return own;
    const s = suits(r);
    return FIELDS[s[hash(r.id || r.title) % s.length]];
  }

  /* ---------- the drawing ---------- */
  function draw(r) {
    const R = rng(hash(r.id || r.title));
    const d = read(r);
    const bg = field(r).bg;
    const wares = WARES.filter((w) => w.rim !== bg);
    const style = Math.floor(R() * 3);
    const asian = /япон|корей|китай|юго|сычуан|фьюжн/i.test((r.region || '') + (r.cuisine || ''));
    const T = d.tops;
    const taken = [];
    const C = { x: 0, y: 0, r: 138 };
    const put = (list, area = C, opt) => list.filter((n) => T.includes(n)).map((n) => scatter(R, n, taken, area, opt)).join('');
    const small = ['peanut', 'chiliring', 'herb', 'scallion', 'crumb', 'sesame'];
    const pick = (light) => wares.filter((w) => (light == null ? true : light ? w.rim !== '#1d2b2a' : true))[Math.floor(R() * (light == null ? wares.length : wares.length - 1))];
    let s = '';

    if (d.kind === 'drink') {
      const [c, k] = DRINK(d);
      const w = pick(true);
      const milky = d.has(/молок|сливк/);
      s = shade(176) + circ(176, w.wall) + circ(174, w.rim, -1.5, -2) + deco(w, 160, style) + circ(128, w.wall) +
        tilt(-28, line('M96 0h52q22 0 22 -22t-22 -22h-60', '#0d0614', 19, 'stroke-opacity=".2" transform="translate(7 14)"') + line('M96 22h52q22 0 22 -22t-22 -22h-52', w.wall, 21) + line('M96 21h52q20 0 20 -21t-20 -21h-52', w.rim, 13)) +
        circ(116, '#0d0614', 8, 12, 'fill-opacity=".22"') + circ(116, w.wall) + circ(114, w.rim, -1, -2) + `<g>` + liquid(99, c, k, '#ffffff') + '</g>';
      if (d.t(/латте|капуч|раф|bulletproof|кофе/)) {
        s += path('M0 64C-52 26 -62 -18 -34 -34C-14 -44 0 -26 0 -18C0 -26 14 -44 34 -34C62 -18 52 26 0 64Z', '#fff3e0') + line('M0 40C-26 16 -32 -4 -22 -12M0 40C26 16 32 -4 22 -12', c, 6) + line('M0 22V0', c, 5);
        if (d.has(/кориц|какао/)) { let g = ''; for (let i = 0; i < 46; i++) { const q = Math.sqrt(R()) * 84; const a = R() * 6.3; g += `M${f1(Math.cos(a) * q)} ${f1(Math.sin(a) * q)}h.1`; } s += line(g, '#7a3a12', 4); }
      } else {
        const A = { x: 0, y: 0, r: 88 };
        if (d.has(/лимон/)) s += scatter(R, 'citrus', taken, A, { n: 2, lemon: true });
        if (d.has(/кумкват|клементин|апельсин|мандарин/)) s += scatter(R, 'citrus', taken, A, { n: 4, tight: 0.8 });
        if (d.has(/имбир/)) s += scatter(R, 'ginger', taken, A, { n: 3 });
        if (milky) s += swirl('#fff6e4', 0.92);
        if (d.t(/жасмин/)) for (let i = 0; i < 3; i++) { const a = 1 + i * 2.1; s += `<g transform="translate(${f1(Math.cos(a) * 52)} ${f1(Math.sin(a) * 52)}) rotate(${i * 25})">` + [0, 72, 144, 216, 288].map((q) => `<ellipse cy="-13" rx="8" ry="13" fill="#fff" stroke="#d9c9ae" stroke-width="1.5" transform="rotate(${q})"/>`).join('') + circ(5, '#ffc21f') + '</g>'; }
      }
      return s;
    }

    if (d.kind === 'onigirazu') {
      const egg = T.includes('egg');
      const tn = R() > 0.5 ? '#e0a868' : '#3b2a26';
      s = path(box(372, 292, 26), '#0d0614', 'fill-opacity=".26" transform="translate(12 17)"') + path(box(372, 292, 26), tn === '#3b2a26' ? '#231715' : '#b37a3e') + path(box(368, 286, 24), tn, 'transform="translate(-1 -4)"') +
        line('M-168 -92h336M-168 -20h336M-168 60h336', tn === '#3b2a26' ? '#4b3732' : '#cf9553', 3);
      for (const [x, y, a] of [[-82, -34, -9], [86, 32, 8]]) {
        const fill = egg ? path(box(134, 28, 9), '#ffd23f') + path(box(134, 9, 4), '#fff7ea', 'transform="translate(0 20)"') + line('M-54 -5h42M8 -3h44', '#ffe99a', 4) :
          path(box(134, 38, 13), '#b8621f') + path(box(126, 27, 10), '#e39a4c', 'transform="translate(-1 -3)"') + line('M-48 -7h30M0 -3h36', '#ffd195', 4) + path(box(130, 7, 3.5), '#fff7ea', 'transform="translate(0 -22)"');
        let g = '';
        for (let i = 0; i < 90; i++) { const gx = -64 + R() * 122; const up = i % 2; const gy = up ? -56 + R() * 26 : 32 + R() * 24; g += `M${f1(gx)} ${f1(gy)}l${f1(R() * 8 - 1)} ${f1(R() * 6 - 3)}`; }
        s += `<g transform="translate(${x} ${y}) rotate(${a})">` + path(box(160, 142, 22), '#0d0614', 'fill-opacity=".34" transform="translate(9 13)"') + path(box(160, 142, 22), '#0c211b') + line('M-66 -66h120', '#2d5b4c', 4) +
          path(box(144, 126, 15), '#cfc3a8') + path(box(144, 124, 15), '#f4eedd', 'transform="translate(0 -1)"') + line(g, '#cfc3a8', 7.4, 'transform="translate(1 1.6)"') + line(g, '#ffffff', 6) + fill + '</g>';
      }
      return s;
    }

    if (d.kind === 'rolls') {
      s = path(box(356, 356, 46), '#0d0614', 'fill-opacity=".26" transform="translate(12 17)"') + path(box(356, 356, 46), '#26333b') + path(box(350, 350, 44), '#4d616c', 'transform="translate(-1.5 -2)"') + path(box(318, 318, 32), '#26333b');
      for (let i = 0; i < 9; i++) {
        const x = ((i % 3) - 1) * 103; const y = (Math.floor(i / 3) - 1) * 103;
        let sp = 'M0 0'; for (let q = 0.4; q < 15.2; q += 0.4) sp += `L${f1(Math.cos(q) * q * 2.75)} ${f1(Math.sin(q) * q * 2.75)}`;
        s += piece(x, y, R() * 360, blob(R, 53, 53, 0.03, 10), '#a85d1c', '#efb264', line(sp, '#8c4212', 7) + line(sp, '#c9762c', 2.5) + line('M-34 -14Q-10 -44 22 -30Q8 -8 34 4M-26 22Q0 4 20 30', '#fff8ea', 8), 4, 0.95);
      }
      return s;
    }

    if (d.kind === 'bake') {
      const w = pick(true); const c = d.color || (d.has(/какао|шоколад/) ? '#6b3a22' : '#f0b45c');
      s = plate(w, style) + piece(0, 0, 0, blob(R, 128, 128, 0.02, 14), '#8f4f16', c, circ(104, '#fff6df') + swirl(c, 1.2), 7, 0.96);
      return s + put(['citrus', 'herb', 'peanut'], { x: 0, y: 0, r: 90 }, { n: 4 });
    }

    if (d.kind === 'sauce') {
      const w = pick(true); const dump = d.t(/пельмен|вонтон|гёдза|гедза|дамплин/);
      const k = dump ? 0.7 : 1; const [x, y] = dump ? [54, 48] : [0, 0];
      if (dump) s += plate(w, style) + [[-84, -58, -32], [10, -98, 8], [-104, 44, -96]].map(([a, b, q]) => TOP.dumpling.draw(R, a, b, q)).join('');
      const w2 = dump ? WARES.filter((q) => q !== w && q.rim !== '#2743d9')[Math.floor(R() * 3)] : w;
      const A = { x: 0, y: 0, r: 128 };
      return s + `<g transform="translate(${x} ${y}) scale(${k})">` + (dump ? shade(158) + circ(158, w2.wall) + circ(156, w2.rim, -1.5, -2) : bowl(w2, style)) + liquid(138, d.color || '#4a1710', '#290a07', '#c9694a') + oil(R, 130, '#e2481a') +
        scatter(R, 'garlic', taken, A, { n: 16 }) + put(['herb'], A, { n: 7 }) + put(['crumb'], A, { n: 34 }) + put(['scallion', 'sesame'], A) + '</g>' + (asian ? sticks() : '');
    }

    if (d.kind === 'spread') {
      const fish = T.includes('fish'); s = bowl(pick(), style) + spread(R, 142, fish ? '#c9a48a' : '#dcbf8c', fish ? '#f1d8c2' : '#fbeac6');
      for (let i = 0; i < 26; i++) { const q = Math.sqrt(R()) * 124; const a = R() * 6.3; s += circ(1.6 + R() * 1.6, '#3a2620', Math.cos(a) * q, Math.sin(a) * q); }
      return s + put(['scallion', 'herb', 'chiliring'], { x: 0, y: 0, r: 120 }, { n: 14 }) + (T.includes('scallion') ? '' : scatter(R, 'garlic', taken, C, { n: 9 })) + spoon();
    }

    if (d.kind === 'soup') {
      const cream = d.t(/пюре|крем/); const [c, k, l] = SOUP(d);
      s = bowl(pick(), style) + liquid(150, c, k, l);
      if (cream) return s + swirl('#fff3d6', 1.35) + put(['crumb'], { x: 0, y: 0, r: 120 }, { n: 30 }) + put(['herb', 'scallion'], C, { n: 8 }) + spoon();
      s += oil(R, 142, l);
      if (d.t(/рамен|удон|лапш|лагман|фо( |$)/)) s += tilt(0, noodles(R, 118, '#c98a2d', '#ffe39c', 9));
      if (d.t(/галуш|клецк|ньокк/)) s += scatter(R, 'gnocchi', taken, C);
      const main = ['kimchi', 'fish', 'beef', 'chicken', 'shrimp', 'tofu', 'potato', 'carrot', 'cabbage', 'beet', 'mushroom', 'tomato', 'zucchini', 'pepper', 'broccoli', 'beans', 'ham'];
      const many = main.filter((n) => T.includes(n)).length;
      s += put(main, C, { n: many > 3 ? 4 : 6, tight: 0.72 });
      if (T.includes('egg') && d.t(/рамен|яйц|удон|лапш/)) s += scatter(R, 'halfegg', [], { x: 0, y: 0, r: 84 }, { n: 2 });
      if (d.has(/сметан/)) s += piece(-6, -4, 0, blob(R, 44, 38, 0.12), '#dcd3cf', '#ffffff', line('M-20 -4q14 -18 34 -8', '#efe6e4', 6), 5, 0.93);
      return s + put(small, { x: 0, y: 0, r: 128 }) + (d.has(/сметан/) ? scatter(R, 'herb', [], C, { n: 5 }) : '') + (asian ? sticks() : spoon());
    }

    if (d.kind === 'curry') {
      const [c, k, l] = CURRY(d); const withRice = d.t(/рис(ом)?( |$)/) || d.has(/(^|\| )рис /);
      s = bowl(pick(), style) + liquid(150, c, k, l);
      if (withRice) { s += `<g>` + rice(R, 84, false, -58, -44) + '</g>'; taken.push({ x: -58, y: -44, r: 80, s: 99 }); }
      s += put(['chicken', 'beef', 'tofu', 'shrimp', 'potato', 'carrot'], C, { n: withRice ? 5 : 9, tight: 0.7 });
      if (d.has(/сливк|йогурт|кокос/)) s += swirl('#fff1dc', 1.35);
      return s + put(['chili'], C, { n: 3, tight: 0.55 }) + scatter(R, 'herb', [], C, { n: 7 }) + (asian ? '' : spoon());
    }

    if (d.kind === 'noodles') {
      const w = pick(); const flat = d.has(/жайм|беш/); const pea = d.has(/арахис|кокос/);
      s = bowl(w, style) + `<g>` + (flat ? circ(150, '#b5702a') + squares(R, 146, '#c98d3f', '#f2c67d') : noodles(R, 148, pea ? '#b5702a' : '#c98a2d', pea ? '#eebb70' : '#ffdf8f')) + '</g>';
      s += put(['chicken', 'beef', 'shrimp', 'tofu', 'mushroom', 'egg'], { x: 0, y: 0, r: 122 }, { n: 6 });
      return s + put(small, { x: 0, y: 0, r: 128 }) + (asian ? sticks() : '');
    }

    if (d.kind === 'macaroni') {
      const cheesy = T.includes('cheese');
      s = bowl(pick(), style) + circ(150, cheesy ? '#d98c06' : '#a8431a') + macaroni(R, 150, cheesy ? '#d98c06' : '#b3541c', cheesy ? '#ffcf47' : '#f3a552');
      s += put(['ham', 'potato', 'onion', 'chicken', 'beef', 'cheese'], C, { n: cheesy ? 18 : 6 }) + put(['herb', 'scallion', 'sesame'], C);
      if (d.has(/паприк/)) s += scatter(R, 'crumb', taken, C, { n: 26 });
      return s + spoon();
    }

    if (d.kind === 'porridge') {
      s = bowl(pick(), style) + porridge(R, 150, '#c78c34', '#eec476', '#ffe6ae') + put(['chicken', 'beef', 'mushroom'], C) + put(['cheese'], { x: 0, y: 0, r: 110 }, { n: 20 }) + (T.includes('egg') ? scatter(R, 'egg', [], { x: 0, y: 0, r: 40 }) : '');
      return s + put(small, { x: 0, y: 0, r: 130 }) + spoon();
    }

    if (d.kind === 'rice') {
      const brown = d.t(/бур/) || d.has(/рис бур/); const fried = d.t(/кхао|жарен|плов/); const plain = !T.some((n) => ['chicken', 'beef', 'fish', 'egg', 'shrimp', 'tofu'].includes(n));
      s = bowl(pick(), style) + circ(149, '#2a1a1433') + `<g>` + rice(R, 145, brown || fried) + '</g>';
      const A = plain || fried ? C : { x: 24, y: 22, r: 122 };
      s += put(['chicken', 'beef', 'fish', 'shrimp', 'tofu', 'carrot'], A, { n: 9, tight: 0.72 });
      if (T.includes('egg')) s += scatter(R, 'egg', [], { x: 0, y: 0, r: 44 });
      if (d.has(/майонез/)) s += line('M-52 -50L4 -72L-34 -10L66 -58L-26 46L100 -18L10 88L104 34', '#d9c79a', 9, 'transform="translate(2 4)"') + line('M-52 -50L4 -72L-34 -10L66 -58L-26 46L100 -18L10 88L104 34', '#fff9e6', 8);
      if (T.includes('nori')) s += scatter(R, 'nori', [], { x: 30, y: 24, r: 90 }, { n: 12 });
      if (plain && d.has(/комбу/)) s += piece(20, 10, 24, box(96, 62, 7), '#0b1d18', '#24483a', line('M-34 -14h50M-34 2h64', '#3f6a58', 3), 6, 0.95);
      return s + put(['peanut', 'chiliring', 'herb', 'scallion', 'sesame'], A) + (fried ? scatter(R, 'scallion', [], C, { n: 12 }) : '') + (asian ? sticks() : spoon());
    }

    s = plate(pick(T.includes('beef') ? true : null), style);
    if (d.kind === 'patties') return s + [[-62, -50, 12], [54, -62, -24], [74, 38, 64], [-14, 72, 4], [-88, 42, 80]].map(([x, y, a]) => TOP.patty.draw(R, x, y, a)).join('') + scatter(R, 'herb', [], { x: 0, y: 0, r: 120 }, { n: 7 });
    const soy = d.has(/соев|устричн|терияк|васаби/);
    const wet = soy || T.includes('beef') || d.has(/соус|бульон|паст|сливк|томат|доубань|кочудян/) || d.t(/шакшук/) || /соус|подлив|туш[её]н|рагу/.test(String(r.subtitle || '').toLowerCase());
    const hotSauce = d.t(/шакшук/) || d.has(/чили|остр|доубань|кочудян|соус \S*.*[\u4e00-\u9fff]/);
    if (wet || (T.includes('egg') && !T.some((n) => TOP[n].r > 20 && n !== 'egg'))) {
      const [c, l] = d.color ? [d.color, d.color] : soy ? ['#4a1710', '#7a2c16'] : hotSauce ? ['#9c2a0c', '#cf4a1c'] : ['#8c4a20', '#a8622f'];
      s += path(blob(R, 129, 125, 0.05, 11), c) + path(blob(R, 116, 111, 0.07, 11), l, 'fill-opacity=".6" transform="translate(-5 -7)"');
    }
    const mains = ['cucumber', 'fish', 'beef', 'chicken', 'shrimp', 'tofu', 'potato', 'carrot', 'cabbage', 'tomato', 'mushroom', 'pumpkin', 'eggplant', 'zucchini', 'pepper', 'broccoli', 'beans', 'lettuce', 'ham'].filter((n) => T.includes(n));
    s += heap(R, mains, 108) + (mains.length ? put(['onion'], { x: 0, y: 0, r: 122 }, { n: 5 }) : heap(R, ['onion'].filter((n) => T.includes(n)), 108));
    if (T.includes('egg') && (!mains.length || d.t(/яйц|яич|омлет|шакшук|глазун/))) s += scatter(R, 'egg', [], { x: 0, y: 0, r: 100 }, { n: 3, tight: 0.95 });
    else if (!mains.length && !T.includes('onion')) s += spread(R, 118, d.color || '#b86a22', d.color || '#e09a48') + scatter(R, 'herb', [], { x: 0, y: 0, r: 110 }, { n: 7 });
    if (d.has(/майонез/)) { const m = d.has(/васаби/) ? ['#8fae45', '#d6ec96'] : ['#d9c79a', '#fff9e6']; const z = 'M-92 -30L-40 -84L-52 6L36 -78L-30 58L88 -34L22 84L98 40'; s += line(z, m[0], 9, 'transform="translate(2 4)"') + line(z, m[1], 8); }
    return s + put(['chili'], { x: 0, y: 0, r: 124 }, { tight: 0.5 }) + put(['garlic'], { x: 0, y: 0, r: 124 }, { n: 8 }) + put(small, { x: 0, y: 0, r: 124 }) + (asian ? sticks() : '');
  }

  /* page header, shared by the recipe engine and the instant preview while the recipe file loads */
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  /* short words don't hang at the end of a title line */
  const nb = (s) => String(s || '').replace(/(^|\s)(\S{1,2})\s/g, '$1$2\u00a0');
  function hero(r) {
    const c = field(r);
    document.documentElement.style.setProperty('--field', c.bg);
    document.documentElement.style.setProperty('--field-ink', c.ink);
    const tc = document.querySelector('meta[name="theme-color"]'); if (tc) tc.content = c.bg;
    const active = (r.time && r.time.active_min) || r.active_min;
    const total = (r.time && r.time.total_min) || r.total_min;
    const long = Math.max(...String(r.title || '').split(/[\s-]+/).map((w) => w.length)) > 10 || String(r.title || '').length > 26;
    return `<header class="head"><div class="head-in">
      <div class="head-t">
        ${r.cuisine ? `<p class="eyebrow">${esc(r.cuisine)}</p>` : ''}
        <h1 class="title${long ? ' long' : ''}">${esc(nb(r.title || 'Рецепт'))}</h1>
        ${r.subtitle ? `<p class="subtitle">${esc(r.subtitle)}</p>` : ''}
        ${active || total ? `<p class="meta">${total ? `<span><b>${Number(total)}</b> минут всего</span>` : ''}${active ? `<span><b>${Number(active)}</b> минут работы</span>` : ''}</p>` : ''}
      </div>
      <div class="head-dish">${svg(r)}</div>
    </div></header>`;
  }

  const cache = {};
  const svg = (r) => cache[r.id] || (cache[r.id] = `<svg class="dish-svg" viewBox="-212 -212 424 424" aria-hidden="true" focusable="false">${draw(r)}</svg>`);
  return { svg, field, suits, read, hero, nb };
})();

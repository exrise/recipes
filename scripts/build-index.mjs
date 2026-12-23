// Builds recipes/index.json (the catalogue) from recipes/*.json and validates every recipe.
// Run: node scripts/build-index.mjs  (CI runs it on every push before deploying Pages)
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

globalThis.window = globalThis.window || {};
await import('../dish.js');
const { Dish } = globalThis.window;

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = join(root, 'recipes');
const files = readdirSync(dir).filter((f) => f.endsWith('.json') && f !== 'index.json').sort();

const errors = [];
const out = [];
for (const f of files) {
  const id = f.replace(/\.json$/, '');
  let r;
  try { r = JSON.parse(readFileSync(join(dir, f), 'utf8')); } catch (e) { errors.push(`${f}: invalid JSON (${e.message})`); continue; }
  if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) errors.push(`${f}: file name must be a lowercase latin slug`);
  if (!r.title) errors.push(`${f}: missing title`);
  if (!Array.isArray(r.ingredients) || !r.ingredients.length) errors.push(`${f}: no ingredients`);
  if (!Array.isArray(r.steps) || !r.steps.length) errors.push(`${f}: no steps`);
  const ids = new Set((r.ingredients || []).map((it) => it.id));
  for (const st of r.steps || []) {
    for (const m of String(st.text || '').matchAll(/\{([a-zA-Z0-9_-]+)(\*[\d.]+)?\}/g)) {
      if (!ids.has(m[1])) errors.push(`${f}: step "${st.title}" uses unknown {${m[1]}}`);
    }
  }
  const servings = Math.max(1, Number(r.servings) || 2);
  const tot = { kcal: 0, protein: 0, fat: 0, carb: 0 };
  for (const it of r.ingredients || []) {
    const g = it.count != null ? Number(it.count) * (Number(it.piece_g) || 0) : Number(it.g) || 0;
    for (const k of Object.keys(tot)) tot[k] += ((it.n && Number(it.n[k])) || 0) * g / 100;
  }
  const per = Object.fromEntries(Object.entries(tot).map(([k, v]) => [k, Math.round((v / servings) * 10) / 10]));
  out.push({
    id,
    title: r.title || id,
    subtitle: r.subtitle || '',
    cuisine: r.cuisine || '',
    region: r.region || r.cuisine || '',
    category: r.category || '',
    tags: r.tags || [],
    servings,
    total_min: (r.time && Number(r.time.total_min)) || null,
    active_min: (r.time && Number(r.time.active_min)) || null,
    added: r.added || '',
    updated: r.updated || r.added || '',
    ingredients: (r.ingredients || []).map((it) => it.name).filter(Boolean),
    ...per,
    ...(r.art ? { art: r.art } : {}),
  });
}

if (errors.length) {
  console.error('Recipe check failed:\n  ' + errors.join('\n  '));
  process.exit(1);
}
// Card colours: walking from the oldest recipe to the newest, take the suitable colour that was used longest ago.
// A new recipe never recolours the old ones.
const used = {};
[...out].sort((a, b) => a.added.localeCompare(b.added) || b.title.localeCompare(a.title, 'ru')).forEach((r, i) => {
  r.field = Dish.suits(r).reduce((best, c) => ((used[c] ?? -99) < (used[best] ?? -99) ? c : best));
  used[r.field] = i;
});
writeFileSync(join(dir, 'index.json'), JSON.stringify(out, null, 1) + '\n');
console.log(`index.json: ${out.length} recipes`);
if (process.env.GITHUB_ACTIONS) await import('./stamp.mjs');

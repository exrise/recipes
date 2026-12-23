// Builds the two files of the recipe-card skill template from the site's sources.
// Run: node scripts/build-template.mjs <output folder>
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = process.argv[2];
if (!out) { console.error('Usage: node scripts/build-template.mjs <output folder>'); process.exit(1); }
const read = (f) => readFileSync(join(root, f), 'utf8');
const FONTS = '@import url("https://fonts.googleapis.com/css2?family=Dela+Gothic+One&family=Golos+Text:wght@400..900&display=swap");\n';

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'recipe.js'), read('dish.js') + '\n' + read('recipe.js'));
writeFileSync(join(out, 'recipe.css'), FONTS + read('recipe.css'));
console.log('Template written to ' + out);

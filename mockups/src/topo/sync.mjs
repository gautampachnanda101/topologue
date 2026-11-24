// Inlines the shared Topo kit (sample.js + core.js + ui.js) into the Topo pages, writing src/pages/<name>.html.
// Usage (from mockups/): node src/topo/sync.mjs && node build.mjs
// Edit the page sources in src/topo/pages/, not the generated src/pages/ copies.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const kit = ['sample.js', 'core.js', 'ui.js'].map((f) => readFileSync(join(here, f), 'utf8')).join('\n');
for (const f of readdirSync(join(here, 'pages')).filter((f) => f.endsWith('.html'))) {
  const src = readFileSync(join(here, 'pages', f), 'utf8');
  const out = src.replace('/*@@topo@@*/', () => kit).replace('<!-- @@topo-note@@ -->', `<!-- Source: src/topo/pages/${f} plus the shared kit in src/topo/. Run: node src/topo/sync.mjs && node build.mjs -->`);
  writeFileSync(join(here, '..', 'pages', f), out);
  console.log('synced', f);
}

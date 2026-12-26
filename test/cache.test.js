import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const html = readFileSync(new URL('index.html', root), 'utf8');
const map = JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)?.[1] ?? '{"imports":{}}').imports;
const version = html.match(/src="app\.js\?v=(\d+)"/)?.[1];

// GitHub Pages simpan fail dalam cache; tanpa versi, HTML baru boleh jumpa JS lama.
test('the stylesheet, entry script and every module carry the same version', () => {
  assert.ok(version, 'app.js has no version');
  assert.ok(html.includes(`href="app.css?v=${version}"`));
  const modules = readdirSync(root).filter(f => f.endsWith('.js') && !['app.js', 'serve.js'].includes(f));
  assert.deepEqual(map, Object.fromEntries(modules.sort().map(f => [`./${f}`, `./${f}?v=${version}`])));
});

test('the menu is what shows before any script runs', () => {
  assert.match(html, /<section id="home" class="home">/);
  assert.match(html, /<main hidden>/);
});

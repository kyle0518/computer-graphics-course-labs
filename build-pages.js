'use strict';

const fs = require('node:fs');
const assert = require('node:assert/strict');
const path = require('node:path');
const destination = path.join(__dirname, '_site');

// Enumerated publish boundary. No recursively copied subtree or legacy model leaves this checkout.
const assets = [
  'game.js', 'play.js',
  'renderer/planet.mjs', 'renderer/planet-geometry.mjs',
  'labs/index.html', 'labs/shared/labs.css', 'labs/shared/model.mjs', 'labs/shared/stage.mjs',
  'labs/geometry/index.html', 'labs/geometry/geometry.mjs',
  'labs/articulated-arm/index.html', 'labs/articulated-arm/arm.mjs',
];
const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8')
  .replace(/^ *<script data-local-3d src="[^"]+"><\/script>\r?\n/gm, '')
  .replace('<html lang="zh-Hant">', '<html lang="zh-Hant" data-renderer="procedural">');
assert.ok(html.includes('data-renderer="procedural"'), 'Hosted renderer mode was not enabled');
assert.deepEqual(html.match(/<script\b[^>]*>/gi), [
  '<script src="game.js">', '<script src="play.js">',
], 'Unexpected entry scripts in Pages build');

for (const relative of assets) {
  const source = path.join(__dirname, relative);
  assert.ok(fs.lstatSync(source).isFile() && fs.realpathSync(source) === source,
    'Pages assets must be regular files inside the repository: ' + relative);
}
fs.mkdirSync(destination);
fs.writeFileSync(path.join(destination, 'index.html'), html);
for (const relative of assets) {
  const target = path.join(destination, relative);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(path.join(__dirname, relative), target);
}
console.log('Staged ' + (assets.length + 1) + ' allowlisted files in _site.');

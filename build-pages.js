'use strict';

// Keep the hosted game independent of local-only models and renderer scripts.
// Create a new directory, never reuse a cache that might contain old assets.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const path = require('node:path');
const destination = path.join(__dirname, '_site');
const scripts = ['game.js', 'play.js'];
const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8')
  .replace(/^ *<script data-local-3d src="[^"]+"><\/script>\r?\n/gm, '');
assert.deepEqual(html.match(/<script\b[^>]*>/gi), scripts.map(name => `<script src="${name}">`),
  'Unexpected scripts in Canvas-only Pages build');

fs.mkdirSync(destination);
fs.writeFileSync(path.join(destination, 'index.html'), html);
for (const name of scripts) fs.copyFileSync(path.join(__dirname, name), path.join(destination, name));

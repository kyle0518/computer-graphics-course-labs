'use strict';

const fs = require('node:fs');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createHash } = require('node:crypto');
const destination = path.join(__dirname, '_site');
const files = new Map();

function source(name) {
  const file = path.join(__dirname, name);
  assert.ok(fs.lstatSync(file).isFile() && fs.realpathSync(file) === file,
    'Pages sources must be ordinary files inside the repository: ' + name);
  return fs.readFileSync(file);
}
function publish(to, bytes) {
  assert.ok(!files.has(to), 'Duplicate Pages output: ' + to);
  files.set(to, bytes);
}
function add(from, to = from) { publish(to, source(from)); }
function sha256(bytes) { return createHash('sha256').update(bytes).digest('hex'); }

const glAssets = {
  "cuon-matrix.js": "61954e41d20204f25dd920a4b43589b3188bd09f0e83fe97332a9fba75f990cb",
  "webgl-utils.js": "078f3ddf03479156b5753123491c0c315897d647c7ff1f6664225a84ec5a9248",
  "asteroid_normal_map.jpg": "3d6da4c8ca9937c85e54b46360ec03ddf6eb462bcee4ef172086f35554bb52a4",
  "cube.obj": "21f3f78c5eb2619c658a4d54c548ee99c3d1f72517f354a68730a27bd932acd6",
  "low-poly-fox-by-pixelmannen.obj": "ba3daf6a1fb5f745010e77bc4af7c07e0fe7d3dc4fee5df5b26abd8eac460487",
  "low-poly-fox-by-pixelmannen.mtl": "81ac84d338737a53a22e4015c5e0f4a68c9bbabef9ffb547e0ae7ac3e6d85dc0",
  "nx.png": "e25e6f47c4561e72ac0883690b3c7c24fe28f834e436cd5d43e7f6ba0b3069fd",
  "ny.png": "6eea888d4fae8be23f45be3ae93535c9c7138bd188645c4b4fe1d14966c68adf",
  "nz.png": "810e3612f34dead084b0aa4fcbffe323859b32970f6dde8fa8e375bd2cb519a0",
  "px.png": "449dbab0aa4af7f60faaca13cd370737bfc9522fbb61dab24f7d570f5515106f",
  "py.png": "012df104cacec16131a8219f2ffb00534b7d8c6f87156c9854ed3b22d256903a",
  "pz.png": "14e5ee525bf9d11f230c729ad31bdde62845385e9ace052278afcc190fb6ea3a",
  "plane.obj": "93cfb0149d1d50903214e67e95a6ed0048d51d479fc92a40292a2dd6dc2d1d61",
  "pyramid.obj": "f0489ae55c46b6c2c9d7ca6d920833f63d9f2beffd6279c81242e280b800e4f9",
  "rose.obj": "465eeed50677e863aa4a60f91e3e5499e7b71f1fc1b506fe9bb44b3a16034de5",
  "rose.mtl": "664983a3347377bba3dec02ba403f1060e07509ea09832053ce206f47163f534",
  "rose_texture.jpg": "5db0909d5a7365649c40d40419a7e218c4e565ce38258bb2775704275ced93b4",
  "sphere.obj": "ff4799b15ef0d7d53a4fd61fb9498712a9c12acf4d4aa68c45bd21d8a73bf3d2",
  "texture.png": "c6a8a9c18c65c068900816f81df51f0671a44b28315480524fae5c550af46c6e"
};
for (const [name, digest] of Object.entries(glAssets)) {
  const bytes = source(name);
  assert.equal(sha256(bytes), digest, 'Original asset changed: ' + name);
  publish(name, bytes);
}
const finalRenderer = source('course-originals/final/WebGL.js');
assert.equal(sha256(finalRenderer), 'f47ebb24735a6d63b7ddc8ea0708f990b4796e1c1196842fc3d1b819b2c3615d');
publish('WebGL.js', finalRenderer);

const button = (key, title, group = '', initial = false) =>
  '<button type="button" data-key="' + key + '"' +
  (group ? ' data-key-group="' + group + '" aria-pressed="' + initial + '"' : '') +
  '>' + title + '</button>';
const originalControls = {
  final: [
    button('w','↑ 上'),button('a','← 左'),button('s','↓ 下'),button('d','→ 右'),
    button('v','V 切換視角'),button('c','C 自動移動'),
  ].join(''),
  hw1: [
    button('p','P 點','shape',true),button('h','H 橫線','shape'),button('v','V 直線','shape'),
    button('t','T 三角形','shape'),button('q','Q 正方形','shape'),button('c','C 圓','shape'),
    button('r','R 紅','ink',true),button('g','G 綠','ink'),button('b','B 藍','ink'),
  ].join(''),
  hw2: '',
};
const names = { final: 'The Little Prince · 期末作品原版', hw1: 'HW1 · 幾何圖元原版', hw2: 'HW2 · 階層機械臂原版' };
const guidance = {
  final: '原版會立即開始移動。WASD 操作，V 切換成可看到狐狸、玫瑰和飛機的全景，C 切換自動移動。',
  hw1: '原版：用 P、H、V、T、Q、C 選圖元，R、G、B 選色，再點畫布。每種圖元保留最近五筆。',
  hw2: '原版：使用畫布下的七個滑桿。移動底座、調整尺寸，再試著拉長線段和轉動夾爪。',
};
function originalPage(kind, target) {
  const bytes = source((kind === 'final' ? 'course-originals/' : 'course-faithful/') + kind + '/index.html');
  if (kind === 'final') assert.equal(sha256(bytes), '69c388ff48b192d056b5997fa7111790c36e42911114464fea218682dd16015c');
  const prefix = kind === 'final' ? './' : '../../';
  const nav = '<nav class="course-nav" aria-label="作品導覽"><a href="' + prefix +
    'labs/">電腦圖學作品集</a>' + (kind === 'final' ? '<a href="./alternate/">平面改編版（非原作）</a>' : '<a href="../../">期末作品原版</a>') +
    '<a href="' + prefix + 'credits.html">來源</a></nav>';
  const controls = '<div class="course-controls" data-course-controls hidden aria-label="原版鍵盤映射">' + originalControls[kind] + '</div>';
  const error = '<p class="course-error" data-original-error hidden>' + (kind === 'final'
    ? '也可以開啟 <a href="./alternate/">平面改編版</a>（不是原版）。'
    : '這項原版作業需要 WebGL 2，請以支援的瀏覽器開啟。') + '</p>';
  let page = bytes.toString('utf8')
    .replace('<html>', '<html lang="zh-Hant">')
    .replace(/<title>[^<]*<\/title>/, '<title>' + names[kind] + '</title>')
    .replace('</head>', '  <meta name="viewport" content="width=device-width, initial-scale=1">\n' +
      '    <link rel="stylesheet" href="' + prefix + 'original.css">\n' +
      '    <script src="' + prefix + 'original.js" defer></script>\n</head>')
    .replace('<body onload="main()">', '<body data-original="' + kind + '">\n' + nav +
      '\n<p class="course-note">' + guidance[kind] + '</p><p class="course-note" role="status" data-original-state>正在載入原版…</p>\n' + error + controls)
    .replace('<canvas id="webgl"', '<canvas id="webgl" aria-label="' + names[kind] + '"');
  assert.ok(page.includes('data-original="' + kind + '"') && !page.includes('onload="main()"'),
    'Original entry point changed: ' + kind);
  publish(target, page);
}
originalPage('final', 'index.html');

// The original coursework lab sources are isolated from the previously designed extensions.
originalPage('hw1', 'labs/geometry/index.html');
originalPage('hw2', 'labs/articulated-arm/index.html');
add('course-faithful/hw1/WebGL.js', 'labs/geometry/WebGL.js');
add('course-faithful/hw2/WebGL.js', 'labs/articulated-arm/WebGL.js');
add('course-site/lab-gpu.js', 'lab-gpu.js');
add('course-site/index.html', 'labs/index.html');
add('course-site/original.js', 'original.js');
add('course-site/original.css', 'original.css');
add('course-site/credits.html', 'credits.html');

// Keep the previous Canvas adaptation optional and explicitly separate. No new 3D art is hosted.
const alternate = source('index.html').toString('utf8')
  .replace(/^ *<script data-local-3d src="[^"]+"><\/script>\r?\n/gm, '')
  .replace('href="./labs/"', 'href="../labs/"')
  .replace('<title>小王子・星途貪食蛇</title>', '<title>星途貪食蛇 · 平面改編版（非原作）</title>')
  .replace('<small>小王子 · 星球 01</small>', '<small>平面改編版 · 非原作</small>');
assert.deepEqual(alternate.match(/<script\b[^>]*>/gi), ['<script src="game.js">', '<script src="play.js">']);
publish('alternate/index.html', alternate);
add('game.js', 'alternate/game.js');
add('play.js', 'alternate/play.js');

fs.mkdirSync(destination);
for (const [name, data] of files) {
  const target = path.join(destination, name);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, data);
}
console.log('Staged ' + files.size + ' explicitly allowlisted files in _site.');

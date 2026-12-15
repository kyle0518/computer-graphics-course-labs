'use strict';

const assert = require('node:assert/strict');

const projects = {
  final: {
    title: 'The Little Prince', pageTitle: 'The Little Prince · 期末作品原版',
    label: 'FINAL PROJECT', name: '期末作品', href: '', tag: '原版 3D',
    summary: '在星空中移動狐狸，收集玫瑰。按 V 從第一人稱切換到全景。',
    hint: '第一人稱開始。按 V 看狐狸、玫瑰與飛機。',
  },
  hw1: {
    title: '幾何圖元', pageTitle: 'HW1 · 幾何圖元原版',
    label: 'LAB 01 / PRIMITIVES', name: '幾何圖元', href: 'labs/geometry/', tag: '原作操作',
    summary: '選擇圖元與 RGB 墨色，點擊畫布繪製。每種圖元只留下最近五筆。',
    hint: '選一個圖元與顏色，再點擊畫布。',
  },
  hw2: {
    title: '階層機械臂', pageTitle: 'HW2 · 階層機械臂原版',
    label: 'LAB 02 / TRANSFORMS', name: '階層機械臂', href: 'labs/articulated-arm/', tag: '原作操作',
    summary: '移動底座、旋轉關節，觀察下游的前臂與夾爪如何跟著變換。',
    hint: '先移動底座，再改變第一關節，比較整條變換鏈。',
  },
};

function header(prefix, active) {
  const tabs = ['final', 'hw1', 'hw2'].map(key => {
    const item = projects[key];
    const selected = key === active ? ' aria-current="page"' : '';
    return '<a href="' + prefix + item.href + '"' + selected + '>' + item.name + '</a>';
  });
  return '<a href="#content" class="skip">跳到作品內容</a>' +
    '<header class="masthead"><div class="site-width mast-inner">' +
    '<a class="mark" href="' + prefix + 'labs/"' + (active === 'index' ? ' aria-current="page"' : '') +
    '><span class="mark-icon" aria-hidden="true"><i></i><i></i><i></i></span>電腦圖學作品集</a>' +
    '<nav class="tabs" aria-label="作品導覽">' + tabs.join('') + '</nav></div></header>';
}

const footer = prefix => '<footer class="page-end"><div class="site-width end-inner">' +
  '<span>COMPUTER GRAPHICS / COURSE STUDIES</span><a href="' + prefix + 'credits.html">素材與程式來源</a>' +
  '</div></footer>';

function html(title, prefix, active, content, extra = '') {
  return '<!doctype html>\n<html lang="zh-Hant"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>' + title + '</title><link rel="stylesheet" href="' + prefix + 'original.css">' +
    extra + '</head><body' + (projects[active] ? ' data-original="' + active + '"' : '') + '>' +
    header(prefix, active) + content + footer(prefix) + '</body></html>\n';
}

function one(document, regex, label) {
  const matches = [...document.matchAll(regex)];
  assert.equal(matches.length, 1, 'Expected one original ' + label);
  return matches[0][0];
}

function key(key, name, group, selected = false) {
  const character = key.toUpperCase();
  return '<button type="button" class="key-button" data-key="' + key + '" aria-label="' +
    character + ' ' + name + '"' + (group ? ' data-key-group="' + group + '" aria-pressed="' + selected + '"' : '') +
    '><kbd aria-hidden="true">' + character + '</kbd><span aria-hidden="true">' + name + '</span></button>';
}

function panelTitle(kicker, title) {
  return '<header class="panel-head"><span class="micro">' + kicker + '</span><h2>' + title + '</h2></header>';
}

function finalRail(document) {
  const score = one(document, /<span id="current-score">[^<]*<\/span>/g, 'current score');
  const best = one(document, /<span id="best-score">[^<]*<\/span>/g, 'best score');
  const dirs = [key('w', '上'), key('a', '左'), key('s', '下'), key('d', '右')].join('');
  return '<aside class="control-panel" aria-label="原版操作">' + panelTitle('CONTROLS', '操作') +
    '<div class="score-cards">' + score + best + '</div>' +
    '<div class="controls-inner" data-course-controls hidden aria-label="原版鍵盤映射">' +
    '<div class="move-keys" role="group" aria-label="移動方向">' + dirs + '</div>' +
    '<div class="secondary-keys">' + key('v', '切換視角') + key('c', '自動移動') + '</div></div>' +
    '<p class="control-detail"><strong>V 切換全景</strong>，可看到狐狸、玫瑰與飛機。拖曳畫布可轉動原版攝影機。</p>' +
    '<a class="quiet-link" href="./alternate/">平面改編版（非原作）<span aria-hidden="true"> ↗</span></a></aside>';
}

function shapeRail() {
  const shapes = [['p','點'], ['h','橫線'], ['v','直線'], ['t','三角形'], ['q','正方形'], ['c','圓']]
    .map(([letter, label], i) => key(letter, label, 'shape', i === 0)).join('');
  const inks = [['r','紅'], ['g','綠'], ['b','藍']]
    .map(([letter, label], i) => key(letter, label, 'ink', i === 0)).join('');
  return '<aside class="control-panel" aria-label="原作工具">' + panelTitle('CONTROLS', '繪圖工具') +
    '<div class="controls-inner" data-course-controls hidden aria-label="原版鍵盤映射">' +
    '<div class="control-group" role="group" aria-label="圖元"><h3>圖元</h3><div class="shape-keys">' + shapes +
    '</div></div><div class="control-group" role="group" aria-label="墨色"><h3>墨色</h3><div class="palette-keys">' +
    inks + '</div></div></div><p class="control-detail">試試 <strong>Q</strong>、<strong>B</strong>，在畫布上蓋一個藍色正方形。</p></aside>';
}

function railSlider(document, id, label, unit = '') {
  const input = one(document, new RegExp('<input[^>]+id="' + id + '"[^>]*>', 'g'), id);
  const [, value] = input.match(/value="([^"]+)"/);
  return '<label class="slider-row" for="' + id + '"><span class="slider-head">' + label +
    '<output data-slider-value="' + id + '" data-unit="' + unit + '" aria-hidden="true">' + value + unit +
    '</output></span>' + input + '</label>';
}

function armRail(document) {
  return '<aside class="control-panel" aria-label="原作滑桿">' + panelTitle('CONTROLS', '關節滑桿') +
    '<div class="slider-groups" data-course-controls hidden>' +
    '<section><h3>底座與比例</h3>' + railSlider(document, 'Translate-X', '水平位移') +
    railSlider(document, 'Translate-Y', '垂直位移') + railSlider(document, 'Size', '整體尺寸') +
    '</section><section><h3>連桿與夾爪</h3>' + railSlider(document, 'jointForFirst', '第一關節', '°') +
    railSlider(document, 'jointForSecond', '第二關節', '°') + railSlider(document, 'lengthForLine', '連桿長度') +
    railSlider(document, 'jointForClaw', '夾爪角度', '°') + '</section></div></aside>';
}

function originalPage(document, kind) {
  const prefix = kind === 'final' ? './' : '../../';
  const p = projects[kind];
  const canvas = one(document, /<canvas id="webgl"[^>]*>[\s\S]*?<\/canvas>/g, 'canvas')
    .replace('id="webgl"', 'id="webgl" aria-label="' + p.pageTitle + '"');
  // Source script tags, order and document-relative URL are carried through unchanged.
  const scripts = [...document.matchAll(/<script src="[^"]+"><\/script>/g)].map(m => m[0]).join('\n');
  assert.equal(scripts.split('\n').length, kind === 'hw1' ? 2 : 3, 'Original script entry points changed');
  const errors = kind === 'final'
    ? '<a class="button-link" href="./alternate/">開啟平面改編版 <span aria-hidden="true">↗</span></a>'
    : '<a class="button-link" href="../../labs/">回到作品集 <span aria-hidden="true">↗</span></a>';
  const controls = kind === 'final' ? finalRail(document) : kind === 'hw1' ? shapeRail() : armRail(document);
  return html(p.pageTitle, prefix, kind, '<main id="content" class="site-width" tabindex="-1">' +
    '<section class="page-intro"><p class="eyebrow">' + p.label + '<span>' + p.tag + '</span></p>' +
    '<h1>' + p.title + '</h1><p class="lede">' + p.summary + '</p></section>' +
    '<div class="workbench"><figure class="scene"><div class="scene-top"><span class="micro">WEBGL CANVAS</span>' +
    '<p role="status" data-original-state>正在載入原版…</p></div>' +
    '<div class="scene-display">' + canvas +
    '<div class="course-error" data-original-error hidden><h2>此畫面需要 WebGL 2</h2>' +
    '<p>瀏覽器未能啟用 WebGL。原版畫面沒有替換成其他效果。</p>' + errors + '</div></div>' +
    '<figcaption>' + p.hint + '</figcaption></figure>' + controls + '</div></main>' + scripts,
  '<script src="' + prefix + 'original.js" defer></script>');
}

const artwork = {
  hw1: '<svg aria-hidden="true" viewBox="0 0 360 180"><g fill="none" stroke="#48515c"><path d="M31 148H332M31 31V148"/><path stroke-dasharray="3 5" d="M31 91H332M120 31V148M229 31V148"/></g><path fill="#597cfd" d="M72 68h46v46H72z"/><circle fill="#73c5a1" cx="180" cy="91" r="29"/><path fill="#e47768" d="m269 57 36 61h-72z"/></svg>',
  hw2: '<svg aria-hidden="true" viewBox="0 0 360 180"><path d="M79 148h213" stroke="#586371"/><path d="M267 133V49" stroke="#dfbf67" stroke-width="15"/><path d="M266 49H135V90" stroke="#7499e0" stroke-width="10" fill="none"/><circle cx="267" cy="49" r="13" fill="#e19663"/><circle cx="135" cy="49" r="10" fill="#e19663"/><path d="m135 90-20 28m20-28 20 28" fill="none" stroke="#dfbf67" stroke-width="9"/><path d="m108 109-12 19 23-5zm51 0 12 19-23-5z" fill="#75c3a6"/><circle cx="135" cy="90" r="7" fill="#75c3a6"/></svg>',
  final: '<svg aria-hidden="true" viewBox="0 0 360 180"><g fill="none"><ellipse transform="rotate(-22 180 102)" cx="180" cy="102" rx="119" ry="31" stroke="#5e6873"/><ellipse transform="rotate(-22 180 102)" cx="180" cy="102" rx="101" ry="28" stroke="#454d57" stroke-dasharray="3 5"/><circle cx="180" cy="91" r="47" fill="#242a35" stroke="#797e87"/><path d="M142 119a47 47 0 0 1 67-64" stroke="#c6a875" stroke-width="2"/><circle cx="226" cy="82" r="4" fill="#e1c58e"/><path d="M279 48h12m-6-6v12M80 64h10m-5-5v10M244 128h9m-4.5-4.5v9" stroke="#b0b8c0"/></g></svg>',
};
function indexPage() {
  const descriptions = {
    hw1: '六種原作圖元，三種 RGB 墨色。用鍵盤與點擊在黑底畫布上作畫。',
    hw2: '七個滑桿控制底座、比例與關節，保留原作的彩色機械臂與變換順序。',
    final: '原版星空、光影與模型。跟著狐狸找玫瑰，按 V 換到全景。',
  };
  const names = { hw1:'HW1 · 幾何圖元（原版）', hw2:'HW2 · 階層式機械臂（原版）', final:'期末作品 · The Little Prince（原版）' };
  const links = { hw1:'./geometry/', hw2:'./articulated-arm/', final:'../' };
  const cards = ['hw1', 'hw2', 'final'].map(kind => {
    const p = projects[kind];
    return '<article class="project-card"><div class="cover cover-' + kind + '">' + artwork[kind] +
      '</div><div class="card-body"><p class="micro">' + p.label + '</p><h2>' + p.title + '</h2><p>' +
      descriptions[kind] + '</p><a href="' + links[kind] + '" aria-label="' + names[kind] +
      '" class="button-link">開啟作品 <span aria-hidden="true">↗</span></a></div></article>';
  }).join('');
  return html('電腦圖學作品集 · Computer Graphics Course Labs', '../', 'index',
    '<main id="content" class="site-width" tabindex="-1"><section class="page-intro index-intro">' +
    '<p class="eyebrow">COMPUTER GRAPHICS <span>03 件作品</span></p><h1>電腦圖學作品集</h1>' +
    '<p class="lede">從圖元、階層變換到原版《小王子》WebGL 期末作品，直接在瀏覽器操作。</p></section>' +
    '<div class="project-grid">' + cards + '</div><div class="index-note">' +
    '<p>三件作品使用 WebGL 2。期末作品另有選擇性的平面改編版，不改動原作。</p>' +
    '<a href="../alternate/">平面改編版（非原作） <span aria-hidden="true">↗</span></a></div></main>');
}
module.exports = { originalPage, indexPage };

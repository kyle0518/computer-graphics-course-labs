'use strict';

const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const { buildFinal } = require('../course-runtime/build-final.cjs');

const read = name => readFileSync(path.resolve(__dirname, '..', name), 'utf8');
const archive = read('course-originals/final/WebGL.js');
const helpers = read('course-runtime/final-support.js');
const camera = read('course-runtime/final-camera.js');
const generated = buildFinal(archive, helpers, camera);

test('the maintained renderer derives deterministically from the pinned archive', () => {
  assert.equal(createHash('sha256').update(archive).digest('hex'),
    'f47ebb24735a6d63b7ddc8ea0708f990b4796e1c1196842fc3d1b819b2c3615d');
  assert.equal(generated, buildFinal(archive, helpers, camera));
  assert.throws(() => buildFinal(archive.replace('function initCubeTexture(', 'function missing('), helpers, camera),
    /Invalid archival renderer section/);
  // The original shaders and gameplay tick are published without edits.
  const shaders = (source, end) => source.slice(source.indexOf('var VSHADER_'), source.indexOf(end));
  assert.equal(shaders(archive, 'function compileShader('), shaders(generated, '/////BEGIN:'));
  const tick = source => source.slice(source.indexOf('    var tick = function()'), source.indexOf('  tick();') + '  tick();'.length);
  assert.equal(tick(generated), tick(archive));
});

test('real scene meshes remain loadable; missing or empty models fail with their names', async () => {
  const context = vm.createContext({ console, fetch: async name => ({
    ok: name !== 'missing.obj',
    status: name === 'missing.obj' ? 404 : 200,
    text: async () => name === 'empty.obj' ? '# No geometry' : read(name),
  }) });
  vm.runInContext(generated, context);
  context.initVertexBufferForLaterUse = (_gl, positions) => positions.length / 3;
  for (const [file, expected, options] of [
    ['rose.obj', [28944], { needsTexture: true }],
    ['low-poly-fox-by-pixelmannen.obj', [1728], { needsTexture: true }],
    ['plane.obj', [8178, 5409, 135, 720, 1944, 522], {}],
    ['sphere.obj', [96120], {}],
    ['pyramid.obj', [36], {}],
    ['cube.obj', [36], { needsTangents: true }],
  ]) assert.deepEqual(Array.from(await context.loadOriginalModel(file, options)), expected, file);
  await assert.rejects(context.loadOriginalModel('missing.obj'), /missing\.obj \(HTTP 404\)/);
  await assert.rejects(context.loadOriginalModel('empty.obj'), /empty\.obj has|empty\.obj contains/);
});

test('skybox only generates mipmaps for the complete placeholders and all six real faces', () => {
  const pictures = [], uploads = [], mips = [];
  const gl = {
    TEXTURE_CUBE_MAP: 1, TEXTURE_CUBE_MAP_POSITIVE_X: 2, TEXTURE_CUBE_MAP_NEGATIVE_X: 3,
    TEXTURE_CUBE_MAP_POSITIVE_Y: 4, TEXTURE_CUBE_MAP_NEGATIVE_Y: 5,
    TEXTURE_CUBE_MAP_POSITIVE_Z: 6, TEXTURE_CUBE_MAP_NEGATIVE_Z: 7,
    RGBA: 8, UNSIGNED_BYTE: 9, TEXTURE_MIN_FILTER: 10, LINEAR_MIPMAP_LINEAR: 11,
    createTexture: () => ({}), bindTexture() {}, texParameteri() {},
    texImage2D(...args) { uploads.push(args); },
    generateMipmap() { mips.push(uploads.length); },
  };
  const context = vm.createContext({
    console, gl,
    Image: class { constructor() { pictures.push(this); this.naturalWidth = this.naturalHeight = 1500; } },
  });
  vm.runInContext(helpers, context);
  context.initCubeTexture('px', 'nx', 'py', 'ny', 'pz', 'nz', 512, 512);
  assert.deepEqual(pictures.map(pic => pic.src), ['px', 'nx', 'py', 'ny', 'pz', 'nz']);
  assert.deepEqual(mips, [6]);
  for (const i of [4, 1, 5, 0, 3]) pictures[i].onload();
  assert.deepEqual(mips, [6], 'no attempt against mixed-size faces');
  pictures[2].onload();
  assert.deepEqual(mips, [6, 12]);
});

test('shader compile/link failures release resources and reject startup', () => {
  let failStage = 2;
  let linkOk = true;
  const deleted = [], detached = [];
  const gl = {
    VERTEX_SHADER: 1, FRAGMENT_SHADER: 2, COMPILE_STATUS: 3, LINK_STATUS: 4,
    createShader: stage => stage,
    shaderSource() {}, compileShader() {}, attachShader() {}, linkProgram() {},
    getShaderParameter: stage => stage !== failStage,
    getShaderInfoLog: () => 'compile log', deleteShader: stage => deleted.push(stage),
    createProgram: () => 9, getProgramParameter: () => linkOk,
    getProgramInfoLog: () => 'link log', deleteProgram: id => deleted.push(id),
    detachShader: (_id, stage) => detached.push(stage),
  };
  const context = vm.createContext({ console });
  vm.runInContext(helpers, context);
  assert.throws(() => context.compileShader(gl, 'vertex', 'fragment'), /fragment shader failed.*compile log/);
  assert.deepEqual(deleted.splice(0), [2, 1]);
  failStage = 0;
  linkOk = false;
  assert.throws(() => context.compileShader(gl, 'vertex', 'fragment'), /failed to link.*link log/);
  assert.deepEqual(deleted.splice(0), [9, 1, 2]);
  linkOk = true;
  assert.equal(context.compileShader(gl, 'vertex', 'fragment'), 9);
  assert.deepEqual(detached, [1, 2]);
  assert.deepEqual(deleted, [1, 2]);
});

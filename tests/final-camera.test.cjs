'use strict';
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const context = vm.createContext({});
vm.runInContext(readFileSync(path.join(__dirname, '../course-runtime/final-camera.js'), 'utf8'), context);
const {finalDragAngles: drag, finalCameraDirection: look, bindFinalCameraDrag: bind} = context;
const views = [[.01, .01, -1], [-.1, -1, -1]];
const deg = 180 / Math.PI;
const yawOf = ([x, , z]) => Math.atan2(x, -z) * deg;
const pitchOf = ([x, y, z]) => Math.atan2(y, Math.hypot(x, z)) * deg;
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, [actual, expected]);

test('authored first frame vectors are exact; right and up drag steer signed yaw and pitch', () => {
  for (const base of views) {
    assert.equal(look(base, 0, 0), base);
    const desktop = drag(base, 0, 0, 210, -84, 840, 840);
    const phone = drag(base, 0, 0, 91, -36.4, 364, 364);
    close(desktop.yaw, phone.yaw);
    close(desktop.pitch, phone.pitch);
    const aimed = look(base, desktop.yaw, desktop.pitch);
    close(yawOf(aimed) - yawOf(base), 25);
    close(pitchOf(aimed) - pitchOf(base), 10);
    close(Math.hypot(...aimed), Math.hypot(...base));
  }
});

test('pitch stays local when looking sideways and cannot cross the poles', () => {
  for (const base of views) {
    for (const heading of [-90, 90]) {
      const original = look(base, heading, 0);
      const delta = drag(base, heading, 0, 0, -84, 840, 840);
      const raised = look(base, delta.yaw, delta.pitch);
      close(yawOf(raised), yawOf(original));
      close(pitchOf(raised) - pitchOf(original), 10);
    }
    for (const [dy, expected] of [[-99999, 89], [99999, -89]]) {
      const delta = drag(base, 170, 0, 105, dy, 840, 840);
      const aimed = look(base, delta.yaw, delta.pitch);
      close(delta.yaw, -177.5);
      close(pitchOf(aimed), expected);
      assert.ok(aimed.every(Number.isFinite) && Math.hypot(aimed[0], aimed[2]) > 0.01);
    }
  }
});

test('only the active primary pointer steers; capture, cancel and lost release end drag', () => {
  const handlers = new Map(), captured = new Set(), moves = [];
  const surface = {
    addEventListener: (type, callback) => handlers.set(type, callback),
    getBoundingClientRect: () => ({width: 842, height: 842}),
    setPointerCapture: id => captured.add(id),
    hasPointerCapture: id => captured.has(id),
    releasePointerCapture: id => captured.delete(id),
  };
  const stop = bind(surface, (...values) => moves.push(values));
  const emit = (type, props = {}) => handlers.get(type)({
    pointerId: 1, pointerType: 'mouse', isPrimary: true,
    button: 0, buttons: 1, clientX: 100, clientY: 110,
    preventDefault() {}, ...props,
  });
  emit('pointerdown', {button: 2});
  assert.equal(captured.size, 0);
  emit('pointerdown');
  assert.ok(captured.has(1));
  emit('pointermove', {pointerId: 2, clientX: 500});
  emit('pointermove', {clientX: 115, clientY: 120});
  assert.deepEqual(moves, [[15, 10, 842, 842]]);
  emit('pointerup', {clientX: 1200});
  emit('pointermove', {clientX: 200});
  assert.equal(moves.length, 1);
  assert.equal(captured.size, 0);
  emit('pointerdown', {pointerType: 'touch'});
  emit('pointermove', {pointerType: 'touch', clientY: 140});
  emit('pointercancel', {pointerType: 'touch'});
  assert.deepEqual(moves[1], [0, 30, 842, 842]);
  emit('pointerdown');
  emit('pointermove', {buttons: 0});
  assert.equal(captured.size, 0);
  emit('pointerdown');
  stop();
  stop();
  assert.equal(captured.size, 0);
});

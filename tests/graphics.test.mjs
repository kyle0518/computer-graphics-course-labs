import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WIDTH, HEIGHT, ARM_ORIGIN, UPPER, DEFAULT_POSE, PRESETS, makeMark, markPolygon,
  makeSpecimen, geometryScene, fanVertices, stroke, forward, aim, fromPointer,
} from '../labs/shared/model.mjs';
import {
  cellXZ, makeIsland, makeFox, makeRose, makeTrail, viewProjection,
} from '../renderer/planet-geometry.mjs';

const epsilon = 1e-8;
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < epsilon,
  actual + ' != ' + expected);
const samePoint = (a, b) => { near(a[0], b[0]); near(a[1], b[1]); };
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

test('each shape has the expected vertex count; low/high circle tessellation fits bounds', () => {
  const mark = { x: 420, y: 191, type: 'circle', size: 48, segments: 12, color: 'mint' };
  const sizes = { point: 12, horizontal: 4, vertical: 4, triangle: 3, square: 4, circle: 12 };
  for (const [type, count] of Object.entries(sizes)) {
    const vertices = markPolygon(makeMark({ ...mark, type }));
    assert.equal(vertices.length, count);
    assert.equal(fanVertices(vertices).length, 3 * (count - 2));
  }
  const triangle = markPolygon(makeMark({ ...mark, segments: 2 }));
  const smooth = markPolygon(makeMark({ ...mark, segments: 128 }));
  assert.equal(triangle.length, 3);
  assert.equal(smooth.length, 64);
  samePoint(smooth[0], [420, 143]);
  assert.throws(() => makeMark({ ...mark, size: NaN }), RangeError);
  assert.throws(() => makeMark({ ...mark, color: '__proto__' }), RangeError);
});

test('convex fan covers the original polygon exactly with consistent area', () => {
  const polygon = markPolygon(makeMark({x: 75, y: 90, size: 42, segments: 13, type: 'circle', color: 'lilac'}));
  const fan = fanVertices(polygon);
  const area = vertices => vertices.reduce((sum, [x, y], i) => {
    const [nx, ny] = vertices[(i + 1) % vertices.length];
    return sum + x * ny - y * nx;
  }, 0) / 2;
  let sum = 0;
  for (let i = 0; i < fan.length; i += 3) {
    const triangle = area(fan.slice(i, i + 3));
    assert.ok(triangle > 0);
    sum += triangle;
  }
  near(sum, area(polygon));
  const at = [22, 35];
  assert.ok(stroke(at, at, 4).flat().every(Number.isFinite));
});

test('triangle inspection preserves fill geometry and the specimen count', () => {
  const specimen = makeSpecimen();
  const plain = geometryScene(specimen, false, null);
  const inspected = geometryScene(specimen, true, null);
  assert.equal(specimen.length, 6);
  assert.equal(plain.shapes.length, 6);
  assert.equal(plain.triangles, 27);
  assert.equal(inspected.triangles, plain.triangles);
  assert.deepEqual(inspected.shapes.filter(s => s.color !== '#173348'), plain.shapes);
});

test('pointer mapping is resolution independent and rejects hidden drawing planes', () => {
  const bounds = { left: 20, top: 70, width: 360, height: 217.8947 };
  samePoint(fromPointer(200, 70 + bounds.height / 2, bounds), [WIDTH / 2, HEIGHT / 2]);
  samePoint(fromPointer(0, 500, bounds), [0, HEIGHT]);
  assert.equal(fromPointer(0, 0, { ...bounds, width: 0 }), null);
});

test('a parent transform moves the entire chain while preserving links and independent grip', () => {
  const straight = { base: 0, shoulder: 0, elbow: 0, extension: 100, grip: 25 };
  const body = forward(straight);
  samePoint(body.pivot, ARM_ORIGIN);
  samePoint(body.joint, [ARM_ORIGIN[0] + UPPER, ARM_ORIGIN[1]]);
  samePoint(body.wrist, [ARM_ORIGIN[0] + UPPER + 100, ARM_ORIGIN[1]]);
  const changed = forward({ ...straight, base: -70, shoulder: -90, elbow: 90, grip: 45 });
  samePoint(changed.pivot, [ARM_ORIGIN[0] - 70, ARM_ORIGIN[1]]);
  near(distance(changed.pivot, changed.joint), UPPER);
  near(distance(changed.joint, changed.wrist), straight.extension);
  samePoint(changed.wrist, [changed.pivot[0] + 100, changed.pivot[1] - UPPER]);
  for (const preset of Object.values(PRESETS)) {
    const { wrist, ...rest } = forward(preset);
    assert.ok(wrist.every(Number.isFinite));
    assert.equal(rest.claws.length, 2);
  }
});

test('both IK branches place the wrist at one target, even after base moves', () => {
  const target = [392, 170];
  for (const base of [-82, 0, 86]) {
    const start = { ...DEFAULT_POSE, base };
    const a = aim(start, target, 1), b = aim(start, target, -1);
    assert.equal(a.reach, 'reached');
    assert.equal(b.reach, 'reached');
    samePoint(forward(a.pose).wrist, target);
    samePoint(forward(b.pose).wrist, target);
    assert.ok(distance(forward(a.pose).joint, forward(b.pose).joint) > 1);
    near(a.pose.elbow, -b.pose.elbow);
  }
});

test('IK clamps both radial limits and stays finite at the folded singularity', () => {
  const far = aim(DEFAULT_POSE, [700, 30]);
  assert.equal(far.reach, 'outer');
  near(distance(forward(far.pose).wrist, ARM_ORIGIN), UPPER + DEFAULT_POSE.extension);
  const nearTarget = [ARM_ORIGIN[0], ARM_ORIGIN[1] - 2];
  const close = aim(DEFAULT_POSE, nearTarget, -1);
  assert.equal(close.reach, 'inner');
  near(distance(forward(close.pose).wrist, ARM_ORIGIN), UPPER - DEFAULT_POSE.extension);
  const singular = aim({ ...DEFAULT_POSE, extension: UPPER }, ARM_ORIGIN);
  assert.equal(singular.reach, 'reached');
  samePoint(forward(singular.pose).wrist, ARM_ORIGIN);
});

test('the planet maps real game indices, and all procedural meshes are finite RGB triangles', () => {
  assert.deepEqual([0, 10, 60, 110, 120].map(cell => cellXZ(cell)), [
    [-5, -5], [5, -5], [0, 0], [-5, 5], [5, 5],
  ]);
  const meshes = [makeIsland(11), makeFox(), makeRose(), makeTrail()];
  for (const mesh of meshes) {
    assert.ok(mesh.length > 0 && mesh.length % 18 === 0);
    assert.ok(mesh.every((value, i) => Number.isFinite(value) && (i % 6 < 3 || (value >= 0 && value <= 1))));
  }
  assert.deepEqual(meshes[0], makeIsland(11), 'island is deterministic');
});

test('the default 3D camera keeps the board corners and depth in clip space', () => {
  const matrix = viewProjection({ body: [60] }, { close: false, yaw: 0, pitch: 0 }, 11, 1);
  for (const [x, z] of [[-5.5, -5.5], [5.5, 5.5], [-5.5, 5.5], [5.5, -5.5]]) {
    const clip = [0, 1, 2].map(i => matrix[i] * x + matrix[8 + i] * z + matrix[12 + i]);
    assert.ok(clip.every(n => Math.abs(n) < 1), clip);
  }
  assert.equal(matrix[15], 1);
});

// Pure scene and kinematics functions. Coordinates are CSS-independent, with +y down.
export const WIDTH = 760;
export const HEIGHT = 460;
export const TAU = 2 * Math.PI;
export const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
export const radians = degrees => degrees * Math.PI / 180;
export const PALETTE = Object.freeze({
  mint: '#7af2c3', amber: '#ffd089', lilac: '#c1a7ff', coral: '#ff8d86',
});
export const TOOLS = Object.freeze({
  point: 'Point', horizontal: 'Horizontal', vertical: 'Vertical',
  triangle: 'Triangle', square: 'Square', circle: 'Circle',
});
export const MAX_MARKS = 128;
export const GUIDE = '#263e56';

export function pointsOnCircle(x, y, radius, sides, phase = -Math.PI / 2) {
  return Array.from({ length: sides }, (_, i) => {
    const a = phase + TAU * i / sides;
    return [x + Math.cos(a) * radius, y + Math.sin(a) * radius];
  });
}

export function rect(x, y, width, height) {
  return [[x, y], [x + width, y], [x + width, y + height], [x, y + height]];
}

export function stroke([x1, y1], [x2, y2], width) {
  const length = Math.hypot(x2 - x1, y2 - y1);
  if (length < 1e-9) return rect(x1 - width / 2, y1 - width / 2, width, width);
  const dx = (y2 - y1) * width / (2 * length);
  const dy = (x1 - x2) * width / (2 * length);
  return [[x1 + dx, y1 + dy], [x2 + dx, y2 + dy], [x2 - dx, y2 - dy], [x1 - dx, y1 - dy]];
}

export function makeMark({ x, y, size, segments, type, color }) {
  if (!Object.hasOwn(TOOLS, type) || !Object.hasOwn(PALETTE, color) ||
      ![x, y, size, segments].every(Number.isFinite)) throw new RangeError('Invalid mark');
  return {
    x: clamp(x, 0, WIDTH), y: clamp(y, 0, HEIGHT), size: clamp(size, 12, 96),
    segments: Math.round(clamp(segments, 3, 64)), type, color,
  };
}

export function markPolygon(mark) {
  const { x, y, size, type, segments } = mark;
  switch (type) {
    case 'point': return pointsOnCircle(x, y, Math.max(3, size / 7), 12);
    case 'horizontal': return stroke([x - size, y], [x + size, y], 4);
    case 'vertical': return stroke([x, y - size], [x, y + size], 4);
    case 'triangle': return pointsOnCircle(x, y, size, 3);
    case 'square': return rect(x - size * 0.72, y - size * 0.72, size * 1.44, size * 1.44);
    case 'circle': return pointsOnCircle(x, y, size, segments);
    default: throw new RangeError('Unknown mark');
  }
}

export function makeSpecimen() {
  return [
    { x: 145, y: 141, type: 'square', color: 'lilac', size: 51 },
    { x: 381, y: 133, type: 'circle', color: 'mint', size: 72, segments: 12 },
    { x: 604, y: 152, type: 'triangle', color: 'amber', size: 69 },
    { x: 145, y: 327, type: 'horizontal', color: 'coral', size: 68 },
    { x: 381, y: 326, type: 'vertical', color: 'lilac', size: 58 },
    { x: 605, y: 318, type: 'point', color: 'mint', size: 75 },
  ].map(props => makeMark({ segments: 16, ...props }));
}

export function geometryScene(marks, topology, cursor) {
  const shapes = [];
  let triangles = 0;
  for (const mark of marks) {
    const points = markPolygon(mark);
    triangles += points.length - 2;
    const color = PALETTE[mark.color];
    shapes.push({ points, color });
    if (topology) {
      for (let i = 2; i < points.length - 1; i++) {
        shapes.push({ points: stroke(points[0], points[i], 1.45), color: '#173348' });
      }
    }
  }
  if (cursor) drawCursor(shapes, cursor, '#f9f2d0');
  return { shapes, triangles };
}

function drawCursor(scene, [x, y], color) {
  for (const [a, b] of [
    [[x - 15, y], [x - 5, y]], [[x + 5, y], [x + 15, y]],
    [[x, y - 15], [x, y - 5]], [[x, y + 5], [x, y + 15]],
  ]) scene.push({ points: stroke(a, b, 2.3), color });
}

export const ARM_ORIGIN = Object.freeze([380, 352]);
export const UPPER = 132;
export const DEFAULT_POSE = Object.freeze({
  base: 0, shoulder: -132, elbow: 76, extension: 116, grip: 25,
});
export const PRESETS = Object.freeze({
  inspect: DEFAULT_POSE,
  reach: Object.freeze({ base: -84, shoulder: -114, elbow: 63, extension: 145, grip: 12 }),
  fold: Object.freeze({ base: 96, shoulder: -151, elbow: 142, extension: 86, grip: 37 }),
});
const step = ([x, y], length, angle) => [x + length * Math.cos(angle), y + length * Math.sin(angle)];

export function forward(pose) {
  const pivot = [ARM_ORIGIN[0] + pose.base, ARM_ORIGIN[1]];
  const a = radians(pose.shoulder), b = a + radians(pose.elbow);
  const joint = step(pivot, UPPER, a);
  const wrist = step(joint, pose.extension, b);
  const spread = radians(pose.grip);
  const claws = [1, -1].map(side => {
    const knuckle = step(wrist, 37, b + spread * side);
    return [knuckle, step(knuckle, 18, b - radians(18) * side)];
  });
  return { pivot, joint, wrist, claws };
}

// A clamped two-link inverse-kinematics solution; the gripper is not part of the reach.
export function aim(pose, [tx, ty], bend = 1) {
  const dx = tx - ARM_ORIGIN[0] - pose.base, dy = ty - ARM_ORIGIN[1];
  const l1 = UPPER, l2 = pose.extension;
  const requested = Math.hypot(dx, dy);
  const outer = l1 + l2, inner = Math.abs(l1 - l2);
  const distance = clamp(requested, inner, outer);
  const heading = requested > 1e-9 ? Math.atan2(dy, dx) : radians(pose.shoulder);
  const cosine = clamp((distance * distance - l1 * l1 - l2 * l2) / (2 * l1 * l2), -1, 1);
  const elbow = Math.acos(cosine) * (bend < 0 ? -1 : 1);
  const correction = distance < 1e-9 ? 0 : Math.atan2(l2 * Math.sin(elbow), l1 + l2 * Math.cos(elbow));
  const degrees = value => ((value * 180 / Math.PI + 540) % 360) - 180;
  return {
    pose: { ...pose, shoulder: degrees(heading - correction), elbow: elbow * 180 / Math.PI },
    reach: requested > outer + 1e-7 ? 'outer' : requested < inner - 1e-7 ? 'inner' : 'reached',
  };
}

export function armScene(pose, target, reach) {
  const { pivot, joint, wrist, claws } = forward(pose);
  const [x, y] = pivot;
  const shapes = [];
  const poly = (points, color) => shapes.push({ points, color });
  const bar = (a, b, width, color) => poly(stroke(a, b, width), color);
  const disc = (at, radius, color, sides = 28) => poly(pointsOnCircle(...at, radius, sides), color);

  // Rails, carriage, and slope in the livery; none are bitmaps or external models.
  poly(rect(88, 405, 584, 16), '#354f6a');
  poly(rect(88, 405, 584, 4), '#8290a0');
  for (let i = 104; i < 665; i += 40) bar([i, 410], [i + 6, 418], 1.4, '#52677d');
  poly([[x - 60, 404], [x - 42, 365], [x + 42, 365], [x + 60, 404]], '#4e6488');
  poly([[x - 41, 365], [x + 41, 365], [x + 49, 383], [x - 49, 383]], '#7b8da9');
  bar([x - 33, 389], [x + 33, 389], 3, '#b1c1d6');

  bar(pivot, joint, 31, '#403958');
  bar(pivot, joint, 23, '#b8a1f4');
  bar(pivot, joint, 6, '#decfff');
  bar(joint, wrist, 26, '#2a4c56');
  bar(joint, wrist, 19, '#75e4bf');
  bar(joint, wrist, 6, '#c9fce8');
  for (const [knuckle, tip] of claws) {
    bar(wrist, knuckle, 13, '#dda15c');
    bar(knuckle, tip, 9, '#ffd08d');
  }
  for (const [at, radius, color] of [[pivot, 24, '#b8a1f4'], [joint, 21, '#b8a1f4'], [wrist, 14, '#ffd08d']]) {
    disc(at, radius + 3.5, '#243348');
    disc(at, radius, color);
    disc(at, radius * 0.64, '#16283f');
    disc(at, radius * 0.27, color, 12);
  }
  if (target) drawCursor(shapes, target, reach === 'reached' ? '#fff1be' : '#ff9f98');
  return shapes;
}

export function fanVertices(points) {
  const result = [];
  for (let i = 1; i + 1 < points.length; i++) result.push(points[0], points[i], points[i + 1]);
  return result;
}

export function fromPointer(clientX, clientY, bounds) {
  if (!(bounds.width > 0 && bounds.height > 0)) return null;
  return [
    clamp((clientX - bounds.left) * WIDTH / bounds.width, 0, WIDTH),
    clamp((clientY - bounds.top) * HEIGHT / bounds.height, 0, HEIGHT),
  ];
}

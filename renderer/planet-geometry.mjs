// Original flat-shaded meshes: each vertex is [x, y, z, r, g, b].
const color = hex => [16, 8, 0].map(shift => ((hex >> shift) & 255) / 255);
const TAU = Math.PI * 2;
export const unit = (x, y, z) => {
  const length = Math.hypot(x, y, z) || 1;
  return [x / length, y / length, z / length];
};
const light = unit(-0.55, 1, 0.63);
const subtract = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const palette = new Map();

function tri(mesh, a, b, c, hex, brighten = 1) {
  const normal = unit(...cross(subtract(b, a), subtract(c, a)));
  const shade = brighten * (0.61 + 0.39 * Math.max(0, dot(normal, light)));
  if (!palette.has(hex)) palette.set(hex, color(hex));
  const rgb = palette.get(hex).map(value => Math.min(1, value * shade));
  for (const point of [a, b, c]) mesh.push(...point, ...rgb);
}

function quad(mesh, a, b, c, d, hex, brighten) {
  tri(mesh, a, b, c, hex, brighten);
  tri(mesh, a, c, d, hex, brighten);
}
function xz(mesh, x, z, y, halfWidth, halfDepth, hex, brighten) {
  const a = [x - halfWidth, y, z + halfDepth], b = [x + halfWidth, y, z + halfDepth];
  const c = [x + halfWidth, y, z - halfDepth], d = [x - halfWidth, y, z - halfDepth];
  quad(mesh, a, b, c, d, hex, brighten);
}

function ring(count, cx, y, cz, rx, rz, offset = 0) {
  return Array.from({ length: count }, (_, i) => {
    const a = offset + i * TAU / count;
    return [cx + Math.cos(a) * rx, y, cz + Math.sin(a) * rz];
  });
}

function bands(mesh, top, bottom, hex, brighten = 1) {
  for (let i = 0; i < top.length; i++) {
    const j = (i + 1) % top.length;
    quad(mesh, top[i], top[j], bottom[j], bottom[i], hex, brighten);
  }
}

function cap(mesh, perimeter, center, hex, upward = true, brighten = 1) {
  for (let i = 0; i < perimeter.length; i++) {
    const j = (i + 1) % perimeter.length;
    tri(mesh, center, perimeter[upward ? j : i], perimeter[upward ? i : j], hex, brighten);
  }
}

function gem(mesh, [x, y, z], [rx, ry, rz], hex, sides = 6, phase = 0, brighten = 1) {
  const upper = ring(sides, x, y + ry * 0.42, z, rx * 0.73, rz * 0.73, phase);
  const waist = ring(sides, x, y - ry * 0.23, z, rx, rz, phase);
  cap(mesh, upper, [x, y + ry, z], hex, true, brighten);
  bands(mesh, upper, waist, hex, brighten);
  cap(mesh, waist, [x, y - ry, z], hex, false, brighten);
}

export function cellXZ(cell, size = 11) {
  const middle = (size - 1) / 2;
  return [cell % size - middle, Math.floor(cell / size) - middle];
}

export function makeIsland(size) {
  const mesh = [];
  const edge = size / 2 + 0.3;
  const notch = 0.56;
  const outline = [
    [edge, edge - notch], [edge - notch, edge], [-edge + notch, edge], [-edge, edge - notch],
    [-edge, -edge + notch], [-edge + notch, -edge], [edge - notch, -edge], [edge, -edge + notch],
  ];
  const tier = (y, scale) => outline.map(([x, z]) => [x * scale, y, z * scale]);
  const rim = tier(-0.06, 1);
  const surface = tier(-0.2, 1.034);
  const strata = tier(-1.24, 1.005);
  const mantle = tier(-2.83, 0.95);
  const base = ring(8, 0.22, -4.48, 0.1, edge * 0.78, edge * 0.78, Math.PI / 4);
  cap(mesh, rim, [0, -0.06, 0], 0x85b4c1, true, 1.15);
  bands(mesh, rim, surface, 0x9ac4d3, 1.15);
  bands(mesh, surface, strata, 0x6b8bae);
  bands(mesh, strata, mantle, 0x526f9e);
  bands(mesh, mantle, base, 0x3a5280);
  cap(mesh, base, [0.25, -4.86, 0.17], 0x344d75, false);

  for (let cell = 0; cell < size * size; cell++) {
    const [x, z] = cellXZ(cell, size);
    xz(mesh, x, z, 0.01, 0.482, 0.482,
      (Math.floor(cell / size) + cell % size) % 2 ? 0x5b7b9e : 0x416181, 1.08);
    if (cell % 5 === 0) {
      const dx = ((cell * 17) % 43 - 21) / 83;
      const dz = ((cell * 13) % 37 - 18) / 72;
      xz(mesh, x + dx, z + dz, 0.021, 0.037, 0.037, 0xa7c4dd, 1.12);
    }
  }
  // Little geology details below the playable rim, kept out of the board.
  for (let i = 0; i < 11; i++) {
    const angle = 0.15 + i * 2.39;
    const r = edge * (i % 2 ? 1.20 : 1.11);
    const rockSize = 0.085 + (i % 3) * 0.053;
    gem(mesh, [Math.cos(angle) * r, -1.5 - i % 3 * 0.32, Math.sin(angle) * r],
      [rockSize, rockSize * 0.7, rockSize], i % 2 ? 0x7eb1c7 : 0x8b81b6, 5, angle);
  }
  return new Float32Array(mesh);
}

export function makeFox() {
  const m = [];
  const orange = 0xff8545, highlight = 0xffac60, cream = 0xffedc6, ink = 0x192439;
  // Local +z is the snout; all dimensions fit a one-cell figure.
  gem(m, [0, 0.104, -0.08], [0.36, 0.029, 0.38], 0x293e57, 10);
  gem(m, [0, 0.38, -0.10], [0.28, 0.25, 0.33], orange, 7, 0.1, 1.12);
  gem(m, [0, 0.32, 0.14], [0.22, 0.18, 0.19], cream, 6, 0.33);
  for (const side of [-1, 1]) {
    gem(m, [side * 0.16, 0.175, 0.14], [0.09, 0.13, 0.12], orange, 5);
    gem(m, [side * 0.17, 0.11, 0.18], [0.085, 0.07, 0.128], cream, 5);
  }
  gem(m, [0, 0.57, 0.18], [0.31, 0.25, 0.29], highlight, 6, 0.14, 1.15);
  gem(m, [0, 0.49, 0.35], [0.23, 0.12, 0.191], cream, 6, 0.27, 1.11);
  gem(m, [0, 0.53, 0.50], [0.088, 0.057, 0.073], ink);
  for (const side of [-1, 1]) {
    gem(m, [side * 0.169, 0.62, 0.382], [0.055, 0.061, 0.044], ink, 6);
    gem(m, [side * 0.165, 0.64, 0.418], [0.018, 0.021, 0.015], cream, 4);
    const a = [side * 0.11, 0.72, 0.176], b = [side * 0.32, 0.71, 0.185],
      tip = [side * 0.28, 1.04, 0.145], back = [side * 0.24, 0.72, -0.023];
    tri(m, a, b, tip, orange, 1.13);
    tri(m, a, tip, back, highlight);
    tri(m, tip, b, back, orange);
    tri(m, [side * 0.162, 0.755, 0.179], [side * 0.286, 0.751, 0.183],
      [side * 0.269, 0.967, 0.153], 0xe79177, 1.2);
  }
  gem(m, [-0.21, 0.34, -0.39], [0.173, 0.163, 0.236], orange, 6, 0.2, 1.13);
  gem(m, [-0.29, 0.43, -0.53], [0.126, 0.135, 0.118], cream, 6);
  return new Float32Array(m);
}

export function makeRose() {
  const m = [];
  const top = ring(18, 0, 0.036, 0, 0.44, 0.44);
  const inner = ring(18, 0, 0.037, 0, 0.39, 0.39);
  bands(m, top, inner, 0xffc9a2, 1.12);
  bands(m, ring(5, 0.014, 0.51, 0.011, 0.036, 0.036),
    ring(5, 0, 0.04, 0, 0.043, 0.043), 0x9cdb9a, 1.08);
  tri(m, [0, 0.22, 0], [0.29, 0.37, 0.02], [0.205, 0.24, -0.112], 0x94dca2, 1.06);
  tri(m, [-0.01, 0.20, 0], [-0.24, 0.32, 0.138], [-0.22, 0.21, -0.02], 0x7fca9b, 1.08);
  gem(m, [0, 0.56, 0], [0.21, 0.15, 0.22], 0xd95570, 7);
  for (let i = 0; i < 7; i++) {
    const a = TAU * i / 7;
    gem(m, [Math.cos(a) * 0.162, 0.66 + (i % 2) * 0.025, Math.sin(a) * 0.162],
      [0.138, 0.114, 0.144], i % 2 ? 0xff98a8 : 0xfe7293, 5, a, 1.13);
  }
  gem(m, [0, 0.739, 0], [0.097, 0.078, 0.1], 0xffd28d, 6, 0, 1.2);
  return new Float32Array(m);
}

export function makeTrail() {
  const m = [];
  gem(m, [0, 0.23, 0], [0.36, 0.23, 0.36], 0xffc268, 4, Math.PI / 4, 1.2);
  return new Float32Array(m);
}

export const DIRECTION = Object.freeze({ up: Math.PI, right: Math.PI / 2, down: 0, left: -Math.PI / 2 });

export function viewProjection(game, camera, size, aspect) {
  const tracked = camera.close && game.body.length > 0;
  const [x, z] = tracked ? cellXZ(game.body[0], size) : [0, 0];
  const target = [x, tracked ? 0.08 : -0.89, z];
  const yaw = (tracked ? 22 + camera.yaw : 23) * Math.PI / 180;
  const pitch = (tracked ? 53 + camera.pitch : 47) * Math.PI / 180;
  const distance = 24;
  const eye = [target[0] + Math.sin(yaw) * Math.cos(pitch) * distance,
    target[1] + Math.sin(pitch) * distance, target[2] + Math.cos(yaw) * Math.cos(pitch) * distance];
  const backwards = unit(...subtract(eye, target));
  const right = unit(...cross([0, 1, 0], backwards));
  const up = cross(backwards, right);
  const view = [right[0], up[0], backwards[0], 0,
    right[1], up[1], backwards[1], 0, right[2], up[2], backwards[2], 0,
    -dot(right, eye), -dot(up, eye), -dot(backwards, eye), 1];
  const extent = tracked ? 5.1 : 8.9;
  const sx = 1 / (extent * Math.max(1, aspect));
  const sy = 1 / (extent / Math.min(1, aspect));
  const depth = -2 / 57;
  return Float32Array.from(view, (value, i) => {
    if (i % 4 === 0) return value * sx;
    if (i % 4 === 1) return value * sy;
    if (i % 4 === 2) return value * depth - (i === 14 ? 59 / 57 : 0);
    return value;
  });
}

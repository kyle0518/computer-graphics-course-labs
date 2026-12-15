'use strict';

// Source-faithful implementation of the assignment's observed primitive behavior.
window.main = () => {
  const canvas = document.getElementById('webgl');
  const gpu = CourseLabGPU.open(canvas);
  const inks = { r:[1,0,0], g:[0,1,0], b:[0,0,1] };
  const order = { p:'POINTS', h:'LINES', v:'LINES', t:'TRIANGLES', q:'TRIANGLES', c:'LINES' };
  const marks = Object.fromEntries(Object.keys(order).map(key => [key, []]));
  let active = 'p', ink = 'r';

  const clamp = (n, range) => Math.max(0, Math.min(range, n));
  function geometry(shape, x, y) {
    if (shape === 'p') return [[x,y]];
    if (shape === 'h') return [[0,y],[canvas.width,y]];
    if (shape === 'v') return [[x,0],[x,canvas.height]];
    const radial = a => [x + 15 * Math.cos(a), y + 15 * Math.sin(a)];
    if (shape === 't') return Array.from({length:3}, (_, i) => radial(Math.PI * (1/6 + 2*i/3)));
    if (shape === 'q') return [0,1,2,2,3,0].map(i => radial(Math.PI * (1/4 + i/2)));
    return Array.from({length:180}, (_, i) => {
      const a = Math.PI * i/180;
      return [radial(a), radial(a + Math.PI)];
    }).flat();
  }

  function redraw() {
    gpu.frame();
    for (const [shape, mode] of Object.entries(order)) {
      const vertices = Float32Array.from(marks[shape].flat());
      gpu.stamps(vertices, mode);
    }
  }

  document.addEventListener('keydown', event => {
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    if (Object.hasOwn(order, event.key)) active = event.key;
    if (Object.hasOwn(inks, event.key)) ink = event.key;
  });
  canvas.addEventListener('mousedown', event => {
    if (event.button !== 0) return;
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width * canvas.width;
    const y = (event.clientY - rect.top) / rect.height * canvas.height;
    const vertices = geometry(active, x, y).flatMap(([x, y]) => [
      2 * clamp(x, canvas.width) / canvas.width - 1,
      1 - 2 * clamp(y, canvas.height) / canvas.height,
      ...inks[ink],
    ]);
    const group = marks[active];
    if (group.length === 5) group.shift();
    group.push(vertices);
    redraw();
  });
  window.readPrimitiveLab = () => ({
    floatCounts: Object.keys(order).map(key => marks[key].reduce((size, arr) => size + arr.length, 0)),
    firstPointX: marks.p[0]?.[0],
  });
  redraw();
};

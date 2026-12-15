// A reused WebGL2 batch and a Canvas 2D renderer of the same polygon scene.
import { WIDTH, HEIGHT, fanVertices, fromPointer } from './model.mjs';

const vertex = `#version 300 es
in vec2 position;
in vec3 color;
uniform vec2 logicalSize;
out vec3 shade;
void main() {
  gl_Position = vec4(position / logicalSize * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0, 1);
  shade = color;
}`;
const fragment = `#version 300 es
precision mediump float;
in vec3 shade;
out vec4 result;
void main() { result = vec4(shade, 1); }
`;

const parseColor = color => {
  const n = Number.parseInt(color.slice(1), 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

function compile(gl, kind, source) {
  const shader = gl.createShader(kind);
  if (!shader) throw Error('Cannot allocate a shader.');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const reason = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw Error(reason || 'Cannot compile shader.');
  }
  return shader;
}

function gpu(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true });
  if (!gl) return null;
  const v = compile(gl, gl.VERTEX_SHADER, vertex);
  const f = compile(gl, gl.FRAGMENT_SHADER, fragment);
  const program = gl.createProgram();
  if (!program) throw Error('Cannot allocate a shader program.');
  gl.attachShader(program, v);
  gl.attachShader(program, f);
  gl.linkProgram(program);
  gl.deleteShader(v);
  gl.deleteShader(f);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const reason = gl.getProgramInfoLog(program);
    gl.deleteProgram(program);
    throw Error(reason || 'Cannot link shader program.');
  }
  const buffer = gl.createBuffer();
  const vao = gl.createVertexArray();
  if (!buffer || !vao) throw Error('GPU buffers unavailable.');
  gl.useProgram(program);
  gl.uniform2f(gl.getUniformLocation(program, 'logicalSize'), WIDTH, HEIGHT);
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  for (const [name, count, offset] of [['position', 2, 0], ['color', 3, 8]]) {
    const location = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, count, gl.FLOAT, false, 20, offset);
  }
  let stream = new Float32Array(0);
  const colors = new Map();
  return scene => {
    const count = scene.reduce((sum, shape) => sum + 3 * (shape.points.length - 2), 0);
    const needed = count * 5;
    if (needed > stream.length) {
      stream = new Float32Array(Math.max(needed, stream.length * 2, 2048));
      gl.bufferData(gl.ARRAY_BUFFER, stream.byteLength, gl.DYNAMIC_DRAW);
    }
    let i = 0;
    for (const { points, color } of scene) {
      if (!colors.has(color)) colors.set(color, parseColor(color));
      const rgb = colors.get(color);
      for (const point of fanVertices(points)) {
        stream[i++] = point[0];
        stream[i++] = point[1];
        for (const channel of rgb) stream[i++] = channel;
      }
    }
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (count) {
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, stream, 0, needed);
      gl.drawArrays(gl.TRIANGLES, 0, count);
    }
  };
}

function software(canvas) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  return scene => {
    ctx.setTransform(canvas.width / WIDTH, 0, 0, canvas.height / HEIGHT, 0, 0);
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    for (const { points, color } of scene) {
      ctx.beginPath();
      ctx.moveTo(...points[0]);
      for (let i = 1; i < points.length; i++) ctx.lineTo(...points[i]);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
    }
  };
}

export function stage({ container, badge, explanation, onPoint }) {
  const glCanvas = container.querySelector('[data-gl]');
  const canvas = container.querySelector('[data-2d]');
  let draw = null, selected = null, scene = [];
  let resizeFrame = 0;

  const repaint = () => {
    if (!draw || !selected) return;
    const bounds = container.getBoundingClientRect();
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.round(bounds.width * scale));
    const height = Math.max(1, Math.round(bounds.height * scale));
    if (selected.width !== width) selected.width = width;
    if (selected.height !== height) selected.height = height;
    draw(scene);
  };

  function configure(allowGPU) {
    draw = null;
    let accelerated = false;
    if (allowGPU) {
      try { draw = gpu(glCanvas); } catch { /* Canvas draws the same scene below. */ }
      accelerated = Boolean(draw);
    }
    if (!draw) {
      try { draw = software(canvas); } catch { /* No available drawing API. */ }
    }
    selected = accelerated ? glCanvas : (draw ? canvas : null);
    container.dataset.backend = accelerated ? 'webgl2' : draw ? 'canvas2d' : 'none';
    glCanvas.hidden = selected !== glCanvas;
    canvas.hidden = selected !== canvas;
    badge.textContent = accelerated ? 'WebGL 2' : draw ? 'Canvas 2D' : 'Preview unavailable';
    explanation.hidden = Boolean(draw);
    repaint();
  }

  glCanvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    configure(false);
  });
  glCanvas.addEventListener('webglcontextrestored', () => configure(true));
  const observer = new ResizeObserver(() => {
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(repaint);
  });
  observer.observe(container);
  container.addEventListener('click', event => {
    const point = fromPointer(event.clientX, event.clientY, container.getBoundingClientRect());
    if (point && draw) onPoint(point);
  });
  configure(true);
  return next => { scene = next; repaint(); };
}

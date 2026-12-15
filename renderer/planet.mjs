import {
  cellXZ, makeIsland, makeFox, makeRose, makeTrail, DIRECTION, viewProjection,
} from './planet-geometry.mjs';

const meshVertex = `#version 300 es
layout(location=0) in vec3 localPosition;
layout(location=1) in vec3 localColor;
layout(location=2) in vec4 pose; // x, z, yaw, scale
uniform mat4 camera;
out vec3 tint;
void main() {
  float c = cos(pose.z), s = sin(pose.z);
  vec3 v = localPosition * pose.w;
  vec3 world = vec3(c*v.x+s*v.z+pose.x, v.y, -s*v.x+c*v.z+pose.y);
  gl_Position = camera * vec4(world, 1.);
  tint = localColor;
}`;
const meshFragment = `#version 300 es
precision mediump float;
in vec3 tint;
out vec4 pixel;
void main() { pixel = vec4(tint, 1.); }`;

const skyVertex = `#version 300 es
out vec2 uv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  uv = p;
  gl_Position = vec4(p * 2. - 1., 0., 1.);
}`;
const skyFragment = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 pixel;
float noise2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec3 col = mix(vec3(.031, .052, .109), vec3(.082, .138, .234), uv.y);
  float glow = exp(-7. * length((uv - vec2(.45, .49)) * vec2(.71, 1.08)));
  col += vec3(.15, .21, .34) * glow;
  vec2 grid = uv * 27.;
  vec2 tile = floor(grid);
  float chance = noise2(tile);
  vec2 at = vec2(noise2(tile + 17.), noise2(tile + 39.)) * .64 + .18;
  float d = length(fract(grid) - at);
  float aa = max(.009, fwidth(d));
  float star = 1. - smoothstep(.022 - aa, .022 + aa, d);
  col += vec3(.56, .68, .83) * star * step(.895, chance) * (.24 + .36 * noise2(tile + 9.));
  float arc = abs(length((uv - vec2(.49, .45)) * vec2(.86, 1.44)) - .4);
  col += vec3(.044, .060, .075) * (1. - smoothstep(.001, .003, arc));
  pixel = vec4(col, 1.);
}`;

function compile(gl, kind, source) {
  const shader = gl.createShader(kind);
  if (!shader) throw Error('WebGL shader allocation failed.');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const reason = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw Error(reason || 'WebGL shader compilation failed.');
  }
  return shader;
}

function link(gl, vertex, fragment) {
  const program = gl.createProgram();
  if (!program) throw Error('WebGL program allocation failed.');
  const v = compile(gl, gl.VERTEX_SHADER, vertex);
  const f = compile(gl, gl.FRAGMENT_SHADER, fragment);
  gl.attachShader(program, v);
  gl.attachShader(program, f);
  gl.linkProgram(program);
  gl.deleteShader(v);
  gl.deleteShader(f);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const reason = gl.getProgramInfoLog(program);
    gl.deleteProgram(program);
    throw Error(reason || 'WebGL shader link failed.');
  }
  return program;
}

function mesh(gl, vertices, capacity) {
  const geometry = gl.createBuffer(), instances = gl.createBuffer(), vao = gl.createVertexArray();
  if (!geometry || !instances || !vao) throw Error('WebGL buffer allocation failed.');
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, geometry);
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
  for (let i = 0; i < 2; i++) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12);
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, instances);
  gl.bufferData(gl.ARRAY_BUFFER, capacity * 16, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 16, 0);
  gl.vertexAttribDivisor(2, 1);
  return {
    set(data, count) {
      gl.bindBuffer(gl.ARRAY_BUFFER, instances);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, count * 4);
    },
    draw(count) {
      gl.bindVertexArray(vao);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, vertices.length / 6, count);
    },
  };
}

export function createPlanet(canvas, size) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: true, depth: true });
  if (!gl) throw Error('WebGL 2 unavailable.');
  const shaders = link(gl, meshVertex, meshFragment);
  const background = link(gl, skyVertex, skyFragment);
  const sky = gl.createVertexArray();
  if (!sky) throw Error('WebGL sky allocation failed.');
  const matrix = gl.getUniformLocation(shaders, 'camera');
  const island = mesh(gl, makeIsland(size), 1);
  island.set(new Float32Array([0, 0, 0, 1]), 1);
  const fox = mesh(gl, makeFox(), 1);
  const rose = mesh(gl, makeRose(), 1);
  const trail = mesh(gl, makeTrail(), size * size - 1);
  const token = new Float32Array(4), segments = new Float32Array((size * size - 1) * 4);
  const coord = new Float32Array(size * size * 2);
  for (let i = 0; i < size * size; i++) coord.set(cellXZ(i, size), i * 2);
  function setPose(buffer, i, cell, angle, scale) {
    const p = i * 4;
    buffer[p] = coord[cell * 2];
    buffer[p + 1] = coord[cell * 2 + 1];
    buffer[p + 2] = angle;
    buffer[p + 3] = scale;
  }

  return {
    render(game, camera) {
      if (gl.isContextLost()) throw Error('The WebGL context was lost.');
      const scale = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.max(1, Math.round(canvas.clientWidth * scale));
      const height = Math.max(1, Math.round(canvas.clientHeight * scale));
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      gl.viewport(0, 0, width, height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.DEPTH_TEST);
      gl.useProgram(background);
      gl.bindVertexArray(sky);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.enable(gl.DEPTH_TEST);
      gl.useProgram(shaders);
      gl.uniformMatrix4fv(matrix, false, viewProjection(game, camera, size, width / height));
      island.draw(1);
      for (let i = 1; i < game.body.length; i++) {
        setPose(segments, i - 1, game.body[i], 0, 0.75 + 0.25 * (1 - i / game.body.length));
      }
      if (game.body.length > 1) {
        trail.set(segments, game.body.length - 1);
        trail.draw(game.body.length - 1);
      }
      setPose(token, 0, game.body[0], DIRECTION[game.direction] ?? 0, 1);
      fox.set(token, 1); fox.draw(1);
      if (game.rose !== null) {
        setPose(token, 0, game.rose, 0, 1);
        rose.set(token, 1); rose.draw(1);
      }
      canvas.dataset.renderer = 'procedural-webgl2';
    },
  };
}

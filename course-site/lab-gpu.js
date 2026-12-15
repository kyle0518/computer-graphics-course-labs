'use strict';

// Minimal project-owned renderer shared by the two restored labs.
window.CourseLabGPU = (() => {
  const transforms = new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]);
  const vs = `#version 300 es
layout(location=0) in vec2 xy;
layout(location=1) in vec3 rgb;
uniform mat4 objectToClip;
out vec3 ink;
void main() {
  gl_Position = objectToClip * vec4(xy, 0., 1.);
  gl_PointSize = 6.;
  ink = rgb;
}`;
  const fs = `#version 300 es
precision mediump float;
in vec3 ink;
out vec4 pixel;
void main() { pixel = vec4(ink, 1.); }
`;

  function shader(gl, type, source) {
    const object = gl.createShader(type);
    if (!object) throw Error('Unable to allocate the lab shader.');
    gl.shaderSource(object, source);
    gl.compileShader(object);
    if (!gl.getShaderParameter(object, gl.COMPILE_STATUS)) {
      const error = gl.getShaderInfoLog(object);
      gl.deleteShader(object);
      throw Error(error);
    }
    return object;
  }

  function open(canvas) {
    const gl = canvas.getContext('webgl2');
    if (!gl) throw Error('WebGL 2 unavailable.');
    const program = gl.createProgram();
    const v = shader(gl, gl.VERTEX_SHADER, vs);
    const f = shader(gl, gl.FRAGMENT_SHADER, fs);
    gl.attachShader(program, v);
    gl.attachShader(program, f);
    gl.linkProgram(program);
    gl.deleteShader(v); gl.deleteShader(f);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    const transform = gl.getUniformLocation(program, 'objectToClip');
    let stream = null;
    function makeBuffer(usage, data) {
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, usage);
      return buffer;
    }
    function useBuffer(buffer, interleaved) {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, interleaved ? 20 : 0, 0);
      if (interleaved) {
        gl.enableVertexAttribArray(1);
        gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 20, 8);
      } else {
        gl.disableVertexAttribArray(1);
      }
    }
    return {
      frame() {
        gl.useProgram(program);
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.clearColor(0, 0, 0, 1);
        gl.clear(gl.COLOR_BUFFER_BIT);
      },
      stamps(vertices, mode) {
        if (!vertices.length) return;
        if (!stream) stream = gl.createBuffer();
        useBuffer(stream, true);
        gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.DYNAMIC_DRAW);
        gl.uniformMatrix4fv(transform, false, transforms);
        gl.drawArrays(gl[mode], 0, vertices.length / 5);
      },
      shape(points, mode) {
        const buffer = makeBuffer(gl.STATIC_DRAW, Float32Array.from(points));
        return (matrix, tint) => {
          useBuffer(buffer, false);
          gl.vertexAttrib3f(1, ...tint);
          gl.uniformMatrix4fv(transform, false, matrix.elements);
          gl.drawArrays(gl[mode], 0, points.length / 2);
        };
      },
    };
  }
  return { open };
})();

'use strict';

const assert = require('node:assert/strict');

// Build from the checksum-pinned archival original. The edits below target
// named sections with exact guards so drift cannot silently affect the scene.
function buildFinal(archived, helpers, camera) {
  function once(find, replacement) {
    const first = archived.indexOf(find);
    assert.ok(first >= 0 && archived.indexOf(find, first + find.length) === -1,
      'Expected one archival renderer anchor: ' + find.slice(0, 80));
    archived = archived.slice(0, first) + replacement + archived.slice(first + find.length);
  }
  function section(first, next, replacement) {
    const low = archived.indexOf(first);
    const high = archived.indexOf(next, low + first.length);
    assert.ok(low >= 0 && high > low && archived.lastIndexOf(first) === low &&
      archived.lastIndexOf(next) === high, 'Invalid archival renderer section: ' + first);
    archived = archived.slice(0, low) + replacement + archived.slice(high);
  }

  // Remove the old definitions before adding their maintained replacements.
  section('function compileShader(', '/////BEGIN:', '');
  section('function initCubeTexture(', 'function initFrameBuffer(', '');
  once('var gl, canvas;', 'var gl, canvas;\nvar programEnvCube, shadowProgram, program, programBump;');
  // Keep request order, image handlers, and tick timing relative to the model
  // pipeline. Only model response validation and mesh construction are shared.
  section('    /////3D model rose', '    fbo = initFrameBuffer(gl);',
    '    rose = await loadOriginalModel("rose.obj", { needsTexture: true });\n' +
    '    const rimage = new Image();\n' +
    '    rimage.onload = () => initTexture(gl, rimage, roseImg);\n' +
    '    rimage.src = roseImg;\n\n' +
    '    fox = await loadOriginalModel("low-poly-fox-by-pixelmannen.obj", { needsTexture: true });\n' +
    '    const fimage = new Image();\n' +
    '    fimage.onload = () => initTexture(gl, fimage, foxImg);\n' +
    '    fimage.src = foxImg;\n\n' +
    '    plane = await loadOriginalModel("plane.obj");\n' +
    '    sphere = await loadOriginalModel("sphere.obj");\n' +
    '    pyramid = await loadOriginalModel("pyramid.obj");\n' +
    '    cubeObj = await loadOriginalModel("cube.obj", { needsTangents: true });\n\n');
  // Older drawing code accepted a view vector it never read. The shadow
  // projection depends on the light and models, not the main camera.
  const shadowStart = 'function drawOffScene(){\n' +
    '  gl.useProgram(shadowProgram);\n' +
    '  gl.clearColor(0.0, 0.0, 0.0, 1);\n' +
    '  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);\n';
  const deadCamera = archived.indexOf(shadowStart) + shadowStart.length;
  const modelStart = archived.indexOf('  let mdlMatrix = new Matrix4(); //model matrix of objects', deadCamera);
  assert.ok(deadCamera >= shadowStart.length && modelStart > deadCamera);
  once(archived.slice(deadCamera, modelStart), '\n');
  once('function drawOneObjectOffScreen(obj, mdlMatrix, newViewDir)', 'function drawOneObjectOffScreen(obj, mdlMatrix)');
  for (const mesh of ['cubeObj', 'rose', 'fox', 'plane']) {
    once('drawOneObjectOffScreen(' + mesh + ', mdlMatrix, newViewDir)',
      'drawOneObjectOffScreen(' + mesh + ', mdlMatrix)');
  }

  section('function mouseDown(ev)', 'function keydown(ev)', '');
  once('var mouseLastX, mouseLastY;\nvar mouseDragging = false;',
    'var cancelCameraDrag;\nvar thirdPersonLook = {yaw: 0, pitch: 0};');
  once('var angleX = 0, angleY = 0;', 'var angleX = 0, angleY = 0; // camera yaw and pitch offsets');
  section('    canvas.onmousedown =', '    document.onkeydown =',
    '    cancelCameraDrag = bindFinalCameraDrag(canvas, (dx, dy, width, height) => {\n' +
    '      const look = finalDragAngles([cameraDirX, cameraDirY, cameraDirZ], angleX, angleY, dx, dy, width, height);\n' +
    '      angleX = look.yaw;\n' +
    '      angleY = look.pitch;\n' +
    '      draw();\n' +
    '    });\n');
  section('function keydown(ev)', "  if(ev.key == 'w')", 'function keydown(ev){\n');
  once("  else if(ev.key == 'v'){", "  else if(ev.key == 'v'){\n    cancelCameraDrag?.();");
  once('      angleX = 0;\n      angleY = 0;', '      angleX = thirdPersonLook.yaw;\n      angleY = thirdPersonLook.pitch;');
  once("      view = 'fpv';\n      cameraX = record.cameraX;",
    "      thirdPersonLook = {yaw: angleX, pitch: angleY};\n      view = 'fpv';\n      cameraX = record.cameraX;");
  section('    let rotateMatrix = new Matrix4();\n    rotateMatrix.setRotate(angleY, 1, 0, 0);',
    '    var vpFromCamera = new Matrix4();',
    '    newViewDir = new Vector3(finalCameraDirection([cameraDirX, cameraDirY, cameraDirZ], angleX, angleY));\n\n');

  const mark = '// Maintained derivation of the archived Little Prince renderer (course-originals/final/WebGL.js).\n';
  return mark + helpers + '\n' + camera + '\n' + archived;
}

module.exports = { buildFinal };
